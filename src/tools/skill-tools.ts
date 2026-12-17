import {
  listSkillsSchema,
  getSkillSchema,
  skillPayloadSchema,
  updateSkillSchema,
  deleteSkillSchema,
} from "../schemas/skill.js";
import type { ToolRegistry } from "../types/server.js";
import { shareJsonSchema } from "../utils/json-schema-cache.js";

import type { NotraClient } from "../notra-client.js";
import { handleError } from "../utils/mcp.js";
import { apiOutputSchema } from "../utils/output-schema.js";
import { pagedOutput, skillReadOutput } from "../schemas/pagination.js";
import { pageList, readRecord } from "../utils/pagination.js";

export function registerSkillTools(server: ToolRegistry, client: NotraClient) {
  server.tool(
    {
      name: "list_skills",
      description:
        "List your organization's reusable writing skills with each skill's ID, name, description, whether it is a built-in system skill, and last update time. Returns skills (id, name, description, isSystem, updatedAt). Use get_skill for a skill's full instructions. Pages with limit and cursor: pass nextCursor until it is null; totalCount counts every row.",
      annotations: {
        title: "List Skills",
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(listSkillsSchema),
      outputSchema: shareJsonSchema(pagedOutput("listSkills")),
    },
    ({ limit, cursor }) => handleError(async () => pageList(await client.listSkills(), "skills", limit, cursor)),
  );

  server.tool(
    {
      name: "get_skill",
      description:
        "Get one reusable writing skill by name. Large records or an explicit field return skill.chunk instead. Pass skill.nextCursor as cursor with the same field until null. Join chunks before parsing JSON. Returns skill (id, name, description, content with the full instructions, isSystem for built-in system skills, createdAt and updatedAt).",
      annotations: {
        title: "Get Skill",
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(getSkillSchema),
      outputSchema: shareJsonSchema(skillReadOutput),
    },
    ({ name, field, cursor }) =>
      handleError(async () => {
        const result = await client.getSkill(name);
        return { ...result, skill: readRecord(result.skill, field, cursor) };
      }),
  );

  server.tool(
    {
      name: "create_skill",
      description:
        "Save a new reusable writing skill in your organization: a named set of writing instructions plus a short description of when to use it. Returns the created skill, with the same fields as get_skill.",
      annotations: {
        title: "Create Skill",
        readOnlyHint: false,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: false,
      },
      inputSchema: shareJsonSchema(skillPayloadSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("createSkill")),
    },
    (params) => handleError(() => client.createSkill(params)),
  );

  server.tool(
    {
      name: "update_skill",
      description:
        "Update a writing skill by name. To rename, supply currentName and use name for the new name. Only the fields you pass change; description and content are replaced in full and previous versions are not kept. Built-in system skills cannot be renamed. Returns the updated skill, with the same fields as get_skill.",
      annotations: {
        title: "Update Skill",
        readOnlyHint: false,
        openWorldHint: false,
        destructiveHint: true,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(updateSkillSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("patchSkill")),
    },
    ({ currentName, name, ...body }) =>
      handleError(() => client.updateSkill(currentName ?? name!, currentName ? { ...body, name } : body)),
  );

  server.tool(
    {
      name: "delete_skill",
      description:
        "Permanently delete a writing skill by name; it cannot be restored, so confirm with the user first. Built-in system skills cannot be deleted. Returns success, true when the skill was deleted.",
      annotations: {
        title: "Delete Skill",
        readOnlyHint: false,
        openWorldHint: false,
        destructiveHint: true,
        idempotentHint: false,
      },
      inputSchema: shareJsonSchema(deleteSkillSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("deleteSkill")),
    },
    ({ name }) => handleError(() => client.deleteSkill(name)),
  );
}
