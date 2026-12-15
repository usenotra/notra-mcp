import {
  GEO_ANALYTICS_SETUP_GUIDE,
  GEO_ANALYTICS_SETUP_URI,
  GEO_GLOSSARY,
  GEO_GLOSSARY_URI,
  GEO_REPORTING_GUIDE,
  GEO_REPORTING_GUIDE_URI,
} from "../constants/geo-resources.js";
import type { NotraMcpServer } from "../types/server.js";

const MARKDOWN = "text/markdown";

/** Static reference documents agents read before reporting GEO numbers. */
export function registerGeoResources(server: NotraMcpServer) {
  for (const { name, uri, title, description, text } of [
    {
      name: "geo-glossary",
      uri: GEO_GLOSSARY_URI,
      title: "GEO glossary",
      description:
        "How Notra computes every GEO metric the tools return: checks, mention and visibility rate, position, share of voice, sentiment score, sequences, personas, content gaps, shelf sources, cited source scores, ChatGPT Shopping and AI traffic, plus each tool's default reporting window.",
      text: GEO_GLOSSARY,
    },
    {
      name: "geo-reporting-guide",
      uri: GEO_REPORTING_GUIDE_URI,
      title: "GEO reporting guide",
      description: "Which Notra GEO tools to call, in which order, for common reporting questions.",
      text: GEO_REPORTING_GUIDE,
    },
    {
      name: "geo-analytics-setup",
      uri: GEO_ANALYTICS_SETUP_URI,
      title: "Analytics setup guide",
      description:
        "How a coding agent installs Notra website analytics (notra.js), AI traffic tracking and MCP server analytics in a codebase end to end, without the tracking token passing through the chat.",
      text: GEO_ANALYTICS_SETUP_GUIDE,
    },
  ]) {
    server.resource(
      { name, uri, title, description, mimeType: MARKDOWN, annotations: { audience: ["assistant"], priority: 0.8 } },
      (url) => ({ contents: [{ uri: url.href, mimeType: MARKDOWN, text }] }),
    );
  }
}
