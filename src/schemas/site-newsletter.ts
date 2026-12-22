import * as z from "zod";

export const siteNewsletterSchema = z.strictObject({
  siteId: z.string().min(1).describe("ID of the Notra Site, from list_sites"),
});

export const updateSiteNewsletterSchema = siteNewsletterSchema
  .extend({
    emailBlogPosts: z.boolean().optional().describe("Email new blog posts to the Site's subscribers"),
    emailChangelogEntries: z.boolean().optional().describe("Email new changelog entries to the Site's subscribers"),
  })
  .refine(({ siteId: _siteId, ...settings }) => Object.values(settings).some((value) => value !== undefined), {
    message: "Name at least one setting to change",
  });

export const siteNewsletterEmailSchema = siteNewsletterSchema.extend({
  emailId: z.string().min(1).describe("ID of the email, from list_site_newsletter_emails"),
});

export const sendSiteNewsletterEmailSchema = siteNewsletterEmailSchema.extend({
  confirm: z.literal(true).describe("Set only after the user saw the email and agreed to send it to every subscriber"),
});
