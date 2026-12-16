import {
  listGeoContentGapsSchema,
  listGeoContentBriefsSchema,
  planGeoContentBriefSchema,
  getGeoContentBriefSchema,
  approveGeoContentBriefSchema,
  claimGeoContentSchema,
  releaseGeoContentClaimSchema,
  reportGeoContentAgentFailureSchema,
  updateGeoContentBriefSchema,
  updateGeoContentGapSchema,
} from "../schemas/geo-brief.js";
import type { ToolRegistry } from "../types/server.js";
import { page, pageList } from "../utils/pagination.js";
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
        "Page through GEO content gaps. The limit applies per gap type, totalCount sums all types. promptGaps: at least half the engines answering in the last 30 days omitted the brand, even without competitors; won gaps with a brief stay listed. searchGaps: untracked queries, metrics and recommendations (engine is google or bing, absent means Google). Query page fields and Google-ranked page evidence are Google-only; a Bing recommendation can still match existing content. Use sourceKind search_console and the gap id to plan a brief for either engine. Also returns aiSearchGaps (web searches without a brand mention or citation), hasScanData, snapshotReady and the organization.",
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
        const { slice, metadata } = page(limit, cursor, promptGaps, searchGaps, aiSearchGaps);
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
        "Ignore a prompt gap from list_geo_content_gaps so it stops appearing there and in brief planning, or restore it with ignored false. Ignored gaps are not listed anywhere, so keep the promptId if you may want to restore it. Only promptGaps rows can be ignored. Returns the promptId, its new ignored state and the organization.",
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
        "List a project's GEO content briefs. A brief is the outline of a GEO post; match a post to its brief by postId. Returns briefs (per brief: id, topic, workingTitle, status, postId and createdAt) and the organization. Pages with limit and cursor: pass nextCursor until it is null; totalCount counts every row.",
      annotations: {
        title: "List GEO Content Briefs",
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(listGeoContentBriefsSchema),
      outputSchema: shareJsonSchema(pagedOutput("listGeoContentBriefs")),
    },
    ({ projectId, limit, cursor }) =>
      handleError(async () => pageList(await client.listGeoContentBriefs(projectId), "briefs", limit, cursor)),
  );

  server.tool(
    {
      name: "plan_geo_content_brief",
      description:
        "Research a topic and save a GEO content brief as a draft. Uses billed AI credits and can take a few minutes; confirm with the user first. If an open brief already exists for the same source, it is reused instead. Set autoApprove to also start the article writer, which creates a post. Returns briefId, brief (the outline: target prompt, sections, FAQ, internal links, checklist and research notes), status, runId and postId (null until the writer starts) and the organization. Edit the draft with update_geo_content_brief. If the call times out, the research may still finish; check list_geo_content_briefs before running it again.",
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
      description:
        "Get a single GEO content brief. Returns brief (id, topic, the outline in brief with sections, FAQ, internal links and checklist, status, autoApproved, the writer's runId, the resulting postId, humanized, error and timestamps) and the organization. Use get_post for the article itself.",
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
        "Edit a GEO content brief, the outline of a GEO post. Omitted fields keep their value; list fields replace the whole list, so send the full outline when changing sections. Only briefs in draft or failed status can be edited, and the draft post's plan is updated with them. Editing drops research notes such as the baseline and recommended angle. To change a finished article, use update_post. Returns the updated brief, in the same shape as get_geo_content_brief, and the organization.",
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
        "Approve a GEO content brief and start the article writer, which uses billed AI credits; confirm with the user first. Only briefs in draft or failed status can be approved. Returns 409 while another agent holds a claim on the brief or its gap; if you hold the claim yourself, approving hands the writing to Notra and releases it. Returns runId (the writer run) and the organization. Poll get_geo_content_brief for writer progress; the finished article appears as a post.",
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
        "Claim a GEO content gap or brief before your own agent writes the article, so Notra's writer, Autopilot and other agents leave it alone. Send briefId, or sourceKind with the gap's sourceId from list_geo_content_gaps, plus your agent's name. Returns 409 while another agent holds the claim or Notra is already writing the brief. Calling it again with the same credentials renews the claim. Saving the brief's draft post with update_post releases it; otherwise call release_geo_content_claim when done, or report_geo_content_agent_failure if you cannot finish. Returns sourceKind, sourceId, agent, expiresAt and the organization.",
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
        "Release your claim on a GEO content gap or brief so Notra or another agent can write it. Send the same briefId or sourceKind and sourceId you claimed. Returns released, false when there was no claim to release, and 409 when someone else holds it.",
      annotations: {
        title: "Release GEO Content Claim",
        readOnlyHint: false,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(releaseGeoContentClaimSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("releaseGeoContentClaim")),
    },
    ({ projectId, ...body }) => handleError(() => client.releaseGeoContentClaim(projectId, body)),
  );

  server.tool(
    {
      name: "report_geo_content_agent_failure",
      description:
        "Tell Notra your agent could not write a claimed GEO article. Releases your claim and saves the reason as the error on the gap's open brief, if it has one, so the team sees why. Returns released and 409 when someone else holds the claim.",
      annotations: {
        title: "Report GEO Content Agent Failure",
        readOnlyHint: false,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: false,
      },
      inputSchema: shareJsonSchema(reportGeoContentAgentFailureSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("reportGeoContentAgentFailure")),
    },
    ({ projectId, ...body }) => handleError(() => client.reportGeoContentAgentFailure(projectId, body)),
  );
}
