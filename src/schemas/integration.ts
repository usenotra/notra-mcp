import * as z from "zod";
import { listPageInput, pageInput } from "./pagination.js";

export const listIntegrationsSchema = z.strictObject({});
export const listRepositoriesSchema = z.strictObject(listPageInput);

export const selectRepositoriesSchema = z.strictObject({
  repositoryIds: z
    .array(z.string().trim().min(1))
    .min(1)
    .max(100)
    .describe("GitHub IDs from list_github_repository_catalog, not Notra integration IDs."),
});

export const updateRepositorySchema = z
  .strictObject({
    integrationId: z
      .string()
      .min(1)
      .describe("Notra integration ID from list_repository_settings, including paused repositories."),
    enabled: z.boolean().optional().describe("Pause with false or resume with true."),
    defaultBranch: z.string().trim().min(1).max(255).nullish().describe("An existing branch. null clears it."),
    output: z
      .strictObject({
        outputType: z.enum(["changelog", "blog_post", "twitter_post", "linkedin_post", "investor_update", "image"]),
        enabled: z.boolean().optional().describe("Enable or disable this output only."),
        directory: z
          .string()
          .trim()
          .max(1024)
          .optional()
          .describe("Repository-relative directory. Use an empty string for the root."),
        contentPath: z
          .string()
          .trim()
          .min(1)
          .nullish()
          .describe("Markdown file template containing :slug, e.g. posts/:slug.mdx. null resets it."),
        imagePath: z
          .string()
          .trim()
          .min(1)
          .nullish()
          .describe("Image path containing :slug with no file extension. null resets it."),
        siteId: z
          .string()
          .trim()
          .min(1)
          .nullish()
          .describe("Site ID from list_sites, built from this repository. null clears it."),
      })
      .refine(
        ({ outputType, ...fields }) =>
          Object.keys(fields).length > 0 &&
          (outputType === "blog_post" ||
            outputType === "changelog" ||
            Object.keys(fields).every((key) => key === "enabled")),
        "Set at least one output field. Only changelog and blog_post have publishing paths and a Site.",
      )
      .optional(),
  })
  .refine(({ integrationId: _, ...settings }) => Object.keys(settings).length > 0, "Set at least one repository field");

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
