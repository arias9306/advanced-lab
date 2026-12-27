import { Agent } from "@mastra/core/agent";

export const riskAgent = new Agent({
  id: "risk",
  name: "Risk checker",
  model: "openai/gpt-6-luna",
  instructions:
    "You find the risks in a technical decision. Answer in two short sentences.",
});
