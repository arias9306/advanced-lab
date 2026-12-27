import { EventType } from "@ag-ui/core";
import { setTimeout as sleep } from "node:timers/promises";
import { agUi, say, type Emit } from "./ag-ui.js";

// Prepared answers, so this project needs no API key.
const TEAM = [
  {
    key: "docs",
    name: "Docs reader",
    pace: 70,
    note: "Signals are part of Angular itself, so there is no extra package to install.",
  },
  {
    key: "code",
    name: "Code reader",
    pace: 110,
    note: "The project has forty components and most of them only show data from a service.",
  },
  {
    key: "risk",
    name: "Risk checker",
    pace: 90,
    note: "Move one page first and keep the old service until its tests pass.",
  },
];

async function research(
  member: (typeof TEAM)[number],
  fail: boolean,
  emit: Emit,
  signal: AbortSignal,
) {
  const subagentRunId = crypto.randomUUID();
  const messageId = crypto.randomUUID();
  const status = (value: string) =>
    emit({
      type: EventType.STATE_DELTA,
      subagentRunId,
      delta: [{ op: "replace", path: `/progress/${member.key}`, value }],
    });

  await emit({
    type: EventType.SUBAGENT_STARTED,
    subagentRunId,
    name: member.name,
  });
  await status("working");
  await emit({
    type: EventType.TEXT_MESSAGE_START,
    messageId,
    role: "assistant",
    subagentRunId,
  });
  const words = member.note.split(" ");
  for (const [index, word] of words.entries()) {
    await sleep(member.pace, undefined, { signal });
    if (fail && index === 5) {
      await emit({
        type: EventType.TEXT_MESSAGE_END,
        messageId,
        subagentRunId,
      }); // close what is open
      await status("failed");
      await emit({
        type: EventType.SUBAGENT_ERROR,
        subagentRunId,
        message: "The source did not answer.",
      });
      return;
    }
    await emit({
      type: EventType.TEXT_MESSAGE_CONTENT,
      messageId,
      delta: `${word} `,
      subagentRunId,
    });
  }
  await emit({ type: EventType.TEXT_MESSAGE_END, messageId, subagentRunId });
  await emit({
    type: EventType.STATE_DELTA,
    subagentRunId,
    delta: [
      {
        op: "add",
        path: "/findings/-",
        value: { from: member.name, text: member.note },
      },
      { op: "replace", path: `/progress/${member.key}`, value: "done" },
    ],
  });
  await emit({
    type: EventType.SUBAGENT_FINISHED,
    subagentRunId,
    outcome: { type: "success" },
  });
}

export const researchRoute = agUi(async ({ input, emit, signal }) => {
  const topic = String(input.forwardedProps?.topic ?? "");
  await emit({
    type: EventType.STATE_SNAPSHOT,
    snapshot: {
      topic,
      findings: [],
      progress: Object.fromEntries(TEAM.map((m) => [m.key, "waiting"])),
    },
  });
  // All three run at the same time, so their events arrive mixed together.
  await Promise.all(
    TEAM.map((m) =>
      research(m, m.key === "risk" && topic.includes("fail"), emit, signal),
    ),
  );
  await say(emit, "The board is ready. Read the findings, then decide.");
});
