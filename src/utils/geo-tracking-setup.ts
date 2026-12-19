import { GEO_TRACKING_TOKEN_ENV, NOTRA_DASHBOARD_URL } from "../constants/geo.js";
import type { GeoIngestFramework, GeoIngestSetupResponse } from "../types/geo-traffic.js";

export const DEFAULT_ENV_FILE = ".env";

/** Keeps only one framework's server snippet, agent prompt and guide, so the agent reads less. */
export function setupForFramework(
  setup: GeoIngestSetupResponse,
  framework: GeoIngestFramework | undefined,
): GeoIngestSetupResponse {
  if (!framework) return setup;
  const only = <T>(values: Record<GeoIngestFramework, T>) => ({ [framework]: values[framework] }) as typeof values;
  return {
    ...setup,
    snippet: setup.snippets[framework],
    snippets: only(setup.snippets),
    agentPrompts: { ...setup.agentPrompts, server: only(setup.agentPrompts.server) },
    docs: { ...setup.docs, frameworks: only(setup.docs.frameworks) },
  };
}

/** The dashboard's Tracking settings for one project, where its tracking token is shown. */
export function trackingSettingsUrl(organizationSlug: string, projectId: string): string {
  const url = new URL(`/${encodeURIComponent(organizationSlug)}`, NOTRA_DASHBOARD_URL);
  url.searchParams.set("settings", "geo-tracking");
  url.searchParams.set("project", projectId);
  return url.href;
}

/** The notra-cli command that writes the project's token to an env file without printing it. */
export function saveTokenCommand(projectId: string, organizationSlug: string, envFile = DEFAULT_ENV_FILE): string {
  return `npx -y notra@latest geo traffic token --org ${shellArgument(organizationSlug)} --project ${shellArgument(projectId)} --save-env ${shellArgument(envFile)}`;
}

export function trackingTokenMessage(projectId: string, organizationSlug: string, envFile = DEFAULT_ENV_FILE): string {
  return [
    `Open Notra's Tracking settings, copy the tracking token and add it to ${envFile} as ${GEO_TRACKING_TOKEN_ENV}, then at your hosting provider.`,
    `Or run this from the repository root, which writes it to ${envFile} without printing it: ${saveTokenCommand(projectId, organizationSlug, envFile)}`,
    "Don't paste the token into this chat.",
  ].join(" ");
}

/** Quotes a value for POSIX shells unless it only holds characters that need none. */
function shellArgument(value: string): string {
  return /^[A-Za-z0-9_./@:=+-]+$/.test(value) ? value : `'${value.replaceAll("'", `'\\''`)}'`;
}
