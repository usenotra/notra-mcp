import * as z from "zod";
import { pageInput } from "./pagination.js";

export const listIntegrationsSchema = z.strictObject({});

export const createGithubIntegrationSchema = z.strictObject({
  owner: z.string().min(1).describe("GitHub repository owner (user or organization)"),
  repo: z.string().min(1).describe("GitHub repository name"),
  branch: z.string().min(1).optional().nullable().describe("Default branch (auto-detected if not set)"),
});

export const deleteIntegrationSchema = z.strictObject({
  integrationId: z
    .string()
    .min(1)
    .describe("ID of the GitHub or Linear integration to remove, from the github or linear array of list_integrations"),
});

export const listGithubActivitySchema = z.strictObject({
  ...pageInput,
  integrationId: z
    .string()
    .min(1)
    .describe("GitHub integration ID of the repository to read, from the github array of list_integrations"),
  type: z
    .enum(["pull_requests", "commits", "releases"])
    .optional()
    .describe(
      "Which activity to list: pull requests merged into the default branch, commits on that branch, or published releases. Omit for pull requests.",
    ),
  since: z.iso
    .datetime({ offset: true })
    .optional()
    .describe("Start of the time window, such as 2025-01-01T00:00:00Z. Omit to start 7 days ago."),
  until: z.iso
    .datetime({ offset: true })
    .optional()
    .describe("End of the time window, such as 2025-01-31T23:59:59Z. Omit to end now."),
  page: z
    .number()
    .int()
    .min(1)
    .optional()
    .describe("Page to fetch: pass pagination.nextPage from the previous response. Omit for the first page."),
  detail: z
    .enum(["summary", "full"])
    .optional()
    .describe(
      "summary (the default) cuts each body to a short excerpt so a page stays small while you choose topics. Pass full only when you need whole pull request descriptions or release notes.",
    ),
  search: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .optional()
    .describe(
      "Only items whose title, body or labels contain this text, ignoring case, such as mcp. Each GitHub page is filtered, so keep following pagination.nextPage: a page can come back empty while later pages still match.",
    ),
});
