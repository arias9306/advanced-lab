import {
  A2uiError,
  A2uiGenerator,
  type AgentToRendererMessage,
  CatalogConfig,
  ComponentPruningTransformer,
  FunctionPruningTransformer,
} from "@a2ui/agent";
import { EventType } from "@ag-ui/core";
import { Agent } from "@mastra/core/agent";
import { agUi, PublicError } from "./ag-ui.js";
import { catalog, CATALOG_ID, show } from "./catalog.js";

// In a real app this comes from your database.
const month = {
  total: 1240,
  limit: 1500,
  categories: [
    { name: "Groceries", spent: 310, budget: 400 },
    { name: "Rent", spent: 700, budget: 700 },
    { name: "Travel", spent: 95, budget: 200 },
    { name: "Fun", spent: 135, budget: 200 },
    { name: "AI", spent: 500, budget: 100 },
  ],
};
const PATHS = ["/total", "/limit", "/categories", "name", "spent", "budget"];

// The model may only use these parts. There is no Button, so its screens are read-only.
const parts = new CatalogConfig(catalog, [
  new ComponentPruningTransformer([
    "Card",
    "Column",
    "Row",
    "List",
    "Text",
    "Divider",
    "Meter",
  ]),
  new FunctionPruningTransformer(["formatString", "formatCurrency"]),
]);
const processor = new A2uiGenerator([parts]).createProcessor({
  supportedCatalogIds: [CATALOG_ID],
});

const designer = new Agent({
  id: "designer",
  name: "Screen designer",
  model: "openai/gpt-6-luna",
  instructions: `You design one small read-only screen that answers a question about this month's spending.
Reply with one A2UI Express block and nothing else.

The data is already on the screen's side. Never write a number yourself. Use only these paths:
$/total and $/limit are the spending and the limit of the whole month, in euros.
$/categories is a list. Inside its template use $name, $spent and $budget.

Example:
<a2ui>
root = Card(page)
page = Column([title, list])
title = Text("## Your categories")
list = List(_template($/categories, item))
item = Column([label, bar])
label = Text(formatString("\${name}: \${formatCurrency(value: \${spent}, currency: 'EUR')}"))
bar = Meter($spent, $budget)
</a2ui>

${processor.promptSnippet}`,
});

// The A2UI check does not know your data, so check the paths yourself.
function unknownPaths(components: unknown): string[] {
  const found = JSON.stringify(components).matchAll(
    /"@?path":"([^"]+)"|\$\{([^{}():]+)\}/g,
  );
  return [...found]
    .map((match) => match[1] ?? match[2]!)
    .filter((path) => !PATHS.includes(path));
}

function toScreen(text: string): AgentToRendererMessage {
  const messages = processor
    .parseResponse(text)
    .flatMap((part) => (part.type === "a2ui" ? part.a2ui : []));
  const [first] = messages;
  if (messages.length !== 1 || !first || !("createSurface" in first)) {
    throw new A2uiError(
      "Reply with exactly one <a2ui> block that defines root.",
    );
  }
  const wrong = unknownPaths(first.createSurface.components);
  if (wrong.length)
    throw new A2uiError(
      `These paths do not exist: ${wrong.join(", ")}. Use only: ${PATHS.join(", ")}`,
    );
  return {
    ...first,
    createSurface: {
      ...first.createSurface,
      surfaceId: `screen-${crypto.randomUUID()}`,
      dataModel: month,
    },
  };
}

export const screensRoute = agUi(async ({ input, emit, signal }) => {
  const question = String(input.forwardedProps?.question ?? "").slice(0, 300);
  const messages: { role: "user" | "assistant"; content: string }[] = [
    { role: "user", content: question },
  ];

  for (let attempt = 1; attempt <= 3; attempt++) {
    const stepName =
      attempt === 1
        ? "Designing the screen"
        : `Correcting the screen (try ${attempt})`;
    await emit({ type: EventType.STEP_STARTED, stepName });
    const { text } = await designer.generate(messages, { abortSignal: signal });
    await emit({ type: EventType.STEP_FINISHED, stepName });
    try {
      return await show(emit, [toScreen(text)]);
    } catch (error) {
      if (!(error instanceof A2uiError)) throw error;
      console.log(`Try ${attempt} refused: ${error.message}`);
      messages.push({ role: "assistant", content: text });
      messages.push({
        role: "user",
        content: `Your screen was refused: ${error.message} Send the whole block again.`,
      });
    }
  }
  throw new PublicError(
    "I could not build a screen for this question. Please ask it in another way.",
  );
});
