import * as z from "zod";
import { geoResourceIdSchema, projectIdSchema } from "./geo-fields.js";

const ALERT_SIGNALS = [
  "visibility_drop",
  "mention_lost",
  "competitor_gain",
  "citation_lost",
  "scan_failed",
  "scan_summary",
  "feedback_received",
] as const;

export const emptyInputSchema = z.strictObject({});

export const updateSiteSettingsSchema = z
  .strictObject({
    projectId: projectIdSchema
      .optional()
      .describe("Destination in this workspace. Send alone first to preview the move."),
    dryRun: z.boolean().optional().describe("Preview matching web and agent event counts without moving the Site."),
    backfill: z.boolean().optional().describe("Move historical traffic with the Site. Defaults to true."),
    siteId: z.string().min(1).describe("ID of the Notra Site, from list_sites"),
    name: z.string().trim().min(1).max(80).optional().describe("Display name of the Site"),
    repositoryId: z
      .string()
      .min(1)
      .optional()
      .describe("ID of a connected GitHub repository from list_integrations. Switching it rebuilds the Site."),
    productionBranch: z
      .string()
      .min(1)
      .max(250)
      .optional()
      .describe("Branch production builds from. A wrong branch makes the next build fail."),
    rootDirectory: z
      .string()
      .trim()
      .max(200)
      .optional()
      .describe("Directory that holds blog.json; empty string for the repository root"),
    previewsEnabled: z.boolean().optional().describe("Build previews for branches and pull requests"),
    smartDeployments: z.boolean().optional().describe("Skip builds whose site inputs did not change"),
    previewCommentsEnabled: z.boolean().optional().describe("Let signed-in workspace members comment on previews"),
    previewVisibility: z
      .enum(["public", "protected"])
      .optional()
      .describe("protected needs a workspace sign-in or the preview password, which is set in the dashboard"),
    showBranding: z.boolean().optional().describe("Show the Powered by Notra badge; false needs a paid plan"),
    analyticsEnabled: z.boolean().optional().describe("Serve Notra's cookieless analytics on the live site"),
    headlessEnabled: z
      .boolean()
      .optional()
      .describe("Publish the content API with each build for your own frontend; needs a paid plan"),
    hostedSiteEnabled: z
      .boolean()
      .optional()
      .describe(
        "Keep serving Notra's hosted pages. Only a headless Site with a public frontendOrigin can turn them off.",
      ),
    frontendOrigin: z
      .string()
      .min(1)
      .max(200)
      .nullable()
      .optional()
      .describe("Origin of a headless Site's own frontend, like https://www.example.com; null removes it"),
    confirm: z
      .literal(true)
      .optional()
      .describe(
        "Required to apply a project move after reviewing the event counts, or to turn off hosted pages or change frontendOrigin. Pass true only after the user confirmed.",
      ),
  })
  .refine(
    ({ siteId: _siteId, confirm: _confirm, ...settings }) => Object.keys(settings).length > 0,
    "Name at least one setting to change",
  )
  .refine(
    ({ siteId: _site, projectId, backfill, dryRun, confirm, ...other }) =>
      projectId
        ? Object.keys(other).length === 0 && (dryRun !== false || confirm === true)
        : backfill === undefined && dryRun === undefined,
    "Submit a project move separately. Preview first, then confirm to apply.",
  )
  .refine(
    ({ hostedSiteEnabled, frontendOrigin, confirm }) =>
      confirm === true || (hostedSiteEnabled !== false && frontendOrigin === undefined),
    {
      message: "Turning hosted pages off or changing frontendOrigin needs confirm true after the user agreed",
      path: ["confirm"],
    },
  );

const alertIdSchema = z.string().min(1).describe("ID of the alert, from list_alerts");

export const configureAlertSchema = z.strictObject({
  name: z.string().trim().min(1).max(120).describe("Name shown in the dashboard"),
  source: z
    .strictObject({
      signal: z
        .enum(ALERT_SIGNALS)
        .describe(
          "What the alert watches: visibility_drop, mention_lost, competitor_gain, citation_lost, scan_failed, scan_summary or feedback_received",
        ),
      projectId: geoResourceIdSchema
        .nullable()
        .optional()
        .describe("GEO project to watch, from list_projects. Omit or null for every project."),
      threshold: z
        .number()
        .int()
        .min(1)
        .max(100)
        .optional()
        .describe(
          "Minimum change that fires it, only for visibility_drop, mention_lost, competitor_gain, citation_lost",
        ),
      feedbackScope: z
        .enum(["important", "all"])
        .optional()
        .describe("feedback_received only: important sends bugs and negative feedback; all adds an hourly digest"),
    })
    .describe("What the alert watches"),
  actions: z
    .strictObject({ slack: z.boolean(), email: z.boolean(), webhook: z.boolean() })
    .refine(({ slack, email, webhook }) => slack || email || webhook, "Turn on at least one of slack, email or webhook")
    .describe("Where it goes; turn on at least one. Check list_alert_destinations first."),
  emailRecipients: z
    .array(z.string().min(1))
    .max(50)
    .optional()
    .describe("userId values from list_alert_destinations; empty emails the owners. Omit on update to keep the list."),
  enabled: z
    .boolean()
    .optional()
    .describe("false saves the alert paused. Omitted, a new alert is on and a replaced one keeps its state."),
});

export const updateAlertSchema = configureAlertSchema.extend({
  alertId: alertIdSchema,
  confirm: z
    .literal(true)
    .describe("Must be true, and only after the user confirmed replacing the alert with exactly these values"),
});
export const deleteAlertSchema = z.strictObject({ alertId: alertIdSchema });

const productIdSchema = geoResourceIdSchema.describe("ID of the product, from list_geo_products");

export const geoProjectInputSchema = z.strictObject({ projectId: projectIdSchema });

export const createGeoProductSchema = z.strictObject({
  projectId: projectIdSchema,
  name: z.string().trim().min(1).max(80).describe("Product name, different from the others ignoring case"),
  niche: z.string().trim().max(160).optional().describe("What the product does, in a few words"),
});

export const updateGeoProductSchema = z
  .strictObject({
    projectId: projectIdSchema,
    productId: productIdSchema,
    name: z.string().trim().min(1).max(80).optional().describe("New name; its prompts stay with it"),
    niche: z.string().trim().max(160).nullable().optional().describe("New description; null clears it"),
  })
  .refine(({ name, niche }) => name !== undefined || niche !== undefined, "Change name or niche");

export const deleteGeoProductSchema = z.strictObject({ projectId: projectIdSchema, productId: productIdSchema });

export const setGeoCompetitorIgnoredSchema = z.strictObject({
  projectId: projectIdSchema,
  name: z.string().trim().min(1).max(128).describe("Brand name from the competitor suggestions, matched ignoring case"),
  ignored: z.boolean().describe("true hides it from competitor suggestions; false shows it again"),
});

const translationTarget = {
  projectId: projectIdSchema,
  language: z
    .string()
    .min(1)
    .refine((language) => language !== "." && language !== "..", "Provide a tracked language name")
    .describe("A tracked language other than the prompt language, as list_geo_prompt_translations names it"),
  promptId: geoResourceIdSchema.describe("ID of the prompt, from list_geo_prompt_translations"),
};

export const selectGeoPromptTranslationSchema = z.strictObject({
  ...translationTarget,
  selected: z.boolean().describe("true adds the prompt to the ones this language scans; false removes it"),
});

export const updateGeoPromptTranslationSchema = z.strictObject({
  ...translationTarget,
  text: z.string().trim().min(1).max(300).describe("Your translation, used instead of Notra's"),
});

export const resetGeoPromptTranslationSchema = z.strictObject(translationTarget);

export const selectSearchEngineSiteSchema = z.strictObject({
  projectId: projectIdSchema,
  siteUrl: z
    .string()
    .trim()
    .min(1)
    .max(2048)
    .describe("The property or site exactly as the list tool returns it, such as sc-domain:example.com"),
});

export const setSearchConsoleDataSchema = z.strictObject({
  projectId: projectIdSchema,
  enabled: z.boolean().describe("false stops syncing this project's Google data; true syncs again"),
});

const confirmSchema = (action: string) =>
  z.literal(true).describe(`Must be true, and only after the user confirmed they want to ${action}`);

export const translateGeoPromptsSchema = z.strictObject({
  projectId: projectIdSchema,
  confirm: confirmSchema("spend AI credits translating the prompts now"),
});

export const disconnectSearchEngineSchema = z.strictObject({
  projectId: projectIdSchema,
  confirm: confirmSchema("disconnect it for the whole workspace"),
});
