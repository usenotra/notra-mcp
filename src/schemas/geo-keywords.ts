import * as z from "zod";
import { geoResourceIdSchema, projectIdSchema } from "./geo-fields.js";

export const geoKeywordsProjectSchema = z.strictObject({
  projectId: projectIdSchema,
});

export const geoKeywordClusterIdSchema = z.strictObject({
  projectId: projectIdSchema,
  clusterId: geoResourceIdSchema.describe(
    "Cluster ID (kwc_…) from list_geo_keywords. IDs change when refresh_geo_keywords regroups the keywords.",
  ),
});
