import {
  listProjectsSchema,
  getProjectSchema,
  createProjectSchema,
  updateProjectSchema,
  deleteProjectSchema,
} from "../schemas/project.js";
import type { ToolRegistry } from "../types/server.js";
import { page } from "../utils/pagination.js";
import { pagedOutput } from "../schemas/pagination.js";
import { shareJsonSchema } from "../utils/json-schema-cache.js";

import type { NotraClient } from "../notra-client.js";

import { handleError } from "../utils/mcp.js";
import { apiOutputSchema } from "../utils/output-schema.js";
import type { ProjectListResponse } from "../types/project.js";

function isProspect(project: ProjectListResponse["projects"][number]) {
  return project.isPitch || /\bprospect\b/i.test(project.name);
}

export function registerProjectTools(server: ToolRegistry, client: NotraClient) {
  server.tool(
    {
      name: "list_projects",
      description:
        "Find projects by name or ID. Requires projects.read. Pitch projects and names containing the word prospect sort last. Returns projects, totalCount and nextCursor. Use a project's id as projectId in GEO and Autopilot tools.",
      annotations: {
        title: "List Projects",
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(listProjectsSchema),
      outputSchema: shareJsonSchema(pagedOutput("listProjects")),
    },
    ({ search, limit, cursor }) =>
      handleError(async () => {
        const result = await client.listProjects();
        const term = search?.toLowerCase();
        const projects = result.projects.filter(
          ({ name, id }) => !term || name.toLowerCase().includes(term) || id.toLowerCase().includes(term),
        );
        projects.sort((a, b) => Number(isProspect(a)) - Number(isProspect(b)));
        const { slice, metadata } = page(limit, cursor, projects);
        return { ...result, projects: slice(projects), ...metadata };
      }),
  );

  server.tool(
    {
      name: "get_project",
      description:
        "Get one GEO project by its ID. Returns project (id, name, brandSettingsId for the linked brand identity, createdAt) and the organization. Use list_projects to find project IDs.",
      annotations: {
        title: "Get Project",
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(getProjectSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("getProject")),
    },
    ({ projectId }) => handleError(() => client.getProject(projectId)),
  );

  server.tool(
    {
      name: "create_project",
      description:
        "Create a GEO project from a brand identity's website. Notra analyzes the site and adds tracked prompts, competitors, conversations and answer engines, which can take up to a minute. If it times out, check list_projects before retrying so you don't create a duplicate. Review them with list_geo_prompts and list_geo_competitors. Scans stay off unless startScan is true. For website, AI traffic or MCP analytics only, set analyticsOnly with websiteUrl instead: the project is saved right away without the analysis and works without the GEO plan. Returns the created project (id, name, brandSettingsId, createdAt) and the organization.",
      annotations: {
        title: "Create Project",
        readOnlyHint: false,
        openWorldHint: true,
        destructiveHint: false,
        idempotentHint: false,
      },
      inputSchema: shareJsonSchema(createProjectSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("createProject")),
    },
    (params) => handleError(() => client.createProject(params)),
  );

  server.tool(
    {
      name: "update_project",
      description:
        "Rename a GEO project or link it to a different brand identity. Send at least one of name or brandSettingsId; omitted fields keep their value. Changes apply immediately and can be reverted by calling this again with the previous values. A new brandSettingsId replaces the current link. Returns the updated project (id, name, brandSettingsId, createdAt) and the organization.",
      annotations: {
        title: "Update Project",
        readOnlyHint: false,
        openWorldHint: false,
        destructiveHint: true,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(updateProjectSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("updateProject")),
    },
    ({ projectId, ...body }) => handleError(() => client.updateProject(projectId, body)),
  );

  server.tool(
    {
      name: "delete_project",
      description:
        "Confirm the workspace and target with the user first. Delete a GEO project and its settings, prompts, sequences, competitors, scans, checks, and reports. This cannot be undone. The organization's last project cannot be deleted. Returns the deleted project's id and the organization.",
      annotations: {
        title: "Delete Project",
        readOnlyHint: false,
        openWorldHint: false,
        destructiveHint: true,
        idempotentHint: false,
      },
      inputSchema: shareJsonSchema(deleteProjectSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("deleteProject")),
    },
    ({ projectId }) => handleError(() => client.deleteProject(projectId)),
  );
}
