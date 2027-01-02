import {
  listIntegrationsSchema,
  listRepositoriesSchema,
  selectRepositoriesSchema,
  updateRepositorySchema,
  createGithubIntegrationSchema,
  deleteIntegrationSchema,
  listGithubActivitySchema,
} from "../schemas/integration.js";
import type { ToolRegistry } from "../types/server.js";
import { page, pageList } from "../utils/pagination.js";
import { pagedOutput } from "../schemas/pagination.js";
import { shareJsonSchema } from "../utils/json-schema-cache.js";

import type { NotraClient } from "../notra-client.js";
import { handleError } from "../utils/mcp.js";
import { apiOutputSchema } from "../utils/output-schema.js";

export function registerIntegrationTools(server: ToolRegistry, client: NotraClient) {
  server.tool(
    {
      name: "list_integrations",
      description:
        "List enabled GitHub, Linear and Slack integrations. To connect GitHub, Linear, Slack, Granola, Vercel or an MCP server, give the user that service's URL from connections. A person signs in there. Call again to check connected. For GitHub this means the App is installed; use list_github_repository_catalog to choose repositories.",
      annotations: {
        title: "List Integrations",
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(listIntegrationsSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("listIntegrations")),
    },
    () => handleError(() => client.listIntegrations()),
  );

  server.tool(
    {
      name: "list_social_accounts",
      description:
        "List connected X (twitter) and LinkedIn accounts. Use id as account_id for a matching social destination in schedule_post. Connecting accounts stays in the dashboard.",
      annotations: {
        title: "List Social Accounts",
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(listIntegrationsSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("listSocialAccounts")),
    },
    () => handleError(() => client.listSocialAccounts()),
  );

  server.tool(
    {
      name: "list_github_repository_catalog",
      description:
        "List GitHub repositories the signed-in owner or admin can select from connected GitHub App installations. Requires OAuth or an account key. If incomplete is true, check GitHub access. Use these GitHub IDs only for select_github_repositories.",
      annotations: {
        title: "List GitHub Repository Catalog",
        readOnlyHint: true,
        openWorldHint: true,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(listRepositoriesSchema),
      outputSchema: shareJsonSchema(pagedOutput("listGitHubRepositoryCatalog")),
    },
    ({ limit, cursor }) =>
      handleError(async () => pageList(await client.listGithubRepositoryCatalog(), "repositories", limit, cursor)),
  );

  server.tool(
    {
      name: "select_github_repositories",
      description:
        "Add repositories by GitHub ID from list_github_repository_catalog without deselecting others. Confirm the selection with the user. Requires an owner or admin using OAuth or an account key. Call list_repository_settings for Notra integration IDs.",
      annotations: {
        title: "Select GitHub Repositories",
        readOnlyHint: false,
        openWorldHint: true,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(selectRepositoriesSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("selectGitHubRepositories")),
    },
    (body) => handleError(() => client.selectGithubRepositories(body)),
  );

  server.tool(
    {
      name: "list_repository_settings",
      description:
        "List connected GitHub repositories, including paused ones, with their Notra integration IDs, branches, output types and publishing paths.",
      annotations: {
        title: "List Repository Settings",
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(listRepositoriesSchema),
      outputSchema: shareJsonSchema(pagedOutput("listRepositorySettings")),
    },
    ({ limit, cursor }) =>
      handleError(async () => pageList(await client.listRepositorySettings(), "repositories", limit, cursor)),
  );

  server.tool(
    {
      name: "update_repository_settings",
      description:
        "Change a repository's enabled state, branch or settings for one output type. Omitted fields stay unchanged. Confirm changes to future publishing destinations with the user. No branch is created and nothing is published. Requires an owner or admin using OAuth or an account key.",
      annotations: {
        title: "Update Repository Settings",
        readOnlyHint: false,
        openWorldHint: true,
        destructiveHint: true,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(updateRepositorySchema),
      outputSchema: shareJsonSchema(apiOutputSchema("updateRepositorySettings")),
    },
    ({ integrationId, ...body }) => handleError(() => client.updateRepositorySettings(integrationId, body)),
  );

  server.tool(
    {
      name: "list_github_activity",
      description:
        "List what shipped in a connected GitHub repository: pull requests merged into the default branch (default), commits on it, or published releases, within a time window (default: last 7 days). With detail summary (the default), each body is a short excerpt; pass detail full for whole descriptions, and search to keep only items whose title, body or labels contain a word. Every item includes a labels array with the pull request’s label names. It is empty for commits and releases. Use it to decide what to write about, then write the post yourself with create_post, or let Notra draft it with generate_post. Reads GitHub live; first exhaust nextCursor within this GitHub page (totalCount is for this page), then use pagination.nextPage with no cursor until it is null.",
      annotations: {
        title: "List GitHub Activity",
        readOnlyHint: true,
        openWorldHint: true,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(listGithubActivitySchema),
      outputSchema: shareJsonSchema(pagedOutput("getGitHubActivity")),
    },
    ({ integrationId, detail, limit, cursor, ...params }) =>
      handleError(async () => {
        const result = await client.listGithubActivity(integrationId, { ...params, detail: detail ?? "summary" });
        const { slice, metadata } = page(limit, cursor, result.items);
        return { ...result, items: slice(result.items), ...metadata };
      }),
  );

  server.tool(
    {
      name: "create_github_integration",
      description:
        "Connect a public GitHub repository for content generation. For private repositories, configure access in the Notra dashboard; never request or send a personal access token in chat.",
      annotations: {
        title: "Create GitHub Integration",
        readOnlyHint: false,
        openWorldHint: true,
        destructiveHint: false,
        idempotentHint: false,
      },
      inputSchema: shareJsonSchema(createGithubIntegrationSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("createGitHubIntegration")),
    },
    ({ owner, repo, branch }) =>
      handleError(() => client.createGithubIntegration({ owner, repo, branch: branch ?? undefined })),
  );

  server.tool(
    {
      name: "delete_integration",
      description:
        "Permanently disconnect a GitHub or Linear integration from Notra; it cannot be restored and has to be connected again to be used. Schedules and event triggers that relied on it are disabled, and the response lists them in disabledSchedules and disabledEvents (id, name) along with id, the removed integration's ID, and the organization. Confirm with the user first.",
      annotations: {
        title: "Delete Integration",
        readOnlyHint: false,
        openWorldHint: false,
        destructiveHint: true,
        idempotentHint: false,
      },
      inputSchema: shareJsonSchema(deleteIntegrationSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("deleteIntegration")),
    },
    ({ integrationId }) => handleError(() => client.deleteIntegration(integrationId)),
  );
}
