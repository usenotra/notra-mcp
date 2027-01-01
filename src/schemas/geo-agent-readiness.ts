import * as z from "zod";
import { projectIdSchema } from "./geo-fields.js";

export const getGeoAgentReadinessSchema = z.strictObject({
  projectId: projectIdSchema,
});

export const startGeoAgentReadinessScanSchema = z.strictObject({
  projectId: projectIdSchema,
});
