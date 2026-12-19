import {
  listGeoPersonasSchema,
  updateGeoPersonaSchema,
  getGeoPersonaResultsSchema,
  getGeoPersonaActivitySchema,
  runGeoPersonaSchema,
  generateGeoPersonasSchema,
  getGeoPersonaGenerationSchema,
  geoPersonaActivityOutputSchema,
} from "../schemas/geo-persona.js";
import type { ToolRegistry } from "../types/server.js";
import { shareJsonSchema } from "../utils/json-schema-cache.js";

import type { NotraClient } from "../notra-client.js";

import { handleError } from "../utils/mcp.js";
import { chartView } from "../utils/views.js";
import { anyOfOutputSchema, apiOutputSchema } from "../utils/output-schema.js";
import { pagedOutput } from "../schemas/pagination.js";
import { pageList } from "../utils/pagination.js";

export function registerGeoPersonaTools(server: ToolRegistry, client: NotraClient) {
  server.tool(
    {
      name: "list_geo_personas",
      description:
        "List a project's GEO personas: AI buyer profiles that hold multi-turn conversations with answer engines that have web search, each with its profile, memories and conversation prompts. Archived personas are included with archivedAt set. A project keeps at most five active personas. Pages with limit and cursor: pass nextCursor until it is null; totalCount counts every row.",
      annotations: {
        title: "List GEO Personas",
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(listGeoPersonasSchema),
      outputSchema: shareJsonSchema(pagedOutput("listGeoPersonas")),
    },
    ({ projectId, limit, cursor }) =>
      handleError(async () => pageList(await client.listGeoPersonas(projectId), "personas", limit, cursor)),
  );

  server.tool(
    {
      name: "update_geo_persona",
      description:
        "Turn a GEO persona on or off for scheduled scans, edit its details, or archive or restore it. Editing details clears its conversation prompts, so call generate_geo_personas with personaId and promptsOnly: true before running it again. archived true archives and disables it so future scans skip it; its past results stay readable. archived false restores it, disabled; it fails when the project already has five active personas. Send archived alone; restore before editing other fields.",
      annotations: {
        title: "Update GEO Persona",
        readOnlyHint: false,
        openWorldHint: false,
        destructiveHint: true,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(updateGeoPersonaSchema),
      outputSchema: anyOfOutputSchema(
        apiOutputSchema("updateGeoPersona"),
        apiOutputSchema("archiveGeoPersona"),
        apiOutputSchema("restoreGeoPersona"),
      ),
    },
    ({ projectId, personaId, archived, ...body }) =>
      handleError(async (): Promise<object> => {
        if (archived === true) return client.archiveGeoPersona(projectId, personaId);
        if (archived === false) return client.restoreGeoPersona(projectId, personaId);
        return client.updateGeoPersona(projectId, personaId, body);
      }),
  );

  server.tool(
    {
      name: "get_geo_persona_results",
      description:
        "Get every turn of one scan's conversations for a GEO persona, per engine: the prompt, the answer, whether the brand was mentioned, its position and the cited sources. Defaults to the latest scan.",
      annotations: {
        title: "Get GEO Persona Results",
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(getGeoPersonaResultsSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("getGeoPersonaResults")),
    },
    ({ projectId, personaId, scanId }) =>
      handleError(async () => {
        const result = await client.getGeoPersonaResults(projectId, personaId, scanId);
        if (!result.results.length && !result.scans.length) {
          const list = await client.listGeoPersonas(projectId).catch(() => null);
          if (list && !list.personas.some(({ id }) => id === personaId))
            throw new Error("Persona not found (HTTP 404)");
        }
        return result;
      }),
  );

  server.tool(
    {
      name: "get_geo_persona_activity",
      description:
        "Get daily checks and brand mentions per GEO persona and persona version. Without days or from, covers the last 30 days. Checks here count every persona answer per turn and engine, so mentions / checks is not the overview's mention rate. Metric definitions: notra://geo/glossary.",
      annotations: {
        title: "Get GEO Persona Activity",
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(getGeoPersonaActivitySchema),
      outputSchema: shareJsonSchema(geoPersonaActivityOutputSchema),
      ...chartView(
        "geo-persona-activity",
        "Mention rate per persona over time",
        "Loading persona activity",
        "Persona activity ready",
      ),
    },
    ({ projectId, ...params }) =>
      handleError(async () => {
        const [activity, list] = await Promise.all([
          client.getGeoPersonaActivity(projectId, params),
          client.listGeoPersonas(projectId).catch(() => null),
        ]);
        return { ...activity, personas: list?.personas.map(({ id, name }) => ({ id, name })) ?? [] };
      }),
  );

  server.tool(
    {
      name: "run_geo_persona",
      description:
        "Play a GEO persona's conversation now. This uses AI credits at twice the rate of a single prompt check. API-based answer engines run in this call, which can take several minutes; the result reports their checks, mentions and engines. Consumer apps are queued as a background scan instead, named by queuedScanId (null when nothing was queued) with its queuedEngines: poll get_geo_scan, passing queuedScanId as scanId. The organization is also returned. If the call fails with a 409 or times out, the run is still finishing on its own; do not run it again, read get_geo_persona_results later.",
      annotations: {
        title: "Run GEO Persona",
        readOnlyHint: false,
        openWorldHint: true,
        destructiveHint: false,
        idempotentHint: false,
      },
      inputSchema: shareJsonSchema(runGeoPersonaSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("runGeoPersona")),
    },
    ({ projectId, personaId }) => handleError(() => client.runGeoPersona(projectId, personaId)),
  );

  server.tool(
    {
      name: "generate_geo_personas",
      description:
        "Start AI persona generation in the background. Uses billed AI credits. With only projectId it creates a full set from the project's brand, prompts and competitors; brief adds one persona; personaId regenerates that persona in place, replacing its details (with promptsOnly, only its conversation prompts). One job runs per project; while one runs, it is returned instead. job is null when none ran recently. Poll get_geo_persona_generation_status until completed or failed, then call list_geo_personas.",
      annotations: {
        title: "Generate Personas",
        readOnlyHint: false,
        openWorldHint: true,
        destructiveHint: true,
        idempotentHint: false,
      },
      inputSchema: shareJsonSchema(generateGeoPersonasSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("generateGeoPersonas")),
    },
    ({ projectId, ...body }) => handleError(() => client.generateGeoPersonas(projectId, body)),
  );

  server.tool(
    {
      name: "get_geo_persona_generation_status",
      description:
        "Get the project's latest GEO persona generation job. job is null when none ran recently. Use it to poll after generate_geo_personas. A job that never started within a few minutes is reported as failed.",
      annotations: {
        title: "Get GEO Persona Generation Status",
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(getGeoPersonaGenerationSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("getGeoPersonaGeneration")),
    },
    ({ projectId }) => handleError(() => client.getGeoPersonaGeneration(projectId)),
  );
}
