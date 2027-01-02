import "zod/compile";
import type { HonoRequest } from "hono";
import { MCPServer, registerSkills, registerViews, type StandardSchemaWithJSON } from "mcp-use";
import type { OAuthAuthInfo } from "mcp-use/oauth";
import { MCP_BASE_PATH } from "./constants/http.js";
import * as z from "zod";
import { LEGACY_TOOL_ALIASES } from "./constants/legacy-tool-aliases.js";
import {
  ADMIN_TOOLS,
  AEO_TOOLS,
  CODING_TOOLS,
  CORE_TOOLS,
  SETUP_ONLY_TOOLS,
  SETUP_SHARED_TOOLS,
} from "./constants/toolset.js";
import { formatToolResult } from "./utils/tool-result.js";
import { mcpTasks } from "./utils/mcp-tasks.js";
import { shareJsonSchema } from "./utils/json-schema-cache.js";
import { compactOutputSchema, withWriteReceipt } from "./utils/output-schema.js";
import {
  serverInstructions,
  SERVER_DESCRIPTION,
  SERVER_FAVICON_URL,
  SERVER_ICONS,
  SERVER_TITLE,
  SERVER_WEBSITE_URL,
} from "./constants/server.js";
import { NOTRA_API_BASE, NotraClient } from "./notra-client.js";
import {
  registerGeoBrandTools,
  registerSearchEngineActionTools,
  registerSiteSettingsTools,
  registerWorkspaceSettingsTools,
} from "./tools/agent-settings-tools.js";
import { registerAutopilotOutreachTools } from "./tools/autopilot-outreach-tools.js";
import { registerAutopilotTools } from "./tools/autopilot-tools.js";
import { registerBrandIdentityTools } from "./tools/brand-identity-tools.js";
import { registerEventTools } from "./tools/event-tools.js";
import { registerEventTriggerTools } from "./tools/event-trigger-tools.js";
import { registerFeedbackInboxTools, registerFeedbackTools } from "./tools/feedback-tools.js";
import { registerGeoAgentReadinessTools } from "./tools/geo-agent-readiness-tools.js";
import { registerGeoBriefTools } from "./tools/geo-brief-tools.js";
import { registerGeoCompetitorTools } from "./tools/geo-competitor-tools.js";
import { registerGeoKeywordTools } from "./tools/geo-keyword-tools.js";
import { registerGeoNameCollisionTools } from "./tools/geo-name-collision-tools.js";
import { registerGeoDiagnosticTools } from "./tools/geo-diagnostic-tools.js";
import { registerGeoPersonaTools } from "./tools/geo-persona-tools.js";
import { registerGeoPromptTools } from "./tools/geo-prompt-tools.js";
import { registerGeoScanTools } from "./tools/geo-scan-tools.js";
import { registerGeoSequenceTools } from "./tools/geo-sequence-tools.js";
import { registerGeoSettingsTools } from "./tools/geo-settings-tools.js";
import { registerGeoShoppingTools } from "./tools/geo-shopping-tools.js";
import { registerGeoTrafficTools } from "./tools/geo-traffic-tools.js";
import { registerGeoVisibilityTools } from "./tools/geo-visibility-tools.js";
import { registerGeoExportTools } from "./tools/geo-export-tools.js";
import { registerGeoSearchEngineTools } from "./tools/geo-search-engine-tools.js";
import { registerGeoWebAnalyticsTools } from "./tools/geo-web-analytics-tools.js";
import { registerIntegrationTools } from "./tools/integration-tools.js";
import { registerPostCommentTools } from "./tools/post-comment-tools.js";
import { registerPostTools } from "./tools/post-tools.js";
import { registerPostScheduleTools } from "./tools/post-schedule-tools.js";
import { registerProjectTools } from "./tools/project-tools.js";
import { registerPublishingTools } from "./tools/publishing-tools.js";
import { registerScheduleTools } from "./tools/schedule-tools.js";
import { registerSiteTools } from "./tools/site-tools.js";
import { registerSkillTools } from "./tools/skill-tools.js";
import { registerWebhookTools } from "./tools/webhook-tools.js";
import { registerGetCreditsTool, registerListWorkspacesTool, registerWhoAmITool } from "./tools/workspace-tools.js";
import { registerSettingsDirectory, registerNotificationTools } from "./tools/settings-tools.js";
import type { AuthContext } from "./types/auth.js";
import type { CreateServerOptions, NotraMcpServer, ToolRegistry } from "./types/server.js";
import type { Toolset } from "./types/toolset.js";
import { registerGeoResources } from "./utils/geo-resources.js";
import { registerPrompts } from "./utils/prompts.js";
import { parseToolsets } from "./utils/toolsets.js";
import { instrumentMcpUsage } from "./utils/mcp-usage.js";
import { getOAuthConfig } from "./utils/oauth-config.js";
import { createOAuthProvider } from "./utils/oauth-provider.js";
import { selectRequestOrganization } from "./utils/organization.js";
import {
  getOrganizationScope,
  getRequestAuth,
  getRequestToolsets,
  isDebugRequested,
  runInRequestScope,
} from "./utils/request-scope.js";
import { readSkillsSnapshot } from "./utils/skills-snapshot.js";
import { primeToolSchemas } from "./utils/tool-schema-snapshot.js";
import { landingPage } from "./utils/landing-page.js";
import { skillsHttpMiddleware } from "./utils/skills-http.js";
import { loadViewsManifest, withWidgetDomain } from "./utils/views.js";
import { inputVocabulary, snakeCaseTool } from "./utils/snake-case-input.js";
import { instrumentToolCalls } from "./utils/tool-log.js";

export const SERVER_VERSION = "1.7.0";

process.env.MCP_USE_ANONYMIZED_TELEMETRY ??= "false";

type Registrar = (server: ToolRegistry, client: NotraClient) => void;

const CONTENT_REGISTRARS: readonly Registrar[] = [
  registerPostTools,
  registerPostCommentTools,
  registerPostScheduleTools,
  registerSiteTools,
  registerPublishingTools,
  registerSiteSettingsTools,
  registerBrandIdentityTools,
  registerIntegrationTools,
  registerScheduleTools,
  registerEventTriggerTools,
  registerWebhookTools,
  registerEventTools,
  registerSkillTools,
  registerFeedbackInboxTools,
];

const GEO_REGISTRARS: readonly Registrar[] = [
  registerProjectTools,
  registerGeoSettingsTools,
  registerGeoPromptTools,
  registerGeoSequenceTools,
  registerGeoPersonaTools,
  registerGeoCompetitorTools,
  registerGeoNameCollisionTools,
  registerGeoKeywordTools,
  registerGeoDiagnosticTools,
  registerGeoScanTools,
  registerGeoVisibilityTools,
  registerGeoExportTools,
  registerGeoShoppingTools,
  registerGeoBriefTools,
  registerGeoAgentReadinessTools,
  registerGeoTrafficTools,
  registerGeoWebAnalyticsTools,
  registerGeoSearchEngineTools,
  registerGeoBrandTools,
  registerSearchEngineActionTools,
];

const SHARED_REGISTRARS: readonly Registrar[] = [
  registerSettingsDirectory,
  registerWhoAmITool,
  registerListWorkspacesTool,
  registerGetCreditsTool,
  (server, client) =>
    registerFeedbackTools(
      server,
      {
        url: `${NOTRA_API_BASE}/v1/feedback/notra`,
        productName: "Notra",
        description:
          "Send feedback to the Notra team. Only call this when the user explicitly asks to send feedback, and only include content the user wants shared. Do not call it proactively after errors or unsupported requests. Notra sees which workspace sent it, and which user when signed in with OAuth. deduplicated is true when the same feedback was already sent in the last 10 minutes. If a call fails or times out, retry it with the same input within those 10 minutes: the repeat is not filed twice.",
        defaults: { agentClient: "notra-mcp", toolVersion: SERVER_VERSION },
      },
      client,
    ),
];

function requestToolsets(request: HonoRequest | undefined): ReadonlySet<Toolset> {
  const query = request?.queries("toolsets");
  return parseToolsets(query === undefined ? process.env.NOTRA_MCP_TOOLSETS : query.join(","));
}

function requestAuth(authInfo: OAuthAuthInfo | undefined, headers: Headers | undefined): AuthContext {
  const auth = authInfo?.extra?.auth as AuthContext | undefined;
  if (!auth) {
    throw new Error("Authenticated MCP request is missing auth context");
  }
  // Account API keys pick their workspace per request, from the scoped URL or
  // else the header. OAuth tokens are bound to their consent workspace.
  if (auth.kind === "apiKey") {
    const organizationId = selectRequestOrganization(getOrganizationScope(), headers ?? new Headers());
    return organizationId ? { ...auth, organizationId } : auth;
  }
  return auth;
}

type ToolDefinition = Parameters<ToolRegistry["tool"]>[0];
type ToolCallback = (args: Record<string, unknown>, ctx: unknown) => ReturnType<Parameters<ToolRegistry["tool"]>[1]>;
const aliasInput = z.looseObject({});

/**
 * Old tool names stay callable but unlisted. The SDK looks a tool up and
 * validates its input before any middleware runs, so each alias is its own
 * hidden tool: it rewrites the old arguments and validates them against the
 * new tool's schema. Calls are recorded under the old name; visibility follows
 * the new tool's toolset.
 */
function registerLegacyAliases(
  server: NotraMcpServer,
  registered: ReadonlyMap<string, [ToolDefinition, ToolCallback]>,
  toolOwners: Map<string, Toolset | undefined>,
  writeTools: Set<string>,
) {
  for (const [alias, { tool: name, args: rewrite, check }] of Object.entries(LEGACY_TOOL_ALIASES)) {
    const target = registered.get(name);
    if (!target) continue;
    const [definition, callback] = target;
    toolOwners.set(alias, toolOwners.get(name));
    if (writeTools.has(name)) writeTools.add(alias);
    server.tool(
      {
        name: alias,
        description: `Deprecated: use ${name}.`,
        annotations: definition.annotations,
        inputSchema: shareJsonSchema(aliasInput),
        outputSchema: definition.outputSchema,
      },
      async (args, ctx) => {
        const invalid = (message: string) => ({
          isError: true as const,
          content: [{ type: "text" as const, text: `Invalid arguments for tool ${alias}: ${message}` }],
        });
        const problem = check?.(args);
        if (problem) return invalid(problem);
        const schema = definition.inputSchema as StandardSchemaWithJSON;
        const result = await schema["~standard"].validate(rewrite(args));
        if (result.issues) {
          return invalid(
            result.issues
              .map(
                ({ path, message }) =>
                  `${(path ?? []).map((segment) => (typeof segment === "object" ? segment.key : segment)).join(".")}: ${message}`,
              )
              .join("; "),
          );
        }
        return callback(result.value as Record<string, unknown>, ctx);
      },
    );
  }
}

export function createServer(options: CreateServerOptions = {}): NotraMcpServer {
  const outreachEnabled = process.env.NOTRA_MCP_ENABLE_OUTREACH === "true";
  const server = new MCPServer<AuthContext>({
    name: "notra",
    title: SERVER_TITLE,
    description: SERVER_DESCRIPTION,
    version: SERVER_VERSION,
    websiteUrl: SERVER_WEBSITE_URL,
    icons: SERVER_ICONS,
    favicon: SERVER_FAVICON_URL,
    get instructions() {
      return serverInstructions(
        getRequestToolsets() ?? requestToolsets(undefined),
        outreachEnabled,
        getOrganizationScope() !== undefined,
      );
    },
    basePath: MCP_BASE_PATH,
    extensions: [mcpTasks(requestAuth)],
    oauth: createOAuthProvider(getOAuthConfig(), options.authorizationServerMetadata),
    publicLandingPage: true,
    logging: { enabled: false },
  });
  if (!options.withoutSkills) server[registerSkills](readSkillsSnapshot());
  const toolOwners = new Map<string, Toolset | undefined>();
  if (options.logToolCalls) instrumentToolCalls(server, toolOwners);
  server.use(MCP_BASE_PATH, skillsHttpMiddleware);
  server.use(MCP_BASE_PATH, landingPage);

  server.use(MCP_BASE_PATH, async (c, next) => {
    let toolsets: ReadonlySet<Toolset>;
    try {
      toolsets = requestToolsets(c.req);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Invalid toolsets";
      return c.json({ jsonrpc: "2.0", error: { code: -32602, message }, id: null }, 400);
    }
    return runInRequestScope({ toolsets }, next);
  });

  const client = new NotraClient(getRequestAuth);
  const writeTools = new Set<string>();
  const registered = new Map<string, [ToolDefinition, ToolCallback]>();
  const toolsets: [readonly Registrar[], Toolset | undefined][] = [
    [CONTENT_REGISTRARS, "content"],
    [GEO_REGISTRARS, "geo"],
    [[registerNotificationTools, registerWorkspaceSettingsTools], "settings"],
    [[(registry, client) => registerAutopilotTools(registry, client, outreachEnabled)], "autopilot"],
    ...(outreachEnabled ? [[[registerAutopilotOutreachTools], "autopilot"] as [readonly Registrar[], Toolset]] : []),
    [SHARED_REGISTRARS, undefined],
  ];

  const allInputNames = new Set<string>();
  const allInputPaths = new Set<string>();
  const collector = {
    tool: (definition: Parameters<ToolRegistry["tool"]>[0]) => {
      primeToolSchemas(definition, outreachEnabled);
      const { names, paths } = inputVocabulary(definition);
      for (const name of names) allInputNames.add(name);
      for (const path of paths) allInputPaths.add(path);
    },
  } as unknown as ToolRegistry;
  for (const [registrars] of toolsets) for (const registrar of registrars) registrar(collector, client);

  for (const [registrars, toolset] of toolsets) {
    const registry: ToolRegistry = {
      tool: (definition, callback) => {
        const owner = ADMIN_TOOLS.has(definition.name) ? "admin" : toolset;
        toolOwners.set(definition.name, SETUP_ONLY_TOOLS.has(definition.name) ? "setup" : owner);
        if (definition.annotations?.readOnlyHint === false) writeTools.add(definition.name);
        const tool = snakeCaseTool(definition, allInputNames, allInputPaths);
        const final =
          tool.outputSchema && writeTools.has(tool.name)
            ? { ...tool, outputSchema: withWriteReceipt(tool.outputSchema) }
            : tool;
        registered.set(tool.name, [final, callback as ToolCallback]);
        const titled: typeof definition = { ...final, title: final.title ?? final.annotations?.title };
        return server.tool(titled, async (args, ctx) => {
          if (isDebugRequested()) await ctx.sendLog("debug", { tool: final.name });
          return callback(args, ctx);
        });
      },
    };
    for (const registrar of registrars) registrar(registry, client);
  }

  registerLegacyAliases(server, registered, toolOwners, writeTools);

  registerGeoResources(server);
  const promptOwners = registerPrompts(server);
  const isPromptVisible = (name: string, enabled: ReadonlySet<Toolset>) =>
    (name === "geo-health-check" && enabled.has("aeo")) ||
    (promptOwners.get(name)?.every((toolset) => enabled.has(toolset)) ?? true);

  const views = options.withoutViews ? undefined : loadViewsManifest();
  if (views) server[registerViews](views);

  // The connection URL is scoped to one workspace (`/mcp/{organization}`), so
  // workspace discovery is hidden like Sentry's org-scoped MCP URLs.
  const isVisible = (name: string, enabled: ReadonlySet<Toolset>) => {
    if (enabled.has("aeo")) {
      const read = registered.get(name)?.[0].annotations?.readOnlyHint === true;
      if (enabled.size === 1 && !read) return false;
      if (read && AEO_TOOLS.has(name)) return true;
    }
    if (!toolOwners.has(name)) return true;
    if (name === "list_workspaces" && getOrganizationScope() !== undefined) return false;
    if (enabled.has("autopilot") && (name === "list_projects" || name === "list_geo_prompts")) return true;
    if (enabled.has("content") && name === "list_projects") return true;
    if (enabled.has("setup") && SETUP_SHARED_TOOLS.has(name)) return true;
    const toolset = toolOwners.get(name);
    return (
      toolset === undefined ||
      enabled.has(toolset) ||
      (enabled.has("core") && CORE_TOOLS.has(name)) ||
      (enabled.has("coding") && CODING_TOOLS.has(name))
    );
  };

  if (options.trackUsage) {
    instrumentMcpUsage(server, { name: "notra", version: SERVER_VERSION }, (name) => toolOwners.has(name));
  }

  server.use("mcp:resources/list", async (_ctx, next) => (await next()).map(withWidgetDomain));

  server.use("mcp:resources/read", async (_ctx, next) => {
    const result = await next();
    if (!Array.isArray(result.contents)) return result;
    return { ...result, contents: result.contents.map(withWidgetDomain) };
  });

  server.use("mcp:prompts/list", async (ctx, next) => {
    const enabled = getRequestToolsets() ?? requestToolsets(ctx.req);
    return (await next()).filter((prompt) => isPromptVisible(prompt.name, enabled));
  });

  server.use("mcp:prompts/get", async (ctx, next) => {
    const enabled = getRequestToolsets() ?? requestToolsets(ctx.req);
    if (!isPromptVisible(ctx.params.name, enabled)) throw new Error(`Prompt ${ctx.params.name} not found`);
    return next();
  });

  server.use("mcp:tools/list", async (ctx, next) => {
    const enabled = getRequestToolsets() ?? requestToolsets(ctx.req);
    const tools = (await next()).filter((tool) => !(tool.name in LEGACY_TOOL_ALIASES) && isVisible(tool.name, enabled));
    if (ctx.req?.query("schemas") === "full") return tools;
    return tools.map((tool) =>
      tool.outputSchema ? { ...tool, outputSchema: compactOutputSchema(tool.outputSchema) } : tool,
    );
  });

  server.use("mcp:tools/call", async (ctx, next) => {
    const enabled = getRequestToolsets() ?? requestToolsets(ctx.req);
    if (!isVisible(ctx.params.name, enabled)) {
      const owner = toolOwners.get(ctx.params.name);
      const hint =
        owner === "admin" || owner === "setup"
          ? `. It is in the ${owner} toolset: reconnect with ?toolsets=…,${owner} or set NOTRA_MCP_TOOLSETS to include ${owner}.`
          : "";
      return { isError: true, content: [{ type: "text", text: `Tool ${ctx.params.name} not found${hint}` }] };
    }
    const text = ctx.req?.query("text");
    const knownClient = /\b(?:claude-code|claude-cli|codex(?:_cli_rs)?|chatgpt)\b/i.test(
      ctx.req?.header("user-agent") ?? "",
    );
    const shortText = text === "summary" || (!text && knownClient);
    const result = await runInRequestScope(
      {
        shortText,
        auth: requestAuth(ctx.auth, ctx.req?.raw.headers),
        signal: ctx.req?.raw.signal,
        isToolVisible: (name) => toolOwners.has(name) && isVisible(name, enabled),
      },
      next,
    );
    return formatToolResult(result, ctx.params.name, shortText, writeTools.has(ctx.params.name));
  });

  return server;
}
