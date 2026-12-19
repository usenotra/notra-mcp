import * as z from "zod";
import { geoResourceIdSchema, projectIdSchema } from "./geo-fields.js";

export const geoKeywordsProjectSchema = z.object({
  projectId: projectIdSchema,
});

export const geoKeywordClusterIdSchema = z.object({
  projectId: projectIdSchema,
  clusterId: geoResourceIdSchema.describe(
    "Cluster ID (kwc_…) from list_geo_keywords. IDs change when refresh_geo_keywords regroups the keywords.",
  ),
});
