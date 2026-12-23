import { world } from "./fixtures.mjs";

const { PROJECT_ID, OWN, checks, shelf, prompts, promptGaps, posts, citations, scores, activity } = world;
const project = `Use project_id ${PROJECT_ID}.`;
const count = (list, key) =>
  list.reduce((totals, row) => totals.set(key(row), (totals.get(key(row)) ?? 0) + 1), new Map());

const chatgpt = checks.filter(({ engine }) => engine === "openai/chatgpt");
const priced = checks[21];
const ownRetrieved = chatgpt.find(({ retrievedSources }) => retrievedSources.some(({ owned }) => owned));
const plain = chatgpt.find(({ retrievedSources }) => !retrievedSources.some(({ owned }) => owned));
const single = chatgpt
  .flatMap((check) => check.retrievedSources.map((source) => ({ check, source })))
  .find(
    ({ check, source }) =>
      !source.owned && check.retrievedSources.filter(({ domain }) => domain === source.domain).length === 1,
  );
const picked = checks.filter(({ engine, mentioned }) => engine === "google/gemini" && mentioned);
const rival = shelf
  .slice(0, 20)
  .flatMap(({ placements }) => placements.filter((row) => row.competitorId && row.status === "present"))[0].brandName;
const cited = citations.filter(({ promptId, engine }) => promptId === prompts[2].id && engine === "google/gemini");
const outreach = scores
  .filter(({ opportunity }) => opportunity === "outreach_target")
  .sort((a, b) => b.opportunityScore - a.opportunityScore);
const drafts = posts.filter(({ status }) => status === "draft");

/** expect: a string has to appear in the final JSON answer; an array has to match as a set; a number has to be equal. */
export const questions = [
  {
    id: "detail-price",
    tool: "get_geo_prompt_result_detail",
    ask: `${project} In the answer with check_id ${priced.checkId}, which brand is listed first and what is its starting price per month in dollars? Answer {"brand": string, "price": number}.`,
    expect: { brand: priced.competitors[0], price: Number(priced.answer.match(/start at \$(\d+)/)[1]) },
  },
  {
    id: "detail-own-retrieved",
    tool: "get_geo_prompt_result_detail",
    ask: `${project} For check_id ${ownRetrieved.checkId}: did the engine read a page of ours (${OWN.domain}) without citing it, and which URL? Answer {"read": boolean, "url": string or null}.`,
    expect: { read: true, url: ownRetrieved.retrievedSources.find(({ owned }) => owned).url },
  },
  {
    id: "detail-retrieved-domains",
    tool: "get_geo_prompt_result_detail",
    ask: `${project} For check_id ${plain.checkId}: how many pages did the engine read but not cite, and how many of those are on ${plain.retrievedSources[0].domain}? Answer {"total": number, "on_domain": number}.`,
    expect: {
      total: plain.retrievedSources.length,
      on_domain: plain.retrievedSources.filter(({ domain }) => domain === plain.retrievedSources[0].domain).length,
    },
  },
  {
    id: "detail-other-page",
    tool: "get_geo_prompt_result_detail",
    ask: `${project} For check_id ${single.check.checkId}: the engine read one page on ${single.source.domain} without citing it. Which URL? Answer {"url": string}.`,
    expect: { url: single.source.url },
  },
  {
    id: "detail-all-retrieved",
    tool: "get_geo_prompt_result_detail",
    ask: `${project} For check_id ${ownRetrieved.checkId}: list the URL of every page the engine read but did not cite. Answer {"urls": string[]}.`,
    expect: { urls: ownRetrieved.retrievedSources.map(({ url }) => url) },
  },
  {
    id: "detail-cited",
    tool: "get_geo_prompt_result_detail",
    ask: `${project} How many sources did the answer with check_id ${checks[34].checkId} cite, and why did we lose it (lossReason)? Answer {"cited": number, "loss_reason": string}.`,
    expect: { cited: checks[34].sources.length, loss_reason: checks[34].lossReason },
  },
  {
    id: "summaries-mentioned",
    tool: "list_geo_prompt_result_summaries",
    ask: `${project} In how many of the latest google/gemini answers is our brand mentioned, and what downside do they name? Answer {"count": number, "downside": string}.`,
    expect: { count: picked.length, downside: "basic reports" },
  },
  {
    id: "summaries-loss",
    tool: "list_geo_prompt_result_summaries",
    ask: `${project} Among the latest openai/chatgpt answers, how many have the loss reason no_recommendation? Answer {"count": number}.`,
    expect: { count: chatgpt.filter(({ lossReason }) => lossReason === "no_recommendation").length },
  },
  {
    id: "prompts-disabled",
    tool: "list_geo_prompts",
    ask: `${project} How many tracked prompts are there in total, and how many of them are disabled? Answer {"total": number, "disabled": number}.`,
    expect: { total: prompts.length, disabled: prompts.filter(({ enabled }) => !enabled).length },
  },
  {
    id: "prompts-product",
    tool: "list_geo_prompts",
    ask: `${project} How many tracked prompts belong to the product "Tidewell Orders"? Answer {"count": number}.`,
    expect: { count: prompts.filter(({ product }) => product.name === "Tidewell Orders").length },
  },
  {
    id: "shelf-rival",
    tool: "list_geo_shelf_sources",
    ask: `${project} Look at the 20 most recently updated shelf sources (list_geo_shelf_sources). On how many is ${rival} present while we (${OWN.name}) are absent? Answer {"count": number}.`,
    expect: {
      count: shelf
        .slice(0, 20)
        .filter(
          ({ placements }) =>
            placements[0].status === "absent" &&
            placements.some(({ brandName, status }) => brandName === rival && status === "present"),
        ).length,
    },
  },
  {
    id: "shelf-own",
    tool: "list_geo_shelf_sources",
    ask: `${project} Across all shelf sources (list_geo_shelf_sources), on how many pages is our own brand present, and on how many is it unknown? Answer {"present": number, "unknown": number}.`,
    expect: {
      present: shelf.filter(({ placements }) => placements[0].status === "present").length,
      unknown: shelf.filter(({ placements }) => placements[0].status === "unknown").length,
    },
  },
  {
    id: "gaps-top",
    tool: "list_geo_content_gaps",
    ask: `${project} Which prompt gap has the highest opportunity, and what does Notra recommend doing about it (action)? Answer {"prompt_id": string, "action": string}.`,
    expect: { prompt_id: promptGaps[0].id, action: promptGaps[0].recommendation.action },
  },
  {
    id: "post-percent",
    tool: "get_post",
    ask: `In the post with id ${posts[7].id}: how many shops were in the survey it mentions, and how many second-level headings does the post have? Answer {"shops": number, "headings": number}.`,
    expect: {
      shops: Number(posts[7].markdown.match(/survey of (\d+)/)[1]),
      headings: posts[7].markdown.match(/^## /gm).length,
    },
  },
  {
    id: "posts-drafts",
    tool: "list_posts",
    ask: `How many draft posts are there, and what is the id of the oldest draft by creation date? Answer {"count": number, "oldest_id": string}.`,
    expect: { count: drafts.length, oldest_id: drafts.at(-1).id },
  },
  {
    id: "citations-prompt",
    tool: "export_geo_citations",
    ask: `${project} Use export_geo_citations. Which domains did google/gemini cite for the prompt with id ${prompts[2].id}? Answer {"domains": string[]} without repeats.`,
    expect: { domains: [...new Set(cited.map(({ domain }) => domain))] },
  },
  {
    id: "citations-own",
    tool: "export_geo_citations",
    ask: `${project} Use export_geo_citations for engine google/gemini. How many cited URLs are on our own domain (owned), out of how many cited URLs in total? Answer {"owned": number, "total": number}.`,
    expect: {
      owned: citations.filter(({ engine, owned }) => engine === "google/gemini" && owned).length,
      total: count(citations, ({ engine }) => engine).get("google/gemini"),
    },
  },
  {
    id: "scores-outreach",
    tool: "list_cited_source_scores",
    ask: `${project} Among cited domains with the opportunity outreach_target, which has the highest opportunity score, and what is the URL of its most cited page? Answer {"domain": string, "url": string}.`,
    expect: { domain: outreach[0].domain, url: outreach[0].topUrls[0].url },
  },
  {
    id: "scores-pages",
    tool: "list_cited_source_scores",
    ask: `${project} For the domain ${outreach[0].domain} in the cited source scores, list the URLs of its three most cited pages. Answer {"urls": string[]}.`,
    expect: { urls: outreach[0].topUrls.slice(0, 3).map(({ url }) => url) },
  },
  {
    id: "github-flag",
    tool: "list_github_activity",
    ask: `Repository integration_id int-shop, last 7 days: behind which flag did pull request ${activity[12].ref} ship, and how many merged pull requests have the label customer-report? Answer {"flag": string, "customer_reports": number}.`,
    expect: {
      flag: activity[12].body.match(/behind the (\S+) flag/)[1],
      customer_reports: activity.filter(({ labels }) => labels.includes("customer-report")).length,
    },
  },
];

const same = (actual, expected) => {
  if (Array.isArray(expected)) {
    return Array.isArray(actual) && [...new Set(actual)].sort().join("\n") === [...expected].sort().join("\n");
  }
  if (typeof expected === "string") return String(actual).trim().toLowerCase() === expected.toLowerCase();
  return actual === expected;
};

/** Reads the last JSON object in the reply, so words around it do not count against a model. */
export function grade(reply, expect) {
  for (let start = reply.lastIndexOf("{"); start >= 0; start = reply.lastIndexOf("{", start - 1)) {
    try {
      const answer = JSON.parse(reply.slice(start, reply.lastIndexOf("}") + 1));
      return Object.entries(expect).every(([key, value]) => same(answer[key], value));
    } catch {
      if (start === 0) break;
    }
  }
  return false;
}
