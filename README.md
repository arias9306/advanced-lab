# Advanced lab

A lab for learning [AG-UI](https://docs.ag-ui.com), which streams agent runs to a browser, and A2UI, which describes a screen as data. A Hono server runs the agents, and an Angular app shows the results.

| Page | What it shows | Calls a model |
| --- | --- | --- |
| Research | Three subagents running in parallel, with live progress | Yes, for the Risk checker |
| Refunds | An agent that suggests refunds and waits for a person to approve them | Yes, unless you set a flag |
| Workshop | A sign-up form that the server describes and Angular draws | No |
| Screens | A read-only screen that a model designs to answer your question | Yes |

The model calls go to OpenAI through [Mastra](https://mastra.ai).

## Run it

You need Node.js, [pnpm](https://pnpm.io) and an OpenAI API key. Put the key in `server/.env`, which git ignores:

```bash
OPENAI_API_KEY=your-key-here
```

Research and Refunds each make one paid model call per run, and Screens makes up to three. Without a key, the Risk checker fails while the other two subagents finish, Refunds only works with its flag, and Screens doesn't work.

`server` and `web` are separate projects, so install and start each one in its own terminal:

```bash
cd server
pnpm install
pnpm dev        # http://localhost:4300
```

```bash
cd web
pnpm install
pnpm start      # http://localhost:4200
```

Open <http://localhost:4200>. Keep these ports: the server's CORS origin and the web app's server URL are both hardcoded.

## Try the research board

- **Start** runs the three subagents. The Risk checker uses a real model, and the other two send prepared answers. Their events arrive interleaved, and each subagent gets its own card.
- **Stop** aborts the run in the browser and on the server.
- **Replay ×4** plays the last recorded run back at four times the speed, without the server.
- To see one subagent fail while the others finish, change the model in `risk-checker.ts` to a name that doesn't exist.

## Try the refund desk

The refund agent suggests an amount for each order. You approve, change, reject or skip each one, and the server only logs the refunds.

To use prepared amounts instead of the model, start the server with the flag, or put `REFUNDS_IN_MEMORY=true` in `server/.env`:

```bash
REFUNDS_IN_MEMORY=true pnpm dev
```

## Try the workshop form

Press **Show the form**, fill it in and book a seat.

- The name and email are checked in the browser. The age and coupon checks run on the server while you type.
- The coupon is optional. `ANGULAR10` is the only valid code.
- "Signals in practice" has one seat left. Book it, then show the form again and book it a second time to see the "full" message.

Bookings are kept in memory, so restarting the server resets the seats.

## Try the screens page

Ask a question about this month's spending, such as "Which budgets are nearly used up?", and press **Ask**. The model designs a screen from a small set of components, and the server adds the numbers, which are sample data in `screens.ts`.

The server checks each design before showing it. If a design breaks the rules or uses data that doesn't exist, the model gets the error and tries again, up to three tries in total. The server logs each refused try.

## Where things are

| File | What it does |
| --- | --- |
| `server/src/index.ts` | HTTP server, CORS and routes |
| `server/src/ag-ui.ts` | Turns a run function into an AG-UI event stream, including errors and aborts |
| `server/src/research.ts` | The `POST /research` run and its three subagents |
| `server/src/refunds.ts` | The `POST /refunds` run: suggestions, approvals and payment checks |
| `server/src/workshop.ts` | The `POST /workshop` run: the form's components, data and booking rules |
| `server/src/screens.ts` | The `POST /screens` run: the designer agent, its sample data and the design checks |
| `server/src/catalog.ts` | The A2UI components and server functions that a screen can use |
| `server/src/mastra/agents/refund.ts` | The refund agent: model and instructions |
| `server/src/mastra/agents/risk-checker.ts` | The Risk checker agent: model and instructions |
| `web/src/app/research/research.ts` | The research page: starts, stops, records and replays runs |
| `web/src/app/research/board.ts` | Pure function that applies one event to the board |
| `web/src/app/research/replay-agent.ts` | An agent that plays back recorded events |
| `web/src/app/refunds/refunds.ts` | The refund desk page |
| `web/src/app/workshop/workshop.ts` | The workshop page |
| `web/src/app/screens/screens.ts` | The screens page |
| `web/src/app/a2ui/a2ui-link.ts` | Connects A2UI screens to AG-UI runs |
| `web/src/app/a2ui/meter.ts` | The custom `Meter` component |
| `web/src/styles.css` | Global styles and the A2UI theme variables |

## Checks

```bash
cd server && pnpm check    # type check
cd web && pnpm build       # production build
```

There are no automated tests yet.
