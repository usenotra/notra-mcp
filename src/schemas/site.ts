import * as z from "zod";
import {
  POST_PREVIEW_ACCEPTED_WAIT_SECONDS,
  POST_PREVIEW_MAX_WAIT_SECONDS,
  SITE_PUBLICATION_MAX_WAIT_SECONDS,
  SITE_AUTHOR_AVATAR_PATTERN,
  SITE_AUTHOR_ID_PATTERN,
  SITE_AUTHOR_PAGE_LAYOUT_VALUES,
  SITE_HEX_COLOR_PATTERN,
  SITE_LINK_HREF_PATTERN,
  SITE_PATH_PATTERN,
  SITE_THEME_PATTERN,
} from "../constants/site.js";
import { POST_IMAGE_BASE64_MAX_LENGTH, POST_IMAGE_URL_MAX_LENGTH } from "../constants/post.js";
import { listPageInput } from "./pagination.js";

const siteIdSchema = z
  .string()
  .min(1)
  .describe(
    "ID of the Notra Site: the siteId list_commented_posts returned for a preview link (no need to look it up again), otherwise from list_sites",
  );

const siteAuthorIdSchema = z
  .string()
  .regex(SITE_AUTHOR_ID_PATTERN)
  .describe(
    "The author's id in the site's blog.json, such as jane-doe; list_site_authors shows existing ids. Posts name the author with it and its author page is {blogMount}/author/{id}.",
  );

const httpsLinkSchema = (label: string) =>
  z
    .url({ protocol: /^https$/ })
    .nullable()
    .optional()
    .describe(`${label} linked from the author page, as a full https:// URL. Leave it out to show no link.`);

export const listSitesSchema = z.strictObject(listPageInput);

export const listSiteAuthorsSchema = z.strictObject({
  siteId: siteIdSchema,
});

export const upsertSiteAuthorSchema = z.strictObject({
  siteId: siteIdSchema,
  authorId: siteAuthorIdSchema,
  name: z.string().trim().min(1).max(80).describe("Author name shown on posts and on the author page"),
  title: z
    .string()
    .trim()
    .max(80)
    .nullable()
    .optional()
    .describe("Role or job title shown with the name, such as Head of Engineering. Leave it out to show none."),
  bio: z
    .string()
    .trim()
    .max(300)
    .nullable()
    .optional()
    .describe("Short biography shown on the author page. Leave it out to show none."),
  avatar: z
    .string()
    .trim()
    .regex(SITE_AUTHOR_AVATAR_PATTERN)
    .nullable()
    .optional()
    .describe(
      "Author photo: a path to an image in the site's public folder, such as /images/jane.png, or an https:// image URL. Leave it out for no avatar.",
    ),
  url: httpsLinkSchema("Website"),
  x: httpsLinkSchema("X profile"),
  linkedin: httpsLinkSchema("LinkedIn profile"),
  github: httpsLinkSchema("GitHub profile"),
  youtube: httpsLinkSchema("YouTube channel"),
  bluesky: httpsLinkSchema("Bluesky profile"),
  mastodon: httpsLinkSchema("Mastodon profile"),
  threads: httpsLinkSchema("Threads profile"),
  instagram: httpsLinkSchema("Instagram profile"),
  previousId: siteAuthorIdSchema
    .optional()
    .describe(
      "The author's existing id, only when renaming it to authorId. Posts that still name the old id lose their link to the author. Omit when not renaming.",
    ),
  force: z
    .boolean()
    .optional()
    .describe(
      "Confirm renaming an author that is live or credited on Notra posts. Only set it after the user agreed, once a call without it returned SITE_AUTHOR_IN_USE.",
    ),
});

export const deleteSiteAuthorSchema = z.strictObject({
  siteId: siteIdSchema,
  authorId: siteAuthorIdSchema,
  force: z
    .boolean()
    .optional()
    .describe(
      "Confirm deleting an author that is live or credited on Notra posts; those posts then show the id as a plain name. Only set it after the user agreed.",
    ),
});

export const importSiteAuthorsSchema = z.strictObject({
  siteId: siteIdSchema,
  authorIds: z
    .array(z.string().min(1))
    .min(1)
    .max(100)
    .optional()
    .describe(
      "Notra author IDs to import, such as the ids without a site: prefix in get_post's metadata.authors. Omit to import every Notra author whose slug is not in blog.json yet.",
    ),
  replace: z
    .boolean()
    .optional()
    .describe("Replace blog.json authors that already use an imported author's slug instead of skipping them"),
});

export const setSiteAuthorPageSchema = z.strictObject({
  siteId: siteIdSchema,
  layout: z
    .enum(SITE_AUTHOR_PAGE_LAYOUT_VALUES)
    .describe("inline puts the avatar beside the name and title; stacked puts it above them"),
});

export const updateSiteSectionsSchema = z.strictObject({
  siteId: siteIdSchema,
  blog: z
    .string()
    .regex(SITE_PATH_PATTERN, "Must start with a single /, like /blog")
    .optional()
    .describe("Path the blog is served at, such as /blog. Omit to turn the blog off."),
  changelog: z
    .string()
    .regex(SITE_PATH_PATTERN, "Must start with a single /, like /changelog")
    .optional()
    .describe("Path the changelog is served at, such as /changelog. Omit to turn the changelog off."),
});

const designRevisionSchema = z.string().min(1).max(500);

export const publishSiteDesignSchema = z.strictObject({
  siteId: siteIdSchema,
  revision: designRevisionSchema
    .optional()
    .describe(
      "The revision update_site_branding returned for the reviewed draft; publishing fails if the design changed since. Required for a Site hosted without GitHub.",
    ),
  message: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .optional()
    .describe("Commit message for the published design changes. Omit to have Notra write one from the changes."),
});

const deploymentIdSchema = z
  .string()
  .min(1)
  .describe("ID of the deployment, as returned by list_site_deployments or deploy_site");
const postIdSchema = z.string().min(1).describe("ID of a saved blog post or changelog, as returned by list_posts");

export const siteSchema = z.strictObject({ siteId: siteIdSchema });

export const listSiteDeploymentsSchema = z.strictObject({
  siteId: siteIdSchema,
  limit: z
    .number()
    .int()
    .min(1)
    .max(100)
    .optional()
    .describe(
      "How many of the newest deployments to return. Defaults to 20. Live deployments are always included on top of these.",
    ),
});

export const siteDeploymentSchema = z.strictObject({ siteId: siteIdSchema, deploymentId: deploymentIdSchema });

export const createSitePostPreviewSchema = z.strictObject({
  siteId: siteIdSchema,
  postId: postIdSchema,
  lifetime: z
    .enum(["1h", "1d", "3d", "7d"])
    .optional()
    .describe(
      "How long the preview stays available. Leave out to keep the current preview's lifetime when rebuilding, or 1d for a first preview.",
    ),
});

const sitePostSchema = z.strictObject({ siteId: siteIdSchema, postId: postIdSchema });

const publicationWaitSchema = z
  .number()
  .int()
  .min(0)
  .max(SITE_PUBLICATION_MAX_WAIT_SECONDS)
  .optional()
  .describe(
    `Wait up to this many seconds for the publication job to succeed or fail before returning. Defaults to ${SITE_PUBLICATION_MAX_WAIT_SECONDS}; pass 0 to return the queued job right away.`,
  );

export const publishSitePostSchema = sitePostSchema.extend({
  autoMerge: z
    .boolean()
    .optional()
    .describe(
      "Merge the pull request without a person once every check passed, the Site preview built, only the post's files changed, nobody commented and the workspace is under its daily auto-merge limit; otherwise it stays open and the workspace is emailed. Defaults to false. Set true only when the user explicitly asked to publish without review.",
    ),
  updateExisting: z
    .boolean()
    .optional()
    .describe(
      "Replace a file the Site's repository already has at the post's path (for example a hand-written blog/<slug>.mdx) with this post. The file keeps its path, extension and any frontmatter keys Notra doesn't manage, the change always goes through a pull request, and the post is linked to the file afterwards so later edits sync to it. It still fails when another Notra post is published to that file. Defaults to false: the job fails, with the reason in error, when a file Notra didn't publish for this post is at the path. Set true only when the user confirmed the existing file should be replaced.",
    ),
  waitSeconds: publicationWaitSchema,
});

export const getSitePublicationSchema = sitePostSchema.extend({ waitSeconds: publicationWaitSchema });

export const getSitePostPreviewSchema = sitePostSchema.extend({
  waitSeconds: z
    .number()
    .int()
    .min(0)
    .max(POST_PREVIEW_ACCEPTED_WAIT_SECONDS)
    .optional()
    .describe(
      `Wait up to this many seconds for the build to go live or fail before returning. Larger values are cut to ${POST_PREVIEW_MAX_WAIT_SECONDS}, which keeps the call under MCP client timeouts. Use ${POST_PREVIEW_MAX_WAIT_SECONDS} right after preview_post_on_site; builds usually take 1 to 2 minutes, so call again while it is still building.`,
    ),
});

const brandAssetSchema = (label: string) =>
  z
    .union([z.string().trim().max(300).regex(SITE_AUTHOR_AVATAR_PATTERN), z.literal("")])
    .optional()
    .describe(
      `${label}: the path upload_site_image returned, another path in the Site starting with /, or an https:// image URL. "" removes it.`,
    );

const brandColorSchema = z.string().trim().regex(SITE_HEX_COLOR_PATTERN, "Use a hex color such as #8B5CF6");

const optionalBrandColorSchema = (label: string) =>
  z
    .union([brandColorSchema, z.literal("")])
    .optional()
    .describe(`${label}, as a hex color. "" removes it.`);

const brandFamilySchema = (label: string) =>
  z.string().trim().min(1).max(80).optional().describe(`${label} font family name`);

export const updateSiteBrandingSchema = z
  .strictObject({
    siteId: siteIdSchema,
    revision: designRevisionSchema.describe(
      "The revision from the latest get_site_branding. Read it after upload_site_image, which can change it.",
    ),
    useBrandIdentity: z
      .literal(true)
      .optional()
      .describe(
        "Copy the logo, accent color and fonts of the Site's project brand identity once, before applying the other fields",
      ),
    logoLight: brandAssetSchema("Logo, or the light mode logo when logos are separate"),
    logoDark: brandAssetSchema("Dark mode logo; setting one turns separate logos on"),
    separateLogos: z.boolean().optional().describe("false uses the light logo in both modes"),
    logoHref: z
      .union([z.string().trim().regex(SITE_LINK_HREF_PATTERN), z.literal("")])
      .optional()
      .describe('Where the logo links to: a path starting with /, an http(s):// or a mailto: URL. "" removes it.'),
    faviconLight: brandAssetSchema("Favicon, or the light mode favicon when favicons are separate"),
    faviconDark: brandAssetSchema("Dark mode favicon"),
    separateFavicons: z.boolean().optional().describe("false uses the light favicon in both modes"),
    primary: brandColorSchema.optional().describe("Primary color as a hex color"),
    darkModeAccent: optionalBrandColorSchema("Accent color in dark mode"),
    button: optionalBrandColorSchema("Button color"),
    backgroundLight: optionalBrandColorSchema("Page background in light mode"),
    backgroundDark: optionalBrandColorSchema("Page background in dark mode"),
    headingFamily: brandFamilySchema("Heading"),
    bodyFamily: brandFamilySchema("Body text"),
    theme: z
      .string()
      .regex(SITE_THEME_PATTERN, "Use notra or ./themes/<name>")
      .optional()
      .describe("notra, or a theme folder in the Site such as ./themes/acme"),
  })
  .refine(
    ({ siteId: _siteId, revision: _revision, ...changes }) => Object.keys(changes).length > 0,
    "Name at least one branding change",
  );

export const uploadSiteImageSchema = z
  .strictObject({
    siteId: siteIdSchema,
    kind: z.enum(["logo", "favicon", "background", "share"]).describe("What the image is used for"),
    fileName: z
      .string()
      .trim()
      .min(1)
      .max(200)
      .optional()
      .describe("Original file name, such as logo.svg, used to name the stored file"),
    url: z
      .url({ protocol: /^https$/, error: "Use a public https URL" })
      .max(POST_IMAGE_URL_MAX_LENGTH)
      .optional()
      .describe("Public https URL of the image for Notra to download. Prefer this whenever the image is online."),
    base64: z
      .string()
      .trim()
      .min(1)
      .max(POST_IMAGE_BASE64_MAX_LENGTH)
      .optional()
      .describe(
        "Image bytes as base64 or a data: URL. Limit: 4,000,000 characters including any prefix (3,000,000 bytes before encoding without a prefix). Prefer url if the image is online.",
      ),
  })
  .refine(({ url, base64 }) => Boolean(url) !== Boolean(base64), {
    message: "Pass exactly one of url or base64",
  });
