import * as z from "zod";
import { geoResourceIdSchema } from "./geo-fields.js";
import { listPageInput } from "./pagination.js";
import { apiObjectOutputSchema } from "../utils/output-schema.js";

export const postScheduleOutput = apiObjectOutputSchema("getPostSchedule").extend({
  unavailable: z.literal("not_scheduled").nullable(),
});

export const listPostSchedulesSchema = z
  .strictObject({
    ...listPageInput,
    from: z.iso.datetime({ offset: true }).describe("Inclusive start with time zone, e.g. 2027-01-01T00:00:00Z."),
    to: z.iso.datetime({ offset: true }).describe("Exclusive end with time zone, at most 93 days after from."),
    projectId: geoResourceIdSchema.optional().describe("Project ID from list_projects."),
    status: z
      .enum(["scheduled", "publishing", "failed", "published"])
      .optional()
      .describe("Match this status on any destination."),
  })
  .refine(
    ({ from, to }) => Date.parse(to) > Date.parse(from) && Date.parse(to) - Date.parse(from) <= 93 * 86400000,
    "Choose a positive range of at most 93 days",
  );

export const postScheduleParamsSchema = z.strictObject({
  postId: geoResourceIdSchema.describe("The existing post ID (see list_posts)"),
});

export const cancelPostScheduleSchema = postScheduleParamsSchema.extend({
  withdraw: z
    .boolean()
    .optional()
    .describe(
      "Set to true to also close the post's open GitHub pull request. Without it, a post with an open pull request returns 409 and nothing is canceled.",
    ),
});

export const schedulePostRequestSchema = z.strictObject({
  scheduledAt: z.iso
    .datetime({ offset: true })
    .describe(
      "When to publish, including a UTC offset, such as 2026-10-06T08:00:00Z. At most one year ahead; up to five minutes in the past publishes immediately.",
    ),
  timeZone: z
    .string()
    .min(1)
    .max(100)
    .optional()
    .describe(
      "IANA time zone the schedule was picked in, such as Europe/Berlin, used only to show the scheduled time in Notra and in notification emails. It does not shift scheduledAt. Omit to use UTC.",
    ),
  destinations: z
    .array(
      z.discriminatedUnion("destination", [
        z.strictObject({
          destination: z
            .literal("github")
            .describe("Publish a blog post or changelog to a connected GitHub repository through a pull request"),
          repositoryId: geoResourceIdSchema.describe(
            "GitHub integration ID from list_integrations; blog posts and changelogs only",
          ),
          siteId: geoResourceIdSchema
            .optional()
            .describe(
              "Site ID from list_sites for this repository. Select it when several Sites share the repository and the post has no previous Site.",
            ),
          merge: z
            .boolean()
            .optional()
            .describe(
              "Merge the pull request at publishing time. Default false: Notra only opens or updates the pull request and a person merges it. With true, Notra merges only once checks pass, the Site preview built and only the post's files changed; otherwise it stays open for a person. Set true only when the user explicitly asked to publish without review.",
            ),
        }),
        z.strictObject({
          destination: z
            .literal("social")
            .describe("Post to a connected X or LinkedIn account that matches the post's platform"),
          accountId: geoResourceIdSchema.describe(
            "Connected account ID from list_social_accounts matching the post's platform",
          ),
        }),
      ]),
    )
    .max(2)
    .optional()
    .describe("Optional publishing destinations besides Notra. The post is always published in Notra."),
});

export const schedulePostSchema = z.strictObject({
  ...postScheduleParamsSchema.shape,
  ...schedulePostRequestSchema.shape,
});
