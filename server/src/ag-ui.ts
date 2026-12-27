import { EventType, PROTOCOL_VERSION } from "@ag-ui/core";
import type { AGUIEvent, RunAgentInput, RunFinishedOutcome } from "@ag-ui/core";
import { RunAgentInputSchema } from "@ag-ui/core/schemas";
import type { Context } from "hono";
import { streamSSE } from "hono/streaming";

export type Emit = (event: AGUIEvent) => Promise<void>;
export type RunTools = {
  input: RunAgentInput;
  emit: Emit;
  signal: AbortSignal;
};

// An error whose text is safe to show to the user.
export class PublicError extends Error {}

export function agUi(
  run: (tools: RunTools) => Promise<RunFinishedOutcome | void>,
) {
  return async (c: Context) => {
    const parsed = RunAgentInputSchema.safeParse(await c.req.json());
    if (!parsed.success)
      return c.json({ error: "Not a valid AG-UI input" }, 400);
    const input = parsed.data as RunAgentInput;
    const { threadId, runId } = input;

    return streamSSE(c, async (sse) => {
      const stop = new AbortController();
      sse.onAbort(() => stop.abort());
      const emit: Emit = async (event) => {
        if (!stop.signal.aborted)
          await sse.writeSSE({ data: JSON.stringify(event) });
      };

      await emit({
        type: EventType.RUN_STARTED,
        threadId,
        runId,
        protocolVersion: PROTOCOL_VERSION,
      });
      try {
        const outcome = await run({ input, emit, signal: stop.signal });
        await emit({
          type: EventType.RUN_FINISHED,
          threadId,
          runId,
          outcome: outcome ?? { type: "success" },
        });
      } catch (error) {
        if (stop.signal.aborted) return console.log("Run stopped by the user");
        console.error(error);
        const message =
          error instanceof PublicError ? error.message : "The run failed.";
        await emit({ type: EventType.RUN_ERROR, message });
      }
    });
  };
}

export async function say(emit: Emit, text: string) {
  const messageId = crypto.randomUUID();
  await emit({
    type: EventType.TEXT_MESSAGE_START,
    messageId,
    role: "assistant",
  });
  await emit({ type: EventType.TEXT_MESSAGE_CONTENT, messageId, delta: text });
  await emit({ type: EventType.TEXT_MESSAGE_END, messageId });
}
