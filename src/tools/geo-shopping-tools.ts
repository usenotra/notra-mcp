import type { NotraClient } from "../notra-client.js";
import { getGeoShoppingSchema, geoShoppingOutputSchema } from "../schemas/geo-shopping.js";
import type { ToolRegistry } from "../types/server.js";
import { withTriggerRate } from "../utils/geo-shopping.js";
import { shareJsonSchema } from "../utils/json-schema-cache.js";
import { handleError } from "../utils/mcp.js";
import { anyOfOutputSchema } from "../utils/output-schema.js";

const READ_ONLY = { readOnlyHint: true, openWorldHint: false, destructiveHint: false, idempotentHint: true } as const;

export function registerGeoShoppingTools(server: ToolRegistry, client: NotraClient) {
  server.tool(
    {
      name: "get_geo_shopping",
      description:
        "Read what ChatGPT Shopping shows for the project's prompts. view products: the products shown, most often first, with their merchants, prices and price or stock issues. brands: product brands ranked with the project's own marked, to compare against competitors; products under the company name or an alias count as one brand, avgPosition is its best slot per answer. merchants: merchants behind the product cards ranked by share of all cards (0 to 1). issues: cards whose merchant page disagrees with the card, newest check first: a price more than 1% off (price) or an item out of stock or discontinued (stock); each scan reads every carded merchant link once, checkedOffers counts the links that could be read. From the ChatGPT answers scans sample while shoppingTracking is on (get_geo_settings); answers without products count too. Without days or from, covers the last 30 days; narrow it with scanId or promptId. Read triggerRate (runsWithProducts / runs, null without answers) first: a low rate explains low or empty results. Metric definitions: notra://geo/glossary.",
      annotations: { title: "Get GEO Shopping", ...READ_ONLY },
      inputSchema: shareJsonSchema(getGeoShoppingSchema),
      outputSchema: anyOfOutputSchema(...geoShoppingOutputSchema.map((schema) => shareJsonSchema(schema))),
    },
    ({ projectId, view, ...params }) =>
      handleError(async () => {
        switch (view) {
          case "products":
            return withTriggerRate(await client.getGeoShoppingProducts(projectId, params));
          case "brands":
            return withTriggerRate(await client.getGeoShoppingBrands(projectId, params));
          case "merchants":
            return withTriggerRate(await client.getGeoShoppingMerchants(projectId, params));
          case "issues":
            return withTriggerRate(await client.getGeoShoppingIssues(projectId, params));
        }
      }),
  );
}
