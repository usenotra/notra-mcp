import {
  listGeoContentGapsSchema,
  listGeoContentBriefsSchema,
  planGeoContentBriefSchema,
  getGeoContentBriefSchema,
  approveGeoContentBriefSchema,
  claimGeoContentSchema,
  releaseGeoContentClaimSchema,
  updateGeoContentBriefSchema,
  updateGeoContentGapSchema,
} from "../schemas/geo-brief.js";
import type { ToolRegistry } from "../types/server.js";
import { pageListsByBytes } from "../utils/pagination.js";
import { pagedOutput } from "../schemas/pagination.js";
import { shareJsonSchema } from "../utils/json-schema-cache.js";

import type { NotraClient } from "../notra-client.js";

import { handleError } from "../utils/mcp.js";
import { apiOutputSchema } from "../utils/output-schema.js";

export function registerGeoBriefTools(server: ToolRegistry, client: NotraClient) {
  server.tool(
    {
      name: "list_geo_content_gaps",
      description:
        "Page through GEO content gaps. Limit per type, totalCount across types. Large pages end early. Pass nextCursor as cursor until null. promptGaps: at least half the engines answering in the last 30 days omitted the brand, even without competitors; won gaps with a brief stay listed. searchGaps: untracked queries, metrics and recommendations (engine is google or bing, absent means Google). Query page fields and Google-ranked page evidence are Google-only; a Bing recommendation can still match existing content. Use sourceKind search_console and the gap id to plan a brief for either engine. aiSearchGaps are web searches without a brand mention or citation.",
      annotations: {
        title: "List GEO Content Gaps",
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(listGeoContentGapsSchema),
      outputSchema: shareJsonSchema(pagedOutput("listGeoContentGaps")),
    },
    ({ projectId, limit, cursor }) =>
      handleError(async () => {
        const result = await client.listGeoContentGaps(projectId);
        const { promptGaps, searchGaps, aiSearchGaps } = result;
        const { slice, metadata } = pageListsByBytes(limit, cursor, promptGaps, searchGaps, aiSearchGaps);
        return {
          ...result,
          promptGaps: slice(promptGaps),
          searchGaps: slice(searchGaps),
          aiSearchGaps: slice(aiSearchGaps),
          ...metadata,
        };
      }),
  );

  server.tool(
    {
      name: "update_geo_content_gap",
      description:
        "Ignore a prompt gap from list_geo_content_gaps so it stops appearing there and in brief planning, or restore it with ignored false. Ignored gaps are not listed anywhere, so keep the promptId if you may want to restore it. Only promptGaps rows can be ignored.",
      annotations: {
        title: "Update GEO Content Gap",
        readOnlyHint: false,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(updateGeoContentGapSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("updateGeoContentGap")),
    },
    ({ projectId, promptId, ignored }) => handleError(() => client.updateGeoContentGap(projectId, promptId, ignored)),
  );

  server.tool(
    {
      name: "list_geo_content_briefs",
      description:
        "List the project's 20 most recent GEO content briefs. Match posts by postId and check status for completion.",
      annotations: {
        title: "List GEO Content Briefs",
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(listGeoContentBriefsSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("listGeoContentBriefs")),
    },
    ({ projectId }) => handleError(() => client.listGeoContentBriefs(projectId)),
  );

  server.tool(
    {
      name: "plan_geo_content_brief",
      description:
        "Research a GEO content brief or reuse an open brief for the same source. Uses billed AI credits. Confirm first. Planning takes minutes. Set wait false to return immediately and poll get_geo_content_brief with briefId while planning. Edit drafts with update_geo_content_brief. autoApprove also starts the writer. A postId can exist before writing finishes. On timeout, check list_geo_content_briefs before retrying.",
      annotations: {
        title: "Plan GEO Content Brief",
        readOnlyHint: false,
        openWorldHint: true,
        destructiveHint: true,
        idempotentHint: false,
      },
      inputSchema: shareJsonSchema(planGeoContentBriefSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("planGeoContentBrief")),
    },
    ({ projectId, ...body }) => handleError(() => client.planGeoContentBrief(projectId, body)),
  );

  server.tool(
    {
      name: "get_geo_content_brief",
      description: "Get a single GEO content brief. Use get_post for the article itself.",
      annotations: {
        title: "Get GEO Content Brief",
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(getGeoContentBriefSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("getGeoContentBrief")),
    },
    ({ projectId, briefId }) => handleError(() => client.getGeoContentBrief(projectId, briefId)),
  );

  server.tool(
    {
      name: "update_geo_content_brief",
      description:
        "Edit a GEO content brief, the outline of a GEO post. Omitted fields keep their value; list fields replace the whole list, so send the full outline when changing sections. Only briefs in draft or failed status can be edited, and the draft post's plan is updated with them. Editing preserves research notes such as the baseline and recommended angle. To change a finished article, use update_post.",
      annotations: {
        title: "Update GEO Content Brief",
        readOnlyHint: false,
        openWorldHint: false,
        destructiveHint: true,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(updateGeoContentBriefSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("updateGeoContentBrief")),
    },
    ({ projectId, briefId, ...body }) => handleError(() => client.updateGeoContentBrief(projectId, briefId, body)),
  );

  server.tool(
    {
      name: "approve_geo_content_brief",
      description:
        "Approve a GEO content brief and start the article writer, which uses billed AI credits; confirm with the user first. Only briefs in draft or failed status can be approved. Returns 409 while another agent holds a claim on the brief or its gap; if you hold the claim yourself, approving hands the writing to Notra and releases it. Poll get_geo_content_brief until completed or failed. A linked postId alone does not mean writing finished.",
      annotations: {
        title: "Approve GEO Content Brief",
        readOnlyHint: false,
        openWorldHint: true,
        destructiveHint: true,
        idempotentHint: false,
      },
      inputSchema: shareJsonSchema(approveGeoContentBriefSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("approveGeoContentBrief")),
    },
    ({ projectId, briefId }) => handleError(() => client.approveGeoContentBrief(projectId, briefId)),
  );

  server.tool(
    {
      name: "claim_geo_content",
      description:
        "Claim a GEO content gap or brief before your own agent writes the article, so Notra's writer, Autopilot and other agents leave it alone. Send briefId, or sourceKind with the gap's sourceId from list_geo_content_gaps, plus your agent's name. Returns 409 while another agent holds the claim or Notra is already writing the brief. Calling it again with the same credentials renews the claim. Saving the brief's draft post with update_post releases it; otherwise call release_geo_content_claim when done, with a reason if you cannot finish.",
      annotations: {
        title: "Claim GEO Content",
        readOnlyHint: false,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(claimGeoContentSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("claimGeoContent")),
    },
    ({ projectId, ...body }) => handleError(() => client.claimGeoContent(projectId, body)),
  );

  server.tool(
    {
      name: "release_geo_content_claim",
      description:
        "Release your claim on a GEO content gap or brief so Notra or another agent can write it. Send the same briefId or sourceKind and sourceId you claimed. If your agent could not write the article, add reason: it is saved as the error on the gap's open brief, if it has one, so the team sees why. released is false when there was no claim to release; 409 when someone else holds it.",
      annotations: {
        title: "Release GEO Content Claim",
        readOnlyHint: false,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: false,
      },
      inputSchema: shareJsonSchema(releaseGeoContentClaimSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("releaseGeoContentClaim")),
    },
    ({ projectId, reason, ...body }) =>
      handleError(() =>
        reason === undefined
          ? client.releaseGeoContentClaim(projectId, body)
          : client.reportGeoContentAgentFailure(projectId, { ...body, reason }),
      ),
  );
}
