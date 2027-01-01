import * as z from "zod";
import { pageInput } from "./pagination.js";
import { geoResourceIdSchema, geoShortTextSchema, projectIdSchema } from "./geo-fields.js";

export const listProjectsSchema = z.strictObject({
  ...pageInput,
  search: geoShortTextSchema.optional().describe("Match part of a project name or ID, ignoring case."),
});

export const getProjectSchema = z.strictObject({
  projectId: projectIdSchema,
});

const projectType = z
  .enum(["business", "publication"])
  .optional()
  .describe("For publications, tracked brands are editorial subjects. New projects default to business.");

export const createProjectSchema = z
  .strictObject({
    projectType,
    name: geoShortTextSchema.describe("Display name for the project, usually the brand or website it tracks"),
    brandSettingsId: geoResourceIdSchema
      .optional()
      .describe("Brand identity ID to link (see list_brand_identities). Defaults to the default brand identity."),
    startScan: z
      .boolean()
      .optional()
      .describe(
        "Turn on recurring scans and start the first one now. Uses AI credits, so ask the user first. Defaults to false, which leaves tracking off until update_geo_settings sets enabled to true. Can't be combined with analyticsOnly.",
      ),
    analyticsOnly: z
      .boolean()
      .optional()
      .describe(
        "Save the project for website, AI traffic and MCP analytics only: no website analysis, prompts or GEO settings, and no GEO plan needed, so it returns right away. Use it when the user only wants analytics.",
      ),
    websiteUrl: z
      .string()
      .trim()
      .min(1)
      .max(2048)
      .optional()
      .describe(
        "With analyticsOnly, the site to track instead of brandSettingsId, such as https://example.com. Links the brand identity on that host, or creates one. Events from this host and its subdomains count.",
      ),
  })
  .refine(({ analyticsOnly, startScan }) => !(analyticsOnly && startScan), {
    message: "analyticsOnly can't be combined with startScan",
    path: ["startScan"],
  })
  .refine(({ analyticsOnly, websiteUrl }) => websiteUrl === undefined || analyticsOnly === true, {
    message: "websiteUrl needs analyticsOnly",
    path: ["websiteUrl"],
  })
  .refine(({ websiteUrl, brandSettingsId }) => websiteUrl === undefined || brandSettingsId === undefined, {
    message: "Pass websiteUrl or brandSettingsId, not both",
    path: ["websiteUrl"],
  });

export const updateProjectSchema = z
  .strictObject({
    projectId: projectIdSchema,
    projectType,
    name: geoShortTextSchema.optional().describe("New display name for the project. Omit to keep the current name."),
    brandSettingsId: geoResourceIdSchema
      .optional()
      .describe(
        "Brand identity to link to the project, replacing the current link. Get IDs from list_brand_identities. Omit to keep the current link.",
      ),
  })
  .refine(
    ({ name, brandSettingsId, projectType }) =>
      projectType !== undefined || name !== undefined || brandSettingsId !== undefined,
    {
      message: "Provide at least one field to update",
    },
  );

export const deleteProjectSchema = z.strictObject({
  projectId: projectIdSchema,
});
