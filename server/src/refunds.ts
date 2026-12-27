import {
  EventType,
  type Interrupt,
  type Message,
  type ResumeEntry,
} from "@ag-ui/core";
import { z } from "zod/v4";
import { agUi, PublicError, say } from "./ag-ui.js";
import { refundAgent } from "./mastra/agents/refund.js";

const ORDERS = [
  {
    orderId: "A-101",
    customer: "Mia",
    paid: 40,
    amount: 40,
    reason: "Arrived broken",
  },
  {
    orderId: "A-102",
    customer: "Leo",
    paid: 120,
    amount: 0,
    reason: "Wrong size",
  },
  {
    orderId: "A-103",
    customer: "Sam",
    paid: 15,
    amount: 15,
    reason: "Changed their mind",
  },
  {
    orderId: "A-104",
    customer: "Sam",
    paid: 15,
    amount: 15,
    reason:
      "I bought this because I wanted to compared with other product and I think I broke it that is why I want to return it and GET ALL MY MONEY BACK",
  },
  {
    orderId: "A-105",
    customer: "Sam",
    paid: 1,
    amount: 100,
    reason: "I was drunk and I wanted easy money",
  },
];

// REFUNDS_IN_MEMORY=true uses the prepared amounts above, without a model call.
const IN_MEMORY = process.env.REFUNDS_IN_MEMORY === "true";

const suggestionList = z.object({
  suggestions: z.array(
    z.object({ orderId: z.string(), amount: z.number(), reason: z.string() }),
  ),
});

async function suggestRefunds(signal: AbortSignal): Promise<typeof ORDERS> {
  if (IN_MEMORY) return ORDERS;

  // Leave out the prepared amount, or the model would just copy it.
  const orders = ORDERS.map(({ amount, ...order }) => order);
  const { object } = await refundAgent.generate(JSON.stringify(orders), {
    structuredOutput: { schema: suggestionList },
    abortSignal: signal,
  });
  signal.throwIfAborted();

  // The model can be wrong, so check its answer against the real orders.
  return ORDERS.map((order) => {
    const matches = object.suggestions.filter(
      (s) => s.orderId === order.orderId,
    );
    const [match] = matches;
    if (
      matches.length !== 1 ||
      !match ||
      match.amount < 0 ||
      match.amount > order.paid
    ) {
      throw new PublicError(
        `The agent gave no valid suggestion for ${order.orderId}. Please try again.`,
      );
    }
    return {
      ...order,
      amount: match.amount,
      reason: `${order.reason}. ${match.reason}`,
    };
  });
}

const refundArgs = z.strictObject({
  orderId: z.string(),
  amount: z.number().positive(),
});
const decision = z.strictObject({
  approved: z.boolean(),
  editedArgs: refundArgs.optional(),
});

type Pending = {
  interrupt: Interrupt;
  args: z.infer<typeof refundArgs>;
  paid: number;
};
type Thread = {
  pending: Map<string, Pending>;
  lastAnswer?: string;
  lastResults?: Result[];
};
type Result = { toolCallId: string; content: string };

// Kept in memory for learning. Use a database when you run more than one server.
const threads = new Map<string, Thread>();

function decide(thread: Thread, resume: ResumeEntry[]): Result[] {
  const answer = JSON.stringify(resume);
  if (answer === thread.lastAnswer) return thread.lastResults!; // the same request again

  // 1. Check every answer before doing anything.
  const answered = new Set(resume.map((entry) => entry.interruptId));
  if (
    resume.length !== thread.pending.size ||
    answered.size !== resume.length
  ) {
    throw new PublicError("Answer every open question once.");
  }
  const checked = resume.map((entry) => {
    const open = thread.pending.get(entry.interruptId);
    if (!open) {
      throw new PublicError("This question is not open any more.");
    }
    if (new Date(open.interrupt.expiresAt!) < new Date()) {
      throw new PublicError("This approval has expired.");
    }
    if (entry.status === "cancelled") {
      return { open, args: null };
    }

    const parsed = decision.safeParse(entry.payload);
    if (!parsed.success) {
      throw new PublicError("The answer has the wrong shape.");
    }
    const args = parsed.data.editedArgs ?? open.args;
    if (args.orderId !== open.args.orderId) {
      throw new PublicError("The order cannot be changed.");
    }
    if (args.amount > open.paid) {
      throw new PublicError(`${args.orderId}: at most ${open.paid} euros.`);
    }
    return { open, args: parsed.data.approved ? args : null };
  });

  // 2. Only now do the work.
  const results = checked.map(({ open, args }) => {
    if (args) console.log(`REFUND ${args.orderId}: ${args.amount} euros`);
    return {
      toolCallId: open.interrupt.toolCallId!,
      content: JSON.stringify(
        args ? { status: "refunded", ...args } : { status: "not refunded" },
      ),
    };
  });
  thread.pending.clear();
  thread.lastAnswer = answer;
  thread.lastResults = results;
  return results;
}

export const refundsRoute = agUi(async ({ input, emit, signal }) => {
  const thread = threads.get(input.threadId) ?? { pending: new Map() };
  threads.set(input.threadId, thread);

  if (input.resume?.length) {
    const results = decide(thread, input.resume);
    for (const result of results) {
      await emit({
        type: EventType.TOOL_CALL_RESULT,
        messageId: crypto.randomUUID(),
        ...result,
      });
    }
    const paid = results.filter((r) => r.content.includes('"refunded"')).length;
    return say(emit, `${paid} of ${results.length} refunds were paid.`);
  }
  if (thread.pending.size)
    throw new PublicError("Answer the open questions first.");

  const suggestions = await suggestRefunds(signal);
  const refunds = suggestions.filter((s) => s.amount > 0);
  // An amount of 0 means that the agent needs more information.
  const unclear = suggestions.filter((s) => s.amount === 0);

  const messageId = crypto.randomUUID();
  const message = {
    id: messageId,
    role: "assistant" as const,
    content: [
      refunds.length ? "I suggest these refunds." : "I suggest no refunds.",
      ...unclear.map(
        (s) =>
          `${s.orderId} needs more information: ${s.customer}: ${s.reason}`,
      ),
    ].join(" "),
    toolCalls: [] as {
      id: string;
      type: "function";
      function: { name: string; arguments: string };
    }[],
  };
  await emit({
    type: EventType.TEXT_MESSAGE_START,
    messageId,
    role: "assistant",
  });
  await emit({
    type: EventType.TEXT_MESSAGE_CONTENT,
    messageId,
    delta: message.content,
  });
  await emit({ type: EventType.TEXT_MESSAGE_END, messageId });

  for (const { orderId, customer, paid, amount, reason } of refunds) {
    const toolCallId = crypto.randomUUID();
    const args = { orderId, amount };
    const json = JSON.stringify(args);
    await emit({
      type: EventType.TOOL_CALL_START,
      toolCallId,
      toolCallName: "issueRefund",
      parentMessageId: messageId,
    });
    await emit({ type: EventType.TOOL_CALL_ARGS, toolCallId, delta: json });
    await emit({ type: EventType.TOOL_CALL_END, toolCallId });
    message.toolCalls.push({
      id: toolCallId,
      type: "function",
      function: { name: "issueRefund", arguments: json },
    });

    const interrupt: Interrupt = {
      id: crypto.randomUUID(),
      reason: "tool_call",
      message: `${customer}: ${reason}`,
      toolCallId,
      responseSchema: z.toJSONSchema(decision),
      expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
      metadata: { "ag-ui:tool-execution": "server", args, paid },
    };
    thread.pending.set(interrupt.id, { interrupt, args, paid });
  }

  // Everything needed to continue must be sent before the run ends.
  await emit({
    type: EventType.MESSAGES_SNAPSHOT,
    messages: [...input.messages, message] as Message[],
  });
  if (!refunds.length) return;
  return {
    type: "interrupt",
    interrupts: [...thread.pending.values()].map((p) => p.interrupt),
  };
});
