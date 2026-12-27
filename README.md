# Advanced lab

A lab for streaming multi-agent runs to a browser over the [AG-UI](https://docs.ag-ui.com) protocol. A Hono server runs three subagents in parallel, and an Angular app shows their progress live.

The Risk checker calls a real OpenAI model through [Mastra](https://mastra.ai). The other two subagents send prepared answers.

## Run it

You need Node.js, [pnpm](https://pnpm.io) and an OpenAI API key. Put the key in `server/.env`, which git ignores:

```bash
OPENAI_API_KEY=your-key-here
```

Without a key, the Risk checker fails and the other two still finish. Each run with a key makes one paid model call.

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

- **Start** runs the three subagents. Their events arrive interleaved, and each subagent gets its own card.
- **Stop** aborts the run in the browser and on the server.
- **Replay ×4** plays the last recorded run back at four times the speed, without the server.
- To see one subagent fail while the others finish, change the model in `risk-checker.ts` to a name that doesn't exist.

## Try the refund desk

The refund agent suggests an amount for each order. You approve, change, reject or skip each one, and the server only logs the refunds.

**Find refunds** makes a paid model call. To use prepared amounts instead, start the server with the flag, or put `REFUNDS_IN_MEMORY=true` in `server/.env`:

```bash
REFUNDS_IN_MEMORY=true pnpm dev
```

The Workshop and Screens links have no routes yet.

## Where things are

| File | What it does |
| --- | --- |
| `server/src/index.ts` | HTTP server, CORS and routes |
| `server/src/ag-ui.ts` | Turns a run function into an AG-UI event stream, including errors and aborts |
| `server/src/research.ts` | The `POST /research` run and its three subagents |
| `server/src/refunds.ts` | The `POST /refunds` run: suggestions, approvals and payment checks |
| `server/src/mastra/agents/refund.ts` | The refund agent: model and instructions |
| `server/src/mastra/agents/risk-checker.ts` | The Risk checker agent: model and instructions |
| `web/src/app/refunds/refunds.ts` | The refund desk page |
| `web/src/app/research/research.ts` | The page: starts, stops, records and replays runs |
| `web/src/app/research/board.ts` | Pure function that applies one event to the board |
| `web/src/app/research/replay-agent.ts` | An agent that plays back recorded events |

## Checks

```bash
cd server && pnpm check    # type check
cd web && pnpm build       # production build
```

There are no automated tests yet.
