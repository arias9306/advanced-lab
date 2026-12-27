import { EventType } from "@ag-ui/core";
import { setTimeout as sleep } from "node:timers/promises";
import { agUi, say, type Emit } from "./ag-ui.js";
import { riskAgent } from "./mastra/agents/risk-checker.js";

// The Risk checker calls a real model. The other two send prepared answers.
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
    agent: riskAgent,
  },
];

async function research(
  member: (typeof TEAM)[number],
  topic: string,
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

  let text = "";
  try {
    if (member.agent) {
      const stream = await member.agent.stream(topic, { abortSignal: signal });
      for await (const delta of stream.textStream) {
        await emit({
          type: EventType.TEXT_MESSAGE_CONTENT,
          messageId,
          delta,
          subagentRunId,
        });
        text += delta;
      }
      // textStream ends quietly on an abort or a model error, so check both.
      signal.throwIfAborted();
      if (stream.error) throw stream.error;
    } else {
      for (const word of member.note.split(" ")) {
        await sleep(member.pace, undefined, { signal });
        await emit({
          type: EventType.TEXT_MESSAGE_CONTENT,
          messageId,
          delta: `${word} `,
          subagentRunId,
        });
        text += `${word} `;
      }
    }
  } catch (error) {
    if (signal.aborted) throw error;
    console.error(error);
    await emit({ type: EventType.TEXT_MESSAGE_END, messageId, subagentRunId }); // close what is open
    await status("failed");
    await emit({
      type: EventType.SUBAGENT_ERROR,
      subagentRunId,
      message: "The model did not answer.",
    });
    return;
  }

  await emit({ type: EventType.TEXT_MESSAGE_END, messageId, subagentRunId });
  await emit({
    type: EventType.STATE_DELTA,
    subagentRunId,
    delta: [
      {
        op: "add",
        path: "/findings/-",
        value: { from: member.name, text: text.trim() },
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
  await Promise.all(TEAM.map((m) => research(m, topic, emit, signal)));
  await say(emit, "The board is ready. Read the findings, then decide.");
});
