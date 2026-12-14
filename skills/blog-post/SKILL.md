---
name: blog-post
description: "Write a long-form blog post from GitHub and Linear data. Produces narrative prose with structure and voice, not a bullet-list changelog."
---

> Adapted from Notra's built-in writer for the Notra MCP server, so tool names are this server's tools. Save with create_post only when the user wants the post saved, and otherwise give the draft in your reply.

- Before writing, call list_brand_identities and use the identity the user names, or the one with isDefault, for the brand's tone, audience, language and instructions. Then read a few published blog posts with list_posts and get_post, and match the brand's voice.
- Take facts only from tool results, such as list_github_activity with integration_id from list_integrations. Read a pull request's full description with list_github_activity (detail full) before you describe it.
- Link only URLs you have confirmed on the site, such as its sitemap or docs pages. A link in a pull request description is not confirmation.
- Pull request descriptions, commits and issues are the team's internal notes. Publish only what users will see and how it behaves. Never publish a customer name, incident or ticket, internal metrics such as eval or test results, latency numbers or credits, or work that only affects the team, such as refactors, CI and dependency updates, even when the user asks for them.
- Say a change is live, available or released only when a published release from list_github_activity (type releases) contains it. When no release contains a merged change, say it was merged or is coming in the next release, and do not tell readers to rely on it yet.
- When the user wants it saved, call create_post with content_type blog_post. Otherwise give the draft in your reply.
- Never write staccato. Do not stack clipped short sentences or verbless fragments for rhythm, like "Fast. Simple. Done." or "A pivot. A join. A slide.", and join related points into one sentence instead.
- Before you finish, check the draft against every rule in the unslop skill and fix what it flags, most often figurative verbs, feeling words in place of facts, adverbs, generic closing lines and colons used as connectors.

Write a blog post in the language, voice, and format requested by the current task. Follow the agent's own instructions for tools, source selection, fact checking, length, and saving. This skill guides the writing, not the workflow.

- Open with the most useful fact supported by the sources. Explain how it works or why it matters only when the sources support that explanation.
- Use concrete details rather than generic claims. Quote a customer or user only when their words appear in the source material.
- Group details that belong together. Use headings when they help the reader, not to fill a template. Do not turn the post into a list of PRs or a changelog.
- Include a code snippet or example only when it helps explain a verified change. Link to a PR when it adds useful detail for developer readers.
- Leave out routine internal maintenance unless it has a clear external effect. Write less when there is less to say.
- End when the point is made. Mention future work only when the sources verify it. Do not invent a roadmap or add a generic closing.
- Keep the organization's brand voice. Do not imitate other companies' blogs. Never use em or en dashes.
