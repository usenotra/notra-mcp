import type { NotraClient } from "../notra-client.js";
import { getGeoShoppingSchema, geoShoppingOutputSchema } from "../schemas/geo-shopping.js";
import type { ToolRegistry } from "../types/server.js";
import { withTriggerRate } from "../utils/geo-shopping.js";
import { shareJsonSchema } from "../utils/json-schema-cache.js";
import { handleError } from "../utils/mcp.js";

const READ_ONLY = { readOnlyHint: true, openWorldHint: false, destructiveHint: false, idempotentHint: true } as const;

/**
 * Shared by every shopping tool: where the data comes from, the window, the
 * denominator and the trigger rate this server adds.
 */
const SAMPLING =
  "From the ChatGPT answers scans sample while shoppingTracking is on (get_geo_settings); answers without products count too. Without days or from, covers the last 30 days; narrow it with scanId or promptId. Also returns runs, runsWithProducts, prompts, triggerRate (runsWithProducts / runs, null without answers; read it first, since a low rate explains low or empty results) and the organization. Metric definitions: notra://geo/glossary.";

export function registerGeoShoppingTools(server: ToolRegistry, client: NotraClient) {
  server.tool(
    {
      name: "get_geo_shopping_products",
      description: `List the products ChatGPT Shopping shows for the project's prompts, most often shown first. Returns products (per product: title, brand, own for the project's brand, runs, visibilityRate, prompts, avgPosition, carded and mentioned counts, merchants with each card's price, link and price or stock issues, topPrompts, min and max price, rating, reviews, link and lastSeenAt). ${SAMPLING}`,
      annotations: { title: "Get GEO Shopping Products", ...READ_ONLY },
      inputSchema: shareJsonSchema(getGeoShoppingSchema),
      outputSchema: shareJsonSchema(geoShoppingOutputSchema("getGeoShoppingProducts")),
    },
    ({ projectId, ...params }) =>
      handleError(async () => withTriggerRate(await client.getGeoShoppingProducts(projectId, params))),
  );

  server.tool(
    {
      name: "get_geo_shopping_brands",
      description: `Rank the product brands ChatGPT Shopping shows, with the project's own brand marked, to compare against competitors. Products under the company name or an alias count as one brand. Returns brands (per brand: brand, own, runs, visibilityRate, avgPosition of its best slot per answer, products, carded and mentioned counts). ${SAMPLING}`,
      annotations: { title: "Get GEO Shopping Brands", ...READ_ONLY },
      inputSchema: shareJsonSchema(getGeoShoppingSchema),
      outputSchema: shareJsonSchema(geoShoppingOutputSchema("getGeoShoppingBrands")),
    },
    ({ projectId, ...params }) =>
      handleError(async () => withTriggerRate(await client.getGeoShoppingBrands(projectId, params))),
  );

  server.tool(
    {
      name: "get_geo_shopping_merchants",
      description: `Rank the merchants behind ChatGPT Shopping product cards by their share of all cards. Returns merchants (per merchant domain: offers, share of every card from 0 to 1, runs, products, avgPosition and issues, the checked links with a price or stock issue). ${SAMPLING}`,
      annotations: { title: "Get GEO Shopping Merchants", ...READ_ONLY },
      inputSchema: shareJsonSchema(getGeoShoppingSchema),
      outputSchema: shareJsonSchema(geoShoppingOutputSchema("getGeoShoppingMerchants")),
    },
    ({ projectId, ...params }) =>
      handleError(async () => withTriggerRate(await client.getGeoShoppingMerchants(projectId, params))),
  );

  server.tool(
    {
      name: "get_geo_shopping_issues",
      description: `List ChatGPT Shopping product cards whose merchant page disagrees with the card, newest check first: a price more than 1% off (price) or an item out of stock or discontinued (stock). Each scan reads every carded merchant link once. Returns checkedOffers (merchant links that could be read) and issues (per card: scanId, link, title, merchant, issues, shownPrice and shownCurrency from the card, merchantPrice, regularPrice, merchantCurrency, availability and checkedAt). ${SAMPLING}`,
      annotations: { title: "Get GEO Shopping Issues", ...READ_ONLY },
      inputSchema: shareJsonSchema(getGeoShoppingSchema),
      outputSchema: shareJsonSchema(geoShoppingOutputSchema("getGeoShoppingIssues")),
    },
    ({ projectId, ...params }) =>
      handleError(async () => withTriggerRate(await client.getGeoShoppingIssues(projectId, params))),
  );
}
