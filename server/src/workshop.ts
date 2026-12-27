import {
  type AgentToRendererMessage,
  RendererToAgentMessageProcessor,
  validatePayload,
} from "@a2ui/agent";
import { z } from "zod/v4";
import { agUi, type Emit } from "./ag-ui.js";
import { catalog, CATALOG_ID, show } from "./catalog.js";

const sessions = [
  { id: "signals", title: "Signals in practice", taken: 11, total: 12 },
  { id: "agents", title: "Agents in your app", taken: 4, total: 20 },
];

const path = (value: string) => ({ "@path": value });
const call = (name: string, args: object) => ({ "@call": name, args });

const nameCheck = {
  condition: call("required", { value: path("/form/name") }),
  message: "Enter your name.",
};
const emailCheck = {
  condition: call("email", { value: path("/form/email") }),
  message: "Enter a full email address.",
};
const couponCheck = {
  condition: call("checkCoupon", { code: path("/form/coupon") }),
};
const ageCheck = {
  condition: call("adult", { code: path("/form/age") }),
};

const components = [
  { id: "root", component: "Card", child: "page" },
  {
    id: "page",
    component: "Column",
    children: [
      "title",
      "list",
      "choice",
      "name",
      "email",
      "age",
      "coupon",
      "message",
      "book",
    ],
  },
  { id: "title", component: "Text", text: "## Workshop day" },
  {
    id: "list",
    component: "List",
    children: { path: "/sessions", componentId: "session" },
  },
  {
    id: "session",
    component: "Column",
    children: ["session_title", "session_seats"],
  },
  {
    id: "session_title",
    component: "Text",
    text: call("formatString", {
      value:
        "Session ${@index(offset: 1)}, ${title}: ${taken} of ${total} seats taken",
    }),
  },
  {
    id: "session_seats",
    component: "Meter",
    value: path("taken"),
    max: path("total"),
  },

  {
    id: "choice",
    component: "ChoicePicker",
    displayStyle: "chips",
    label: "Session",
    value: path("/form/session"),
    options: sessions.map(({ id, title }) => ({ label: title, value: id })),
  },
  {
    id: "name",
    component: "TextField",
    label: "Name",
    value: path("/form/name"),
    "@checks": [nameCheck],
  },
  {
    id: "email",
    component: "TextField",
    label: "Email",
    placeholder: "arias@example.com",
    value: path("/form/email"),
    "@checks": [emailCheck],
  },
  {
    id: "age",
    component: "TextField",
    variant: "number",
    label: "Age",
    value: path("/form/age"),
    "@checks": [ageCheck],
  },
  {
    id: "coupon",
    component: "TextField",
    label: "Coupon (try ANGULAR10)",
    value: path("/form/coupon"),
    "@checks": [couponCheck],
  },
  { id: "message", component: "Text", text: path("/message") },
  {
    id: "book",
    component: "Button",
    child: "book_label",
    variant: "primary",
    "@checks": [nameCheck, emailCheck, couponCheck, ageCheck],
    action: {
      event: {
        name: "bookSeat",
        context: {
          session: path("/form/session"),
          name: path("/form/name"),
          email: path("/form/email"),
          age: path("/form/age"),
        },
      },
    },
  },
  { id: "book_label", component: "Text", text: "Book my seat" },
];

const booking = z.object({
  session: z.array(z.string()).length(1),
  name: z.string().min(1),
  email: z.email(),
  age: z.coerce.number().int().min(18),
});

function book(surfaceId: string, context: unknown): AgentToRendererMessage[] {
  const set = (path: string, value: unknown) => ({
    version: "1.0",
    updateDataModel: { surfaceId, path, value },
  });
  const parsed = booking.safeParse(context); // never trust the checks in the browser
  console.log("parsed", parsed);
  if (!parsed.success)
    return [
      set("/message", "Please check the form."),
    ] as AgentToRendererMessage[];

  const index = sessions.findIndex((s) => s.id === parsed.data.session[0]);
  const session = sessions[index];
  if (!session)
    return [
      set("/message", "This session does not exist."),
    ] as AgentToRendererMessage[];
  if (session.taken >= session.total) {
    return [
      set("/message", `“${session.title}” is full. Please choose another one.`),
    ] as AgentToRendererMessage[];
  }

  session.taken += 1;
  return [
    set(`/sessions/${index}/taken`, session.taken),
    {
      version: "1.0",
      updateComponents: {
        surfaceId,
        components: [
          {
            id: "page",
            component: "Column",
            children: ["title", "list", "done"],
          }, // the form is gone
          {
            id: "done",
            component: "Text",
            text: `### See you there, ${parsed.data.name}!`,
          },
        ],
      },
    },
  ] as AgentToRendererMessage[];
}

const send = async (emit: Emit, messages: AgentToRendererMessage[]) => {
  validatePayload([catalog], messages); // throws when our own screen is wrong
  await show(emit, messages);
};

export const workshopRoute = agUi(async ({ input, emit }) => {
  const fromScreen = input.forwardedProps?.a2uiMessage;
  if (!fromScreen) {
    return send(emit, [
      {
        version: "1.0",
        createSurface: {
          surfaceId: `workshop-${crypto.randomUUID()}`,
          catalogId: CATALOG_ID,
          components,
          dataModel: {
            sessions,
            form: {
              session: ["signals"],
              name: "",
              email: "",
              coupon: "",
              age: "",
            },
            message: "",
          },
        },
      },
    ] as AgentToRendererMessage[]);
  }

  const processor = new RendererToAgentMessageProcessor({
    catalogs: [catalog],
    onAction: async ({ action }) => {
      if (action.name !== "bookSeat") return false;
      await send(emit, book(action.surfaceId, action.context));
      return true;
    },
    onError: ({ error }) => console.error("The browser reports:", error),
  });
  const { replies } = await processor.processMessage(fromScreen);
  if (replies.length) await show(emit, replies);
});
