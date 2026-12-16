import { geoKeywordClusterIdSchema, geoKeywordsProjectSchema } from "../schemas/geo-keywords.js";
import type { ToolRegistry } from "../types/server.js";
import { shareJsonSchema } from "../utils/json-schema-cache.js";

import type { NotraClient } from "../notra-client.js";

import { handleError } from "../utils/mcp.js";
import { apiOutputSchema } from "../utils/output-schema.js";

export function registerGeoKeywordTools(server: ToolRegistry, client: NotraClient) {
  server.tool(
    {
      name: "list_geo_keywords",
      description:
        "List a GEO project's keyword clusters: what people search on Google (Search Console), Bing (Webmaster Tools) and through AI engines, grouped into clusters one page could answer, strongest first. Each cluster has impressions, AI searches, the tracked prompt that asks for the same thing with its mention rate per engine, the ranking page, SEO metrics (null until an SEO data provider reports them; seo says which exist), nextAction and idea (the Autopilot idea already on it). nextAction fix_page or write_page: queue it with queue_geo_keyword_autopilot. track_prompt: track suggestedPrompt with create_geo_prompt. covered: its gap is in list_geo_content_gaps. Returns 403 while Keywords (beta) is off for the workspace.",
      annotations: {
        title: "List GEO Keywords",
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(geoKeywordsProjectSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("listGeoKeywords")),
    },
    ({ projectId }) => handleError(() => client.listGeoKeywords(projectId)),
  );

  server.tool(
    {
      name: "get_geo_keyword_cluster",
      description:
        "Get one keyword cluster with every keyword in it (sources, impressions, position, ranking page, AI engines that searched it and SEO metrics), its tracked prompt, nextAction and the Autopilot idea already on it. Get IDs from list_geo_keywords.",
      annotations: {
        title: "Get GEO Keyword Cluster",
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(geoKeywordClusterIdSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("getGeoKeywordCluster")),
    },
    ({ projectId, clusterId }) => handleError(() => client.getGeoKeywordCluster(projectId, clusterId)),
  );

  server.tool(
    {
      name: "refresh_geo_keywords",
      description:
        "Rebuild a project's keyword clusters from the latest Search Console, Bing and AI search data with a model call, pairing each with a tracked prompt. Takes up to a minute and changes cluster IDs. Limited to 5 per workspace every 10 minutes, so list_geo_keywords first and refresh only when refreshedAt is old or the sources changed. Returns the new clusters.",
      annotations: {
        title: "Refresh GEO Keywords",
        readOnlyHint: false,
        openWorldHint: true,
        destructiveHint: false,
        idempotentHint: false,
      },
      inputSchema: shareJsonSchema(geoKeywordsProjectSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("refreshGeoKeywords")),
    },
    ({ projectId }) => handleError(() => client.refreshGeoKeywords(projectId)),
  );

  server.tool(
    {
      name: "queue_geo_keyword_autopilot",
      description:
        "Queue a keyword cluster's next step in Autopilot as an idea, like the Keywords page: a fix for the page its searches land on (nextAction fix_page) or a new page (write_page). Nothing is written or charged until someone writes the idea. Needs a workspace owner or admin and the Autopilot plan. Fails for clusters whose nextAction is track_prompt or covered, or when Autopilot already has the idea. Returns findingId; follow it with the Autopilot tools.",
      annotations: {
        title: "Queue GEO Keyword in Autopilot",
        readOnlyHint: false,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(geoKeywordClusterIdSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("queueGeoKeywordAutopilot")),
    },
    ({ projectId, clusterId }) => handleError(() => client.queueGeoKeywordAutopilot(projectId, clusterId)),
  );
}
