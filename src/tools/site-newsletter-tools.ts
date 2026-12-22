import type { NotraClient } from "../notra-client.js";
import {
  sendSiteNewsletterEmailSchema,
  siteNewsletterEmailSchema,
  siteNewsletterSchema,
  updateSiteNewsletterSchema,
} from "../schemas/site-newsletter.js";
import type { ToolRegistry } from "../types/server.js";
import { shareJsonSchema } from "../utils/json-schema-cache.js";
import { handleError } from "../utils/mcp.js";
import { apiOutputSchema } from "../utils/output-schema.js";

const READ = { readOnlyHint: true, openWorldHint: false, destructiveHint: false, idempotentHint: true } as const;
const ADMIN_WRITE =
  "Needs a workspace owner or admin, through OAuth or an account API key; organization keys get a 403. Requires sites.write.";

/** A Site's newsletter. Connecting a provider needs its API key, which stays in the dashboard. */
export function registerSiteNewsletterTools(server: ToolRegistry, client: NotraClient) {
  server.tool(
    {
      name: "get_site_newsletter",
      description:
        "Get a Notra Site's newsletter: status (not_connected, active, or paused on the free plan), provider, sender, which sections are emailed and subscriberCount (null for Resend). To connect or disconnect Brew or Resend, give the user dashboardUrl; never ask for their provider API key. Requires sites.read.",
      annotations: { title: "Get Site Newsletter", ...READ },
      inputSchema: shareJsonSchema(siteNewsletterSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("getSiteNewsletter")),
    },
    ({ siteId }) => handleError(() => client.getSiteNewsletter(siteId)),
  );

  server.tool(
    {
      name: "update_site_newsletter",
      description: `Turn emails for a Site's new blog posts or changelog entries on or off. Off also stops emails of that section that haven't gone out yet, and posts published meanwhile are never emailed later. To leave out one post, set metadata.newsletter false with update_post before publishing it. ${ADMIN_WRITE}`,
      annotations: {
        title: "Update Site Newsletter",
        readOnlyHint: false,
        openWorldHint: false,
        destructiveHint: true,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(updateSiteNewsletterSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("updateSiteNewsletter")),
    },
    ({ siteId, ...settings }) => handleError(() => client.updateSiteNewsletter(siteId, settings)),
  );

  server.tool(
    {
      name: "list_site_newsletter_emails",
      description:
        "List a Site's 20 newest newsletter emails with their posts, status and the reason when one failed or wasn't sent. A new post is emailed once, 10 minutes after it goes live. More than five posts going live together become one digest with status needs_approval. Requires sites.read.",
      annotations: { title: "List Site Newsletter Emails", ...READ },
      inputSchema: shareJsonSchema(siteNewsletterSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("listSiteNewsletterEmails")),
    },
    ({ siteId }) => handleError(() => client.listSiteNewsletterEmails(siteId)),
  );

  server.tool(
    {
      name: "get_site_newsletter_email",
      description:
        "Get one newsletter email with its subject, HTML and plain text. Use it to show the user what subscribers get before send_site_newsletter_email. Requires sites.read.",
      annotations: { title: "Get Site Newsletter Email", ...READ },
      inputSchema: shareJsonSchema(siteNewsletterEmailSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("getSiteNewsletterEmail")),
    },
    ({ siteId, emailId }) => handleError(() => client.getSiteNewsletterEmail(siteId, emailId)),
  );

  server.tool(
    {
      name: "cancel_site_newsletter_email",
      description: `Keep a scheduled email or a digest waiting for approval from going out. Final: its posts stay live but are never emailed later, so confirm with the user. A 409 means it is already on its way or finished. ${ADMIN_WRITE}`,
      annotations: {
        title: "Cancel Site Newsletter Email",
        readOnlyHint: false,
        openWorldHint: false,
        destructiveHint: true,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(siteNewsletterEmailSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("cancelSiteNewsletterEmail")),
    },
    ({ siteId, emailId }) => handleError(() => client.cancelSiteNewsletterEmail(siteId, emailId)),
  );

  server.tool(
    {
      name: "send_site_newsletter_email",
      description: `Approve a digest with status needs_approval. It emails every subscriber within about a minute and can't be undone, so show the user the email from get_site_newsletter_email and pass confirm true only after they agreed. Repeating the call never sends twice: a 409 means it was already approved or canceled. Single posts go out on their own. ${ADMIN_WRITE}`,
      annotations: {
        title: "Send Site Newsletter Email",
        readOnlyHint: false,
        openWorldHint: true,
        destructiveHint: true,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(sendSiteNewsletterEmailSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("sendSiteNewsletterEmail")),
    },
    ({ siteId, emailId, confirm }) => handleError(() => client.sendSiteNewsletterEmail(siteId, emailId, { confirm })),
  );
}
