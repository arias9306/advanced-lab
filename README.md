# Advanced lab

A lab for streaming multi-agent runs to a browser over the [AG-UI](https://docs.ag-ui.com) protocol. A Hono server runs three subagents in parallel, and an Angular app shows their progress live.

The subagents send prepared answers, so you don't need an API key.

## Run it

You need Node.js and [pnpm](https://pnpm.io). `server` and `web` are separate projects, so install and start each one in its own terminal:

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
- Put `fail` (lowercase) in the topic to make the Risk checker fail while the others finish.

Only the Research page exists so far. The Refunds, Workshop and Screens links have no routes yet.

## Where things are

| File | What it does |
| --- | --- |
| `server/src/index.ts` | HTTP server, CORS and routes |
| `server/src/ag-ui.ts` | Turns a run function into an AG-UI event stream, including errors and aborts |
| `server/src/research.ts` | The `POST /research` run and its three subagents |
| `web/src/app/research/research.ts` | The page: starts, stops, records and replays runs |
| `web/src/app/research/board.ts` | Pure function that applies one event to the board |
| `web/src/app/research/replay-agent.ts` | An agent that plays back recorded events |

## Checks

```bash
cd server && pnpm check    # type check
cd web && pnpm build       # production build
```

There are no automated tests yet.
