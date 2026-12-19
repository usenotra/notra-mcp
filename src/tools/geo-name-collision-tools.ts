import {
  addGeoNameCollisionSchema,
  resolveGeoNameCollisionSchema,
  listGeoNameCollisionsSchema,
} from "../schemas/geo-name-collision.js";
import type { ToolRegistry } from "../types/server.js";
import { shareJsonSchema } from "../utils/json-schema-cache.js";

import type { NotraClient } from "../notra-client.js";

import { handleError } from "../utils/mcp.js";
import { anyOfOutputSchema, apiOutputSchema } from "../utils/output-schema.js";

export function registerGeoNameCollisionTools(server: ToolRegistry, client: NotraClient) {
  server.tool(
    {
      name: "list_geo_name_collisions",
      description:
        "List the project's not-confused-with list: other products that share the brand's name (such as Acme at acme.io). Answers that name the brand but are about one of these products don't count as mentions. Accept or dismiss suggestions with resolve_geo_name_collision.",
      annotations: {
        title: "List GEO Name Collisions",
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(listGeoNameCollisionsSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("listGeoNameCollisions")),
    },
    ({ projectId }) => handleError(() => client.listGeoNameCollisions(projectId)),
  );

  server.tool(
    {
      name: "add_geo_name_collision",
      description:
        "Add a same-named product on another domain to the not-confused-with list, so answers about it stop counting as brand mentions from the next scan on. Past results are not recomputed. Matches on domain: a pending suggestion or dismissed entry for it is accepted. Undo with resolve_geo_name_collision (action dismiss).",
      annotations: {
        title: "Exclude Same-Named Product",
        readOnlyHint: false,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(addGeoNameCollisionSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("addGeoNameCollision")),
    },
    ({ projectId, ...body }) => handleError(() => client.addGeoNameCollision(projectId, body)),
  );

  server.tool(
    {
      name: "resolve_geo_name_collision",
      description:
        "accept: a suggested name collision, so answers about that product stop counting as brand mentions from the next scan on. dismiss: a suggestion, or remove an accepted entry; answers about that product count as brand mentions again from the next scan on, and scans won't suggest the domain again (re-add it with add_geo_name_collision). Get IDs from list_geo_name_collisions.",
      annotations: {
        title: "Accept or Dismiss GEO Name Collision",
        readOnlyHint: false,
        openWorldHint: false,
        destructiveHint: true,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(resolveGeoNameCollisionSchema),
      outputSchema: anyOfOutputSchema(
        apiOutputSchema("acceptGeoNameCollision"),
        apiOutputSchema("dismissGeoNameCollision"),
      ),
    },
    ({ projectId, collisionId, action }) =>
      handleError(() =>
        action === "accept"
          ? client.acceptGeoNameCollision(projectId, collisionId)
          : client.dismissGeoNameCollision(projectId, collisionId),
      ),
  );
}
