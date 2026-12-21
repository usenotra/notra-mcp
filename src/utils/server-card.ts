import { MCP_BASE_PATH } from "../constants/http.js";
import {
  SERVER_CAPABILITY_SUMMARY,
  SERVER_CARD_DESCRIPTION,
  SERVER_CARD_SCHEMA_URL,
  SERVER_DIRECTORY_LISTINGS,
  SERVER_ICONS,
  SERVER_INSTRUCTIONS,
  SERVER_REGISTRY_NAME,
  SERVER_REPOSITORY_URL,
  SERVER_TITLE,
  SERVER_WEBSITE_URL,
} from "../constants/server.js";

const supportedProtocolVersions = ["2026-07-28", "2025-11-25", "2025-06-18"] as const;

export function getServerCard(origin: string, version: string) {
  return {
    $schema: SERVER_CARD_SCHEMA_URL,
    name: SERVER_REGISTRY_NAME,
    version,
    title: SERVER_TITLE,
    description: SERVER_CARD_DESCRIPTION,
    websiteUrl: SERVER_WEBSITE_URL,
    repository: { url: SERVER_REPOSITORY_URL, source: "github" },
    icons: SERVER_ICONS,
    remotes: [
      {
        type: "streamable-http",
        url: `${origin}${MCP_BASE_PATH}`,
        supportedProtocolVersions,
      },
      {
        type: "streamable-http",
        url: `${origin}${MCP_BASE_PATH}/{organization}`,
        supportedProtocolVersions,
        variables: { organization: { description: "Workspace ID or slug this connection acts on", isRequired: true } },
      },
    ],
    _meta: {
      "com.usenotra/listings": SERVER_DIRECTORY_LISTINGS,
      "com.usenotra/instructions": SERVER_INSTRUCTIONS,
      "com.usenotra/capabilitySummary": SERVER_CAPABILITY_SUMMARY,
    },
  };
}

export function getAiCatalog(origin: string) {
  return {
    entries: [
      {
        identifier: `urn:air:${new URL(origin).host}:mcp:notra`,
        type: "application/mcp-server-card+json",
        url: `${origin}${MCP_BASE_PATH}/server-card`,
      },
    ],
  };
}
