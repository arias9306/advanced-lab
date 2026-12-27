import { AgentFunction, type AgentToRendererMessage } from "@a2ui/agent";
import type { ComponentApi } from "@a2ui/web_core";
import { basicCatalog } from "@a2ui/web_core/catalogs/basic/v1";
import { DynamicNumberSchema, DynamicStringSchema } from "@a2ui/web_core/v1_0";
import { EventType } from "@ag-ui/core";
import { z } from "zod"; // version 3 schemas, for A2UI
import type { Emit } from "./ag-ui.js";

export const CATALOG_ID = "https://example.com/catalogs/lab/v1";

const Meter: ComponentApi = {
  name: "Meter",
  schema: z.object({
    value: DynamicNumberSchema.describe("The amount used so far"),
    max: DynamicNumberSchema.describe("The limit"),
  }),
};

const checkCoupon = new AgentFunction({
  name: "checkCoupon",
  returnType: "validationResult",
  schema: z.object({ code: DynamicStringSchema }), // text, or a path to text
  handler: ({ code }) => {
    console.log(`checkCoupon("${code}")`);
    return code === "" || code === "ANGULAR10"
      ? { valid: true }
      : { valid: false, message: "We do not know this coupon." };
  },
});

const adult = new AgentFunction({
  name: "adult",
  returnType: "validationResult",
  schema: z.object({ code: DynamicStringSchema }), // text, or a path to text
  handler: ({ code }) => {
    console.log(`adult("${code}")`);
    return code === "" || (!isNaN(code) && +code >= 18)
      ? { valid: true }
      : { valid: false, message: "You need to be more that 18 years old" };
  },
});

export const catalog = basicCatalog.copyWith<ComponentApi>({
  catalogId: CATALOG_ID,
  components: [...basicCatalog.components.values(), Meter],
  agentFunctions: [checkCoupon, adult],
});

// Puts A2UI messages inside an AG-UI event.
export const show = (emit: Emit, messages: AgentToRendererMessage[]) =>
  emit({
    type: EventType.ACTIVITY_SNAPSHOT,
    messageId: crypto.randomUUID(),
    activityType: "a2ui-surface",
    content: { a2ui_operations: messages },
  });
