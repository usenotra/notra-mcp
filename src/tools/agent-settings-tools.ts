import type { NotraClient } from "../notra-client.js";
import {
  configureAlertSchema,
  createGeoProductSchema,
  deleteAlertSchema,
  deleteGeoProductSchema,
  disconnectSearchEngineSchema,
  emptyInputSchema,
  geoProjectInputSchema,
  resetGeoPromptTranslationSchema,
  selectGeoPromptTranslationSchema,
  selectSearchEngineSiteSchema,
  setGeoCompetitorIgnoredSchema,
  setSearchConsoleDataSchema,
  translateGeoPromptsSchema,
  updateAlertSchema,
  updateGeoProductSchema,
  updateGeoPromptTranslationSchema,
  updateSiteSettingsSchema,
} from "../schemas/agent-settings.js";
import type { ToolRegistry } from "../types/server.js";
import { shareJsonSchema } from "../utils/json-schema-cache.js";
import { handleError } from "../utils/mcp.js";
import { apiOutputSchema } from "../utils/output-schema.js";

const READ = { readOnlyHint: true, openWorldHint: false, destructiveHint: false, idempotentHint: true } as const;
const WRITE = { readOnlyHint: false, openWorldHint: false, destructiveHint: false, idempotentHint: true } as const;
const REMOVE = { readOnlyHint: false, openWorldHint: false, destructiveHint: true, idempotentHint: true } as const;
const SEARCH_ENGINE = { ...WRITE, openWorldHint: true, idempotentHint: false } as const;
const CONNECT =
  "Connecting the Google or Microsoft account stays in the dashboard; when nothing is connected the error links the page to connect it on, so give the user that link.";
const MEMBER_WRITE =
  "Needs a workspace member who sees every project, through OAuth or an account API key; organization keys get a 403.";

/** Site settings; domains, passwords and keys stay in the dashboard. */
export function registerSiteSettingsTools(server: ToolRegistry, client: NotraClient) {
  server.tool(
    {
      name: "update_site_settings",
      description: `To move a Site within this workspace, send site_id and project_id alone, show the move counts, then repeat with confirm true after the user agrees. Historical web and agent events move unless backfill is false. GEO scans stay in place. Change only the given settings of a Notra Site: name, repository, production branch, root directory, previews, preview comments and visibility, branding, analytics, headless mode (headlessEnabled, hostedSiteEnabled, frontendOrigin). Read current values with get_site first and confirm the change with the user: a new repository or branch rebuilds the Site, and turning off hosted pages sends visitors to frontendOrigin, so hostedSiteEnabled false or a frontendOrigin needs confirm true after the user agreed. Preview passwords, domains and content keys stay in the dashboard. Only workspace owners and admins can change settings, through OAuth or an account API key. rebuilding is true when a build started. Requires sites.write.`,
      annotations: { title: "Update Site Settings", ...REMOVE, openWorldHint: true },
      inputSchema: shareJsonSchema(updateSiteSettingsSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("updateSiteSettings")),
    },
    ({ siteId, ...settings }) => handleError(() => client.updateSiteSettings(siteId, settings)),
  );
}

/** Members (read-only) and alerts. */
export function registerWorkspaceSettingsTools(server: ToolRegistry, client: NotraClient) {
  server.tool(
    {
      name: "list_members",
      description:
        "List the workspace's members with their name, email (null for organization API keys), role, projectAccess (all, or restricted to projectGrants) and when they joined. Read-only: inviting, changing roles and removing members stay in the dashboard. Requires members.read.",
      annotations: { title: "List Members", ...READ },
      inputSchema: shareJsonSchema(emptyInputSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("listMembers")),
    },
    () => handleError(() => client.listMembers()),
  );

  server.tool(
    {
      name: "list_invitations",
      description:
        "List the workspace's pending invitations with the email (null for organization API keys), role, state and expiry. Read-only: sending, resending and revoking invitations stay in the dashboard. Requires members.read.",
      annotations: { title: "List Invitations", ...READ, openWorldHint: true },
      inputSchema: shareJsonSchema(emptyInputSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("listInvitations")),
    },
    () => handleError(() => client.listInvitations()),
  );

  server.tool(
    {
      name: "list_alerts",
      description:
        "List the workspace's GEO and feedback alerts, newest first: what each watches (signal, project, threshold), where it sends (Slack, email, webhook), its email recipients and whether it is on. Requires alerts.read.",
      annotations: { title: "List Alerts", ...READ },
      inputSchema: shareJsonSchema(emptyInputSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("listAlerts")),
    },
    () => handleError(() => client.listAlerts()),
  );

  server.tool(
    {
      name: "list_alert_destinations",
      description:
        "Check where alerts can go before creating one: whether Slack has a notification channel, how many owners an email reaches by default, how many webhooks subscribe to geo.alert.triggered, and the members (userId) who can receive alert emails. Requires alerts.read.",
      annotations: { title: "List Alert Destinations", ...READ },
      inputSchema: shareJsonSchema(emptyInputSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("listAlertDestinations")),
    },
    () => handleError(() => client.listAlertDestinations()),
  );

  server.tool(
    {
      name: "create_alert",
      description: `Create a GEO or feedback alert, such as a Slack message when visibility drops by 10 points. One alert per signal, project and threshold; a duplicate returns 409. Confirm the signal and destinations with the user first. Test messages stay in the dashboard. ${MEMBER_WRITE} Requires alerts.write.`,
      annotations: { title: "Create Alert", ...WRITE, idempotentHint: false },
      inputSchema: shareJsonSchema(configureAlertSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("createAlert")),
    },
    (body) => handleError(() => client.createAlert(body)),
  );

  server.tool(
    {
      name: "update_alert",
      description: `Replace an alert's name, source, actions and enabled state, like saving the dashboard form. Read it from list_alerts first and send name, source and actions; omitted emailRecipients and enabled keep their saved values. Set enabled false to pause it. Show the user the new values and pass confirm true only after they agreed. ${MEMBER_WRITE} Requires alerts.write.`,
      annotations: { title: "Update Alert", ...WRITE, destructiveHint: true },
      inputSchema: shareJsonSchema(updateAlertSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("updateAlert")),
    },
    ({ alertId, confirm: _confirm, ...body }) => handleError(() => client.updateAlert(alertId, body)),
  );

  server.tool(
    {
      name: "delete_alert",
      description: `Delete an alert permanently after confirming with the user; to stop it for now, set enabled false with update_alert instead. ${MEMBER_WRITE} Requires alerts.write.`,
      annotations: { title: "Delete Alert", ...REMOVE, idempotentHint: false },
      inputSchema: shareJsonSchema(deleteAlertSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("deleteAlert")),
    },
    ({ alertId }) => handleError(() => client.deleteAlert(alertId)),
  );
}

/** Languages, products, ignored competitors and prompt translations. */
export function registerGeoBrandTools(server: ToolRegistry, client: NotraClient) {
  server.tool(
    {
      name: "list_geo_languages",
      description:
        "List the languages a GEO project can scan, by the names update_geo_settings takes in languages and promptLanguage, and how many a project can track. Read the project's own languages with get_geo_settings. Requires geo-settings.read.",
      annotations: { title: "List GEO Languages", ...READ },
      inputSchema: shareJsonSchema(geoProjectInputSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("listGeoLanguages")),
    },
    ({ projectId }) => handleError(() => client.listGeoLanguages(projectId)),
  );

  server.tool(
    {
      name: "list_geo_products",
      description:
        "List what the brand sells, main product first, with each product's niche and how many prompts are filed under it. Requires geo-settings.read.",
      annotations: { title: "List GEO Products", ...READ },
      inputSchema: shareJsonSchema(geoProjectInputSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("listGeoProducts")),
    },
    ({ projectId }) => handleError(() => client.listGeoProducts(projectId)),
  );

  server.tool(
    {
      name: "create_geo_product",
      description:
        "Add a product the brand sells; Notra files matching prompts under it. Names must differ ignoring case and a project has a product limit. Requires geo-settings.write.",
      annotations: { title: "Create GEO Product", ...WRITE, idempotentHint: false, openWorldHint: true },
      inputSchema: shareJsonSchema(createGeoProductSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("createGeoProduct")),
    },
    ({ projectId, ...body }) => handleError(() => client.createGeoProduct(projectId, body)),
  );

  server.tool(
    {
      name: "update_geo_product",
      description:
        "Rename a product or change its niche. Its prompts stay with it, and the old name does not come back from the weekly site check. Requires geo-settings.write.",
      annotations: { title: "Update GEO Product", ...WRITE },
      inputSchema: shareJsonSchema(updateGeoProductSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("updateGeoProduct")),
    },
    ({ projectId, productId, ...body }) => handleError(() => client.updateGeoProduct(projectId, productId, body)),
  );

  server.tool(
    {
      name: "delete_geo_product",
      description:
        "Remove a product after confirming with the user. Its prompts stay tracked and are filed again or left unfiled. Requires geo-settings.write.",
      annotations: { title: "Delete GEO Product", ...REMOVE, idempotentHint: false },
      inputSchema: shareJsonSchema(deleteGeoProductSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("deleteGeoProduct")),
    },
    ({ projectId, productId }) => handleError(() => client.deleteGeoProduct(projectId, productId)),
  );

  server.tool(
    {
      name: "set_geo_competitor_ignored",
      description:
        "Hide a brand from competitor suggestions (ignored true) or show it again (false). Tracked competitors are not affected; stop tracking one with delete_geo_competitor. Requires competitors.write.",
      annotations: { title: "Ignore GEO Competitor", ...WRITE },
      inputSchema: shareJsonSchema(setGeoCompetitorIgnoredSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("setGeoCompetitorIgnored")),
    },
    ({ projectId, ...body }) => handleError(() => client.setGeoCompetitorIgnored(projectId, body)),
  );

  server.tool(
    {
      name: "list_geo_prompt_translations",
      description:
        "List each added scan language with the project's prompts, their translations, whether you edited them, which still need translating and which ones the language scans (up to its limit). Requires prompts.read.",
      annotations: { title: "List GEO Prompt Translations", ...READ },
      inputSchema: shareJsonSchema(geoProjectInputSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("listGeoPromptTranslations")),
    },
    ({ projectId }) => handleError(() => client.listGeoPromptTranslations(projectId)),
  );

  server.tool(
    {
      name: "select_geo_prompt_translation",
      description:
        "Add a prompt to, or remove it from, the prompts a language scans. Each language scans a limited number; list_geo_prompt_translations shows the limit. Requires prompts.write.",
      annotations: { title: "Select GEO Prompt Translation", ...WRITE },
      inputSchema: shareJsonSchema(selectGeoPromptTranslationSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("selectGeoPromptTranslation")),
    },
    ({ projectId, language, promptId, selected }) =>
      handleError(() => client.selectGeoPromptTranslation(projectId, language, promptId, selected)),
  );

  server.tool(
    {
      name: "update_geo_prompt_translation",
      description:
        "Replace Notra's translation of a prompt with your own text for one language. Scans use it until reset_geo_prompt_translation. Requires prompts.write.",
      annotations: { title: "Update GEO Prompt Translation", ...WRITE },
      inputSchema: shareJsonSchema(updateGeoPromptTranslationSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("updateGeoPromptTranslation")),
    },
    ({ projectId, language, promptId, text }) =>
      handleError(() => client.updateGeoPromptTranslation(projectId, language, promptId, text)),
  );

  server.tool(
    {
      name: "reset_geo_prompt_translation",
      description:
        "Drop your edited translation and go back to Notra's own, which the next scan or translate_geo_prompts fills in. Requires prompts.write.",
      annotations: { title: "Reset GEO Prompt Translation", ...REMOVE },
      inputSchema: shareJsonSchema(resetGeoPromptTranslationSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("resetGeoPromptTranslation")),
    },
    ({ projectId, language, promptId }) =>
      handleError(() => client.resetGeoPromptTranslation(projectId, language, promptId)),
  );

  server.tool(
    {
      name: "translate_geo_prompts",
      description:
        "Translate the prompts that have no translation yet into every added language now. This uses AI credits, so ask the user first and pass confirm true only after they agree; otherwise the next scan translates them as part of the scan. Rate limited per workspace. Requires prompts.write.",
      annotations: { title: "Translate GEO Prompts", ...WRITE, idempotentHint: false, openWorldHint: true },
      inputSchema: shareJsonSchema(translateGeoPromptsSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("translateGeoPrompts")),
    },
    ({ projectId }) => handleError(() => client.translateGeoPrompts(projectId)),
  );
}

/** Changes to an existing Search Console or Bing Webmaster Tools connection. */
export function registerSearchEngineActionTools(server: ToolRegistry, client: NotraClient) {
  server.tool(
    {
      name: "select_geo_search_console_property",
      description: `Pick the Search Console property this project reads, using a siteUrl from list_geo_search_console_sites, and run the first sync (up to a minute). ${CONNECT} Requires search-engines.write.`,
      annotations: { title: "Select Search Console Property", ...SEARCH_ENGINE },
      inputSchema: shareJsonSchema(selectSearchEngineSiteSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("selectGeoSearchConsoleProperty")),
    },
    ({ projectId, siteUrl }) => handleError(() => client.selectGeoSearchConsoleProperty(projectId, siteUrl)),
  );

  server.tool(
    {
      name: "set_geo_search_console_data",
      description: `Turn this project's Google Search data on or off. Off stops syncing and drops its pending Search Console prompt suggestions and keywords; the property and connection stay. On syncs right away. Confirm before turning it off. ${CONNECT} Requires search-engines.write.`,
      annotations: { title: "Set Search Console Data", ...SEARCH_ENGINE, destructiveHint: true },
      inputSchema: shareJsonSchema(setSearchConsoleDataSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("setGeoSearchConsoleData")),
    },
    ({ projectId, enabled }) => handleError(() => client.setGeoSearchConsoleData(projectId, enabled)),
  );

  server.tool(
    {
      name: "sync_geo_search_console",
      description: `Sync this project's Search Console queries now instead of waiting for the daily sync. status skipped means there was nothing to sync, with the reason. ${CONNECT} Requires search-engines.write.`,
      annotations: { title: "Sync Search Console", ...SEARCH_ENGINE },
      inputSchema: shareJsonSchema(geoProjectInputSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("syncGeoSearchConsole")),
    },
    ({ projectId }) => handleError(() => client.syncGeoSearchConsole(projectId)),
  );

  server.tool(
    {
      name: "disconnect_geo_search_console",
      description:
        "Disconnect Google Search Console for the whole workspace: removes the stored tokens, every project's property and the pending suggestions from Google. Reconnecting needs a person in the dashboard, so pass confirm true only after the user explicitly agreed. Needs a member's credential (OAuth or an account API key); organization keys get a 403. Requires search-engines.write.",
      annotations: { title: "Disconnect Search Console", ...REMOVE, openWorldHint: true },
      inputSchema: shareJsonSchema(disconnectSearchEngineSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("disconnectGeoSearchConsole")),
    },
    ({ projectId }) => handleError(() => client.disconnectGeoSearchConsole(projectId)),
  );

  server.tool(
    {
      name: "list_geo_bing_webmaster_sites",
      description: `List the sites the connected Bing Webmaster Tools account can read, to pick one with select_geo_bing_webmaster_site. ${CONNECT} Requires search-engines.read.`,
      annotations: { title: "List Bing Webmaster Sites", ...READ, openWorldHint: true },
      inputSchema: shareJsonSchema(geoProjectInputSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("listGeoBingWebmasterSites")),
    },
    ({ projectId }) => handleError(() => client.listGeoBingWebmasterSites(projectId)),
  );

  server.tool(
    {
      name: "select_geo_bing_webmaster_site",
      description: `Pick the Bing Webmaster Tools site this project reads, using a siteUrl from list_geo_bing_webmaster_sites, and run the first sync. ${CONNECT} Requires search-engines.write.`,
      annotations: { title: "Select Bing Webmaster Site", ...SEARCH_ENGINE },
      inputSchema: shareJsonSchema(selectSearchEngineSiteSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("selectGeoBingWebmasterSite")),
    },
    ({ projectId, siteUrl }) => handleError(() => client.selectGeoBingWebmasterSite(projectId, siteUrl)),
  );

  server.tool(
    {
      name: "sync_geo_bing_webmaster",
      description: `Sync this project's Bing Webmaster Tools queries now instead of waiting for the weekly sync. ${CONNECT} Requires search-engines.write.`,
      annotations: { title: "Sync Bing Webmaster Tools", ...SEARCH_ENGINE },
      inputSchema: shareJsonSchema(geoProjectInputSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("syncGeoBingWebmaster")),
    },
    ({ projectId }) => handleError(() => client.syncGeoBingWebmaster(projectId)),
  );

  server.tool(
    {
      name: "disconnect_geo_bing_webmaster",
      description:
        "Disconnect Bing Webmaster Tools for the whole workspace: removes the stored tokens, the selected sites and the pending suggestions from Bing. Reconnecting needs a person in the dashboard, so pass confirm true only after the user explicitly agreed. Needs a member's credential (OAuth or an account API key); organization keys get a 403. Requires search-engines.write.",
      annotations: { title: "Disconnect Bing Webmaster Tools", ...REMOVE, openWorldHint: true },
      inputSchema: shareJsonSchema(disconnectSearchEngineSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("disconnectGeoBingWebmaster")),
    },
    ({ projectId }) => handleError(() => client.disconnectGeoBingWebmaster(projectId)),
  );
}
