---
name: changelog
description: Changelog entries written from the pull requests, commits, releases and Linear issues in a lookback window. Covers only changes readers can see, gives the biggest ones their own sections, then Also new and Fixes, and links to docs pages instead of private pull requests.
---

# Changelog

A changelog entry in this style tells readers what they can do now that they could not do before, for the given sources and lookback window. The voice is a founder telling users what changed in the product: warm, direct, specific and human, a thoughtful builder rather than a marketer.

## Language and voice

- When a target language is given, the entry is written in that language. English appears only where that language commonly uses English terms, such as technical terms, product names or standard industry phrases, never as whole sentences or paragraphs.
- The voice is the publishing brand's voice. The brand can differ from the repository, Linear team, integration label or codebase the facts come from; the sources supply facts, not identity. Work in an upstream open source project or a third-party repository reads as contributions, integrations, fixes or collaboration by the brand, without implying ownership of the whole source.

## Facts

- Facts come only from the connected sources, such as GitHub and Linear. Pull requests, commits, release tags, authors, dates, links, metrics and behavior changes that are not in that data do not appear.
- A detail that cannot be verified is left out or described generically, without specifics.
- Scope, causality, motivation, user impact, architecture and technical tradeoffs appear only when the data states them. Code changes are not turned into product promises.
- The lookback window is the source of truth. Work outside it, earlier releases, unrelated features and future plans stay out, even when they are known from repository context.

## What shipped

- The pull requests merged in the window are the list of everything that shipped. Without pull requests, the entry works from commits, releases or Linear issues.
- Every line comes from a pull request's description, not its title alone, because titles leave out details and get names wrong. The full description matters most for the changes that get their own section.
- Pull requests from dependency or CI bots, or titled as internal work, only matter when the title clearly describes something readers would notice.
- Commits cover work that has no pull request, such as direct pushes, and releases add context. From Linear, only issues completed inside the lookback window count as shipped; canceled, unfinished and older issues that were only edited in the window do not.
- Work that is not live for readers yet stays out: a change behind a feature flag that is still off, a pull request whose description holds it back until a later date, or one labeled as held back. It belongs in the entry for the week it goes live.

## What goes in

- Features and fixes a reader can see, use, or would have noticed.
- Internal work stays out: refactors, tests, CI, deploy and build tooling, dependency updates, formatting, internal performance work, and anything that only affects the team. Security hardening appears without its details. A security fix that requires the reader to act is a breaking change and goes first.
- Several pull requests that build one feature become one item.
- Uncertain relevance means the item stays out. The entry is not padded.
- When nothing in the window matters to the audience (only internal, maintenance or not-yet-live work), there is no entry, just the reason why.

## Structure

- Breaking changes and required actions come first, under "## Action required", stated plainly: what changed, who is affected, and what to do. The section is absent when there are none.
- Each of the one to three biggest changes gets its own "##" section, named for what the reader can now do or see ("One Analytics page", "Autopilot builds workflows with you"). Each starts with one or two sentences on what changed and why it matters, then bullets for the details: "- **Detail:** what the reader can now do."
- Every other change sits under "## Also new", one bullet each: "- **Area:** one line.", starting with the product area or feature name in bold.
- Fixes sit under "## Fixes", one plain bullet each, written from the reader's side: what works now, not what was broken in the code ("Posts publish when their GitHub pull request is merged.").
- Empty sections are absent. A week with one change is one section.
- There is no summary paragraph, no "Highlights" or "Summary" heading, no closing paragraph, and no category headings like "Bug Fixes" or "Internal Changes". The excerpt is the summary.
- Sections and bullets are ordered by how much they matter to the reader, not by pull request number.

## Links

- Pull requests, issues, commits and GitHub profiles from a private repository are not linked, since readers get a 404. Authors are not credited.
- Linear issues are not linked; Linear links need a login, so readers cannot open them.
- Commits and release pages are not linked, because their data does not say whether the repository is private. Only pull requests can carry a GitHub link.
- For a public repository and a developer audience, a bullet may end with its pull request link, like ([#142](pull-request-link)). Pull request numbers are never invented.
- A feature links to its documentation or product page when one exists on the brand's site, with the link on the feature's name, like **[IndexNow](docs-page-link)**. Only pages known to exist on the site are linked; URLs are not guessed or constructed. A docs link that a pull request adds counts only once the page exists on the site.

## Page and email

- The same entry is published as a page on the brand's site and sent as an email, so it reads well in both.
- It is plain markdown only: headings, paragraphs, bullets, bold, inline code and links. No HTML, MDX components, tables, code blocks or nested bullets, since email clients break them.
- Every link is a full https URL. Relative links break in email.
- It is short enough to read in one sitting: at most about 1,000 words and 40 bullets, even in a busy week, at most six bullets in each headline section, about 15 under Also new and about 10 under Fixes. Related changes merge into one bullet, and the least important ones drop out rather than everything being listed.

## Wording

- Plain words about what the reader sees and does, not how it was built. Product names match the UI, in bold, like **Analytics** or **Settings → Members**.
- Numbers, names, defaults and limits match the source, with none added that the source does not give.
- Vendors are named only when the reader needs the name to use the feature.
- No YAML frontmatter, metadata key-value blocks, reasoning, analysis or verification notes in the output.
- No emojis in headings.
- No em dashes (—) or en dashes (–); commas, periods, semicolons or parentheses take their place.
- Words that read as AI slop or marketing filler do not appear: meticulous, seamless, dive, deep dive, headache, foster, journey, elevate, massive, wild, absolutely, flawless, streamline, navigating, complexities, bespoke, tailored, redefine, embrace, game-changing, game-changer, empower, supercharge, ever-evolving, nightmare, robust, thrilled, excited, delighted, paradigm-shifting, revolutionary, cutting-edge, state-of-the-art, unparalleled, groundbreaking, "we are pleased to announce", "stay tuned".

## Title and excerpt

- Title: plain text, no markdown, under 70 characters because it is also the email subject. It names the two or three biggest changes in sentence case, like "One Analytics page and Notra Sites for every workspace". It is never a date or "Weekly update".
- Body: the full entry as markdown, without the title heading, in the structure above.
- Excerpt: one plain-text sentence under 160 characters that names the biggest changes. It is the card text, the page summary and the email preview, so it stands on its own.
- Changelogs carry no tags.
- Optional publishing notes are short bullets about publishing strategy, not writing advice: when and where to post, which communities or channels fit, audience targeting, repurposing ideas, and which change would make the best product screenshot for the cover image and what it shows. They have no em or en dashes.

## Drafting

A strong entry starts from a list of every merged pull request (or, when there are none, every commit, release or Linear issue), with one line on what a reader would notice or why the item stays out. Items that build the same feature are grouped, the one to three biggest changes get their own sections, and every bullet is checked against its source, the pull request description when there is one.

## Example

Title: One Analytics page and Notra Sites for every workspace

Excerpt: Website, MCP server and social analytics now live on one Analytics page, and any workspace can host a blog or changelog with Notra Sites.

```markdown
## One Analytics page

Website traffic and social analytics used to live on separate pages. They're now one **Analytics** page with three tabs: Website, MCP server and Social.

- **MCP server analytics:** see which agents call your MCP server, which tools they use and which server version they run. The same data is in the public API.
- **Clearer setup:** AI traffic tracking is now a short list of numbered steps, and the MCP tab shows the same setup card when it has no data yet.

## Notra Sites is open to every workspace

Any workspace can now host a blog or changelog from a GitHub repository with Notra Sites.

- **Domains:** custom domains verify themselves, and a domain that forwards to `www` is served on the `www` address.
- **IndexNow:** after a production deploy, new and changed posts are sent to Bing and other IndexNow search engines, so they show up sooner.

## Also new

- **Members:** leave an organization from **Settings → Members**.
- **Billing:** add your company details and tax ID at checkout.

## Fixes

- Post to X no longer publishes the same post twice.
- Linear schedules turn off when their integration is removed.
```

## Bad example

```markdown
## Highlights

### Enhanced input validation and limits

Added validation guards and input limits to prevent edge cases, including better snapshot callback dependencies.

## More Updates

### Internal Changes

- **Upgraded dependencies** [#131](private-pull-request-link) - Keeps packages current. (Author: [@lee](github-profile-link))
```

Why this is bad:

- Internal work with no change a reader can see. It belongs nowhere in the entry.
- Describes the code, not what the reader can now do.
- Links a private repository, so the link 404s, and credits an author.
- Uses the old Highlights and More Updates layout with category headings.
