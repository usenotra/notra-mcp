export const GEO_GLOSSARY_URI = "notra://geo/glossary";
export const GEO_REPORTING_GUIDE_URI = "notra://geo/reporting-guide";

/**
 * Metric definitions as the Notra API computes them (usenotra/notra:
 * packages/db/src/utils/geo-checks.ts, packages/geo-core). Tool descriptions
 * point here instead of repeating them.
 */
export const GEO_GLOSSARY = `# Notra GEO glossary

How Notra counts every GEO number the tools return. Rates are fractions from 0 to 1 unless stated otherwise.

## Answers and checks

- **Engine**: an AI assistant Notra asks, by ID from \`list_geo_engines\` (such as \`openai/chatgpt\`). Engines with web search record the searches they ran and the sources they cited; engines without web search answer from the model alone and never cite.
- **Prompt**: a tracked buyer question. \`custom\` prompts are added by people, \`auto\` prompts are derived from the brand. Prompts are written in the project's prompt language and translated into every other tracked language.
- **Scan**: one run that asks every enabled prompt on every enabled engine in every tracked language, plus sequences and personas, then has a judge model read each answer. Every visibility number comes from saved scan answers. Scans use billed AI credits.
- **Check**: one prompt answered by one engine in one language in one scan. A multi-turn conversation (sequence or persona) is one check however many turns it has, and it counts as a mention or citation when any turn does. \`checks\` is the denominator of every rate below.
- **Judge**: the model that reads each answer and records whether it mentions the brand, its position, its sentiment, the competitors named and an excerpt.

## Visibility metrics

- **Mention**: the judge found the company name or one of its aliases in the answer. Answers about a same-named product the project marked as a name collision do not count.
- **Mention rate** = mentions / checks. Every check weighs the same and answers that leave the brand out count as zero, so adding prompts or engines where the brand is weak lowers it.
- **Citation** (\`citations\`, \`ownedSourceCited\`): the answer cited a page on the brand's website or one of its tracked domains as a source. A citation is not a mention: an engine can cite the site without naming the brand, and the other way round.
- **Visibility** = checks that mentioned the brand or cited its site. **Visibility rate** = visibility / checks, so it is always at least the mention rate. Visibility tools rank engines and languages by it.
- **Recommendation** (\`recommended\`, \`recommendationRate\`): the judge lists the brands an answer tells the reader to pick; a check counts when the brand is among them. Answers judged before this was recorded count when they mention the brand positively and, in a ranked list, within the top 3. **Recommendation rate** = recommended / checks, always at most the mention rate.
- **Loss reason** (\`lossReason\`, per answer): why the answer did not recommend the brand, first match wins: \`wrong_facts\` (named it but got what it does wrong), \`no_recommendation\` (recommended no brand), \`named_not_picked\` (named it, recommended a rival: write a comparison page), \`cited_not_picked\` (cited its site, recommended a rival), \`not_mentioned\` (recommended rivals without naming or citing it). Null when the answer recommended the brand, and for older answers (then \`recommended\` is null too). **downside**: the main drawback the answer states about the brand.
- **Prompt outcome** (\`list_geo_prompts\` with \`outcome\`): an answer is won when it recommends the brand and lost when its \`lossReason\` is anything but \`no_recommendation\`, which counts for neither side. The newest 8 answers per engine from the last 30 days count. \`winning\` or \`losing\` needs at least 4 won or lost answers from 2 scans whose 95% interval lies entirely above or below 50%, per engine and overall; anything else is \`unclear\`, with the reason in \`unclearReason\`. Each entry in \`loss.why\` carries the \`lossReason\`; for \`not_mentioned\`, \`cause\` says what is behind it. \`not_known\` means nothing stored explains the loss, so don't guess one. \`drawback\` quotes one answer; with \`wrong_facts\` it can be the wrong claim, so check it first. \`drawbackCites\` is a page that same answer cites, which doesn't mean the page makes the claim.
- **Position** / **avgPosition**: the brand's 1-based rank when an answer lists brands. Prose mentions and answers without the brand have no position, so avgPosition averages only ranked mentions (rounded to 1 decimal, null when there are none). Read it next to the mention rate, never alone; lower is better.
- **What counts**: the visibility overview and timeseries exclude branded and other unscored prompts. Sentiment includes them, so its checks and mentions can differ even over identical dates. Use each section’s own denominator. Both include tracked languages, sequences and personas. \`get_geo_language_share\` counts tracked prompts only, and in a scan that ran several languages a prompt counts only where the same engine also answered it in another language. Per-prompt views (prompt-result summaries, gaps) show each prompt once, in the prompt language.

## Competitors

- **Share of voice** (\`get_geo_competitor_share\`): a brand's mentions / the mentions of every brand answers named, including the project's own brand and brands nobody tracks. A brand counts once per check that names it, the same rule as the project's mention. Shares include every brand in the daily data, even those outside the API's top 50. Tracked competitors' synonyms are merged into one brand.
- **Competitor detail**: one brand's daily mentions and the prompts behind them. \`checks\` per day is the denominator for that brand's rate.

## Sentiment

- Each mention is classified **positive**, **neutral** or **negative**. A conversation takes the sentiment of its first turn that mentions the brand.
- **Score** = average over classified mentions with positive 100, neutral 50 and negative 0, from 0 to 100. Null without classified mentions.
- **positiveShare**, **neutralShare**, **negativeShare**: shares of classified mentions. **classificationCoverage** = classified mentions / mentions.
- The comparison is the previous period of the same length; its delta is in score points.

## Sequences and personas

- **Sequence** (called a conversation in the dashboard): up to 5 fixed messages sent in order as one conversation to each engine, up to 10 per project. Scans replay enabled sequences in the prompt language on the engines with web search. In rates a sequence is one check per engine and scan.
- **Persona**: a simulated buyer (role, company, priorities, search style, memories) whose generated conversation prompts are played against every enabled engine that has web search. Up to 5 active per project. Each persona answer counts as two AI answers against the plan.
- **Persona activity** (\`get_geo_persona_activity\`): \`checks\` there are persona answers across every turn and engine, so its mentions / checks is per answer, not per conversation, and differs from the overview's rate. \`snapshotVersion\` changes when a persona is edited, so compare versions separately.

## Content and shelf

- **Content gap** (\`list_geo_content_gaps\`): a tracked prompt where at least half of the engines whose latest first-turn answer from the last 30 days left the brand out. **ownMentionRate** = engines that mentioned the brand / engines with an answer (**engineCoverage**). **opportunity** = (1 − ownMentionRate) × engineCoverage × (1 + min(competitors named, 4)); gaps are sorted by it and a won gap scores 0.
- **Search gap**: a query cluster with no tracked prompt. Read \`engine\` for the source of clicks, impressions and position: Google Search Console or Bing Webmaster Tools (older rows without it are Google). Both take \`source_kind: search_console\` when you plan a brief from one. **AI search gap**: a web search an engine ran without then mentioning the brand or citing its site.
- **Shelf source** (\`list_geo_shelf_sources\`): a page AI answers cited, or one a teammate added. **ownership** is \`own\`, \`competitor\` (a tracked competitor's domain) or \`third_party\`. **placements** say whether each brand is \`present\`, \`absent\` or \`unknown\` on the page, with its position and link. \`citations.windowCount\` covers the 30 days before the last citation sync.
- **Consistency score** (\`list_cited_source_scores\`, 0 to 100): how reliably engines cite a domain or page, from engine coverage (Google AI Overview, AI Mode and Gemini count as 1.5 engines together), distinct prompts, citations (log scaled) and recency (70% age of the last citation, 30% trend).
- **trend**: citations against the window of the same length before. \`rising\` = at least 25% more, \`falling\` = at least 20% fewer, \`new\` = none before.
- **brandState**: \`present\` or \`absent\` when Notra read the page, \`blocked\` when the page refused automated reads, \`unknown\` when not read yet.
- **opportunity**: \`outreach_target\` = a third-party page that lists a tracked competitor but not the brand, or a page scoring 60+ that blocks reads and needs a manual check; \`community\` = a community scoring 60+; \`owned\` = the brand's own site; \`ignore\` = the rest. A domain is an outreach target when any of its pages is.
- **opportunityScore** (0 to 100): the consistency score × 0.4 when the brand is on the page, 0.8 when it is not, 0.7 when unknown or blocked, plus 0.2 when a tracked competitor is on it; 0 for owned, competitor and regulator sites. Sort by it to pick what to work on first.
- **Content impact** (\`get_geo_content_citations\`): compares the visibility rate of the prompt a post's brief targeted with all other prompts in the 14 days before and after publishing. **liftPts** = the targeted prompt's change minus the others' change, in percentage points. \`not_enough_data\` means fewer than \`impactMinAnswers\` answers on a side.

## ChatGPT Shopping

Only collected when \`shoppingTracking\` is on in the project settings, which needs \`openai/chatgpt\`.

- **Run** (\`runs\`): one sampled ChatGPT answer. Each scan asks every tracked prompt 3 times per language (the prompt's regular check plus 2 extra billed answers), because ChatGPT shows different products from run to run. Answers without products still count.
- **runsWithProducts**: runs that showed at least one product. **Trigger rate** (\`triggerRate\`, added by this server) = runsWithProducts / runs. Every shopping rate divides by all runs, so a low trigger rate caps every visibility rate; check it before reading a product or brand as weak.
- **visibilityRate** (product or brand) = runs that showed it / runs.
- **avgPosition**: the 1-based slot in the answer, from the top. For a brand, the average of its best slot in each run that showed it.
- **carded** vs **mentioned**: shown as a product card, or only named in the answer text.
- **Merchant share** = product cards linking to the merchant / all product cards.
- **Issue**: Notra opens every carded merchant link once per scan. \`price\` = the page's price differs from the card by more than 1% (and at least 0.01) in the same currency. \`stock\` = the page reports the item out of stock or discontinued. \`checkedOffers\` = links whose page could be read.

## AI traffic

- **crawler**: an AI bot fetched a page. Categories: \`training-crawler\` (model training data), \`search-index\` (an AI search index), \`assistant-browse\` (an assistant reading the page live while answering).
- **cited** (traffic totals): crawler requests in the \`assistant-browse\` category. It is unrelated to the citation metric above.
- **ai_referral**: a person who followed a link from an AI assistant. **conversions**: AI referral visits that reached a configured conversion path (null without conversion paths).
- **confidence**: \`verified\` = a crawler user agent whose operator publishes a way to verify it; \`reported\` = a documented user agent, a known fingerprint, a machine-readable file fetch, or a referrer.
- **classifiedShare** (added by this server) = requests classified as crawler, AI referral or human / all requests. A low share means many requests could not be classified.
- **Agent readiness score** (0 to 100): from the Is Agentic scanner (is-agentic.com), in essential and recommended tiers plus bonus points. \`scoreLabel\` is its free-text label.

## Reporting windows

- \`days\` is a rolling window ending today; \`from\`/\`to\` is a fixed window of UTC days and replaces \`days\`.
- Without either, \`list_geo_prompt_result_summaries\` and \`get_geo_competitor_share\` cover all stored history. \`get_geo_visibility_overview\` and the windowed sections of \`get_geo_snapshot\` default to 30 days. Pass \`scan_id\` to read a single scan, including older ones, in the overview.
- Without either, these cover the last 30 days: \`get_geo_visibility_timeseries\` and \`get_geo_language_share\` (both take at most 365 days per call), \`get_geo_competitor_detail\`, sentiment, \`get_geo_persona_activity\`, \`get_geo_content_citations\`, \`list_geo_fanouts\`, \`get_geo_prompt_fanouts\`, \`list_cited_source_scores\`, shopping, AI traffic and website analytics. MCP server analytics cover the last 14 days. \`get_geo_traffic_log\` returns the latest events from the last 90 days.
- Content gaps use the latest answers from the last 30 days and take no window. \`get_geo_changes\` compares the two latest scans. In \`get_geo_snapshot\`, \`days\` or \`from\` applies to the visibility, competitor, sentiment and traffic sections only.
- Pass the same \`days\` or \`from\`/\`to\` to every tool when comparing numbers across tools.
`;

export const GEO_REPORTING_GUIDE = `# Notra GEO reporting guide

Which tools answer common GEO questions. Start every project with \`list_projects\`. Definitions: ${GEO_GLOSSARY_URI}.

## Where do we stand?

1. \`get_geo_snapshot\`: one-call diagnosis with recommended next actions (each names the tool and arguments to call).
2. \`list_geo_whats_next\`: everything waiting on a person, ranked.
3. \`list_geo_shelf\` with \`view: "next"\`: the Shelf Space pages (pages AI answers cite) worth working on next, each with its next step, why and first action.

## How visible are we in AI answers?

- Per engine: \`get_geo_visibility_overview\` (mention rate, visibility rate, avgPosition).
- Over time: \`get_geo_visibility_timeseries\`.
- Per language: \`get_geo_language_share\`.
- Only the latest scan: \`list_geo_scans\` for its ID, then \`get_geo_visibility_overview\` and \`list_geo_prompt_result_summaries\` with \`scan_id\`.
- What changed on a day, and whether it lasted: \`get_geo_visibility_day\`.
- What changed since the last scan: \`get_geo_changes\`.

## Why does a prompt win or lose?

1. \`list_geo_prompts\` with \`outcome: "losing"\`: the prompts we lose, the most worth fixing first, each with who wins instead, why, the answers that prove it and the next step. \`outcomeCounts\` says how many we win, lose or can't call yet. Don't report an \`unclear\` prompt as lost.
2. \`get_geo_prompt_result_detail\` with an ID from \`evidence.checkIds\` as \`check_id\` for the full answer, its searches and sources.
3. \`get_geo_prompt_history\` for the same prompt across scans, or \`list_geo_prompt_result_summaries\` for the latest answer per engine.

## What do engines search for behind their answers?

- Across the project: \`list_geo_fanouts\` for the searches engines ran most, which prompts they came from, how often those answers cited or mentioned us and where we rank for each search in Google or Bing. A frequent search we don't rank for is a page worth writing.
- One prompt: \`get_geo_prompt_fanouts\` with the prompt's ID for each engine's searches. Engines with \`availability: "unavailable"\` don't report their searches.

## How do we compare with competitors?

- Share of voice: \`get_geo_competitor_share\` (set \`include_trends\` for daily lines).
- One competitor: \`get_geo_competitor_detail\` with a brand name from the share result.
- Prompts competitors win and we don't: \`list_geo_prompts\` with \`outcome: "losing"\`.

## How do AI answers talk about us?

- Use \`get_geo_sentiment\` for counts and score changes. With the same dates, call \`list_geo_sentiment_evidence\` with \`sentiment: "all"\` for all classified mentions or filter by \`"positive"\`, \`"negative"\` (default) or \`"neutral"\`. Cite each answer's actual sentiment, check ID (\`id\`), engine and date. Use \`get_geo_sentiment_analysis\` for stored themes, not prevalence.

## Which pages do engines rely on, and where should we get listed?

- \`list_cited_source_scores\` with \`class: ["blog_review", "news"]\`, \`opportunity: "outreach_target"\`, \`sort: "opportunity_score"\` for pitchable pages.
- \`list_geo_shelf_sources\` for tracked pages, who is listed on them and open tickets.

## Do we show up in ChatGPT Shopping?

Needs \`shoppingTracking\` on (\`get_geo_settings\`). Read \`triggerRate\` first: it says how often ChatGPT showed products at all.

- Our brand against others: \`get_geo_shopping\` with \`view: "brands"\`.
- Which products appear and who sells them: \`get_geo_shopping\` with \`view: "products"\`.
- Retailer share: \`get_geo_shopping\` with \`view: "merchants"\`.
- Wrong prices or out-of-stock cards: \`get_geo_shopping\` with \`view: "issues"\`.

## What should we write next, and did it work?

1. Choose an unclaimed gap from \`list_geo_content_gaps\`. Use its \`id\` as \`source_id\` and its prompt or query as \`topic\`. Match \`source_kind\` to the list (prompt gaps → gap, Google or Bing queries → search_console, AI searches → ai_search). For a negative answer from \`list_geo_sentiment_evidence\`, use sentiment and the answer's check id.
2. Read an existing brief with \`get_geo_content_brief\`. Otherwise confirm credits before calling \`plan_geo_content_brief\` with \`wait: false\`. Poll \`get_geo_content_brief\` while planning. Confirm separately before starting the billed writer with \`approve_geo_content_brief\`. Check status for completion, since a draft can already have a postId.
3. After publishing use \`get_geo_content_citations\` for first citations and lift. Confirm credits before \`rescan_geo_prompt\` to re-check a tracked prompt.

## Do AI crawlers and assistants visit the site?

- Totals and trend: \`get_geo_traffic_overview\` (filter by \`host\` or \`path\`).
- Top pages: \`list_geo_traffic_pages\`. Raw requests: \`get_geo_traffic_log\`. Journeys: \`list_geo_traffic_journeys\`.
- One post: \`get_post_agent_reach\`. Can agents use the site: \`get_geo_agent_readiness\`.

## Housekeeping

- Pause, resume or delete many prompts: \`bulk_update_geo_prompts\`.
- Buyer conversations: \`list_geo_personas\` and \`get_geo_persona_activity\`; multi-turn prompts: \`list_geo_sequences\`.

## Rules of thumb

- Use the same window on every tool you compare; defaults differ (see the glossary).
- Report the denominator with every rate: checks for visibility, runs for shopping, classified mentions for the sentiment score and shares, all mentions for classificationCoverage.
- Scans, sequence and persona runs, persona generation and content briefs use billed AI credits. Before each one, tell the user what you will run and that it uses credits, and wait for a yes, even when their request already asked for it.
`;

export const GEO_ANALYTICS_SETUP_URI = "notra://geo/analytics-setup";

/**
 * How a coding agent installs Notra tracking end to end. Served as a resource,
 * the setup-analytics skill and the body of the setup-analytics prompt.
 */
export const GEO_ANALYTICS_SETUP_GUIDE = `# Set up Notra analytics

Install Notra tracking in the codebase you are working in, end to end. Notra records three kinds of traffic, each installed separately:

- **Website analytics**: human page views with the notra.js script. It needs only a public web key, which is safe in page HTML.
- **AI traffic**: AI crawlers fetching pages and visits from AI answers, with the server tracker (\`@usenotra/sdk\`) or a log drain. It needs the tracking token.
- **MCP analytics**: requests to the user's own MCP server, with the MCP tracker. It needs the tracking token.

Ask the user which ones they want if they didn't say. Most sites want website analytics and AI traffic.

## 1. Pick the project

Call \`whoami\` to confirm the workspace, then \`list_projects\`. Projects don't list their website, so match each project's \`brandSettingsId\` to the \`websiteUrl\` of the identity from \`list_brand_identities\` when this connection has that tool. Without it, show the user the project names and ask which one is the site in this codebase. Ask as well when more than one could match. Only when the user confirms that none is for this site, ask for its URL and call \`create_project\` with \`analytics_only\` true, a \`name\` and the URL as \`website_url\`. That needs no GEO plan and runs no analysis or scans.

## 2. Get the install instructions

Work out how the site is served: read the package manifest and the framework config. Call \`get_geo_ingest_setup\` with the \`project_id\`, and with \`framework\` when the server runs one of next, nuxt, netlify, tanstack, astro, sveltekit or reactRouter. Then follow the matching prompt in \`agentPrompts\`:

- \`agentPrompts.script\` installs notra.js with the project's web key. It is missing when website analytics isn't enabled for the workspace; tell the user.
- \`agentPrompts.server\` installs the server tracker for the framework. It checks how live requests are served first and falls back to a log drain for static hosting.
- \`agentPrompts.cloudflare\` sets up a Cloudflare Logpush job, for sites proxied through Cloudflare.
- \`agentPrompts.mcp.http\` or \`agentPrompts.mcp.stdio\` adds the MCP tracker, by the server's transport.

Each prompt links its guide in \`docs\`. Change only what the prompt asks for, and keep the user's code style. Where a prompt says to ask the user for the value of \`NOTRA_GEO_TOKEN\`, follow step 3 instead.

## 3. Add the tracking token

The server tracker, log drains and the MCP tracker read the token from \`NOTRA_GEO_TOKEN\`. notra.js doesn't need it. The token is a write credential, so the Notra MCP server never returns it and you must never print, log, commit or hardcode it, or ask the user to paste it into the chat.

Call \`request_geo_tracking_token\` with the \`project_id\` and the env file the code reads as \`env_file\`, such as \`.env.local\`. It shows the user a link to the project's Tracking settings, and its returned \`command\` writes the token to the env file without printing it, such as \`npx -y notra@latest geo traffic token --org <slug> --project <projectId> --save-env <file>\`. Run the returned command from the repository root when you can run shell commands and the notra CLI is signed in; otherwise give the user the link and the command. Check that the env file is ignored by git. Then remind the user to add \`NOTRA_GEO_TOKEN\` at their hosting provider too.

## 4. Deploy and check

Events only count on the project's domains, and notra.js doesn't run on localhost, so the user has to deploy first. Then call \`get_geo_tracking_status\`:

- \`web.detected\` turns true after the first notra.js page view. Ask the user to open the deployed site once.
- \`agent.detected\` turns true after the first AI crawler request. Crawlers visit on their own schedule, so it can take hours on a quiet site even when the install is correct. Say so instead of treating it as a failure.
- \`mcp.detected\` turns true after the MCP server's first reported request. Events arrive in batches every few minutes.
- \`rejectedHosts\` lists hosts whose events arrived with this project's token or key but were dropped because the host isn't tracked. If a host belongs to the site, such as a second domain, confirm with the user and call \`add_geo_tracked_domain\`. A project created with \`analytics_only\` can't store extra domains yet; tell the user to set up GEO tracking first.

## 5. Wrap up

Tell the user what you installed, which files changed, what is still waiting for its first event, and where to read the numbers: \`get_geo_web_analytics\` for website analytics, \`get_geo_traffic_overview\` for AI traffic and \`get_geo_mcp_analytics\` for MCP analytics.
`;
