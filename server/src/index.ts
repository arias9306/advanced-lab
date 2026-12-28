import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { researchRoute } from "./research.js";
import { refundsRoute } from "./refunds.js";
import { workshopRoute } from "./workshop.js";
import { screensRoute } from "./screens.js";

const app = new Hono();
app.use(cors({ origin: "http://localhost:4200" }));
app.post("/research", researchRoute);
app.post("/refunds", refundsRoute);
app.post("/workshop", workshopRoute);
app.post("/screens", screensRoute);

serve({ fetch: app.fetch, port: 4300, hostname: "127.0.0.1" }, () =>
  console.log("Lab server: http://localhost:4300"),
);
