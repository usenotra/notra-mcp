/** A made-up workspace, the same on every run. Sizes follow real answers; every name, page and number is invented. */

let seed = 734;
const random = () => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
};
const int = (min, max) => min + Math.floor(random() * (max - min + 1));
const pick = (list) => list[int(0, list.length - 1)];
const some = (list, count) =>
  [...list]
    .map((value) => [random(), value])
    .sort((a, b) => a[0] - b[0])
    .slice(0, count)
    .map(([, value]) => value);
const uuid = () => "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replaceAll("x", () => Math.floor(random() * 16).toString(16));
const at = (day, minute = 0) => new Date(Date.UTC(2026, 10, day, 9, minute, 7, 412)).toISOString();

const PROJECT_ID = "project-tidewell";
const organization = {
  id: "org-tidewell",
  slug: "tidewell",
  name: "Tidewell",
  logo: "https://cdn.tidewell.example/organization/org-tidewell/logo/tidewell-mark.png",
  category: "saas",
};
const OWN = { name: "Tidewell", domain: "tidewell.example" };
const COMPETITORS = [
  "Brackenly",
  "Corvane",
  "Duskfield",
  "Emberlot",
  "Fennick",
  "Gristmill",
  "Hollowpine",
  "Inkerly",
  "Juniperio",
  "Kestrelo",
  "Lanternix",
  "Mossgate",
].map((name) => ({ id: uuid(), name, domain: `${name.toLowerCase()}.example` }));
const ENGINES = ["anthropic/claude-haiku-5.5", "google/ai-overview", "google/gemini", "openai/chatgpt"];
const SITES = [
  "stockroomweekly.example",
  "opsledger.example",
  "shelfwise.example",
  "retailstack.example",
  "warehouseforum.example",
  "merchantdesk.example",
  "toolpicker.example",
  "smallshopnews.example",
];

const TOPICS = [
  "track stock across three warehouses",
  "forecast demand for seasonal products",
  "sync inventory between an online shop and a store",
  "count stock with a phone instead of a scanner",
  "reorder automatically when stock runs low",
  "handle returns without losing track of stock",
  "track batches and expiry dates for food",
  "manage consignment stock at partner shops",
  "connect a warehouse to an accounting tool",
  "print barcode labels in bulk",
  "plan purchase orders in several currencies",
  "see which products lose money after shipping",
  "move off spreadsheets for stock control",
  "manage kits and bundles made of many parts",
  "let suppliers see what has to be restocked",
  "keep stock right during a flash sale",
];

const products = [
  { id: uuid(), name: "Tidewell Stock", niche: "Inventory tracking for shops with several warehouses", position: 0 },
  {
    id: uuid(),
    name: "Tidewell Orders",
    niche: "Purchase orders and supplier planning for growing shops",
    position: 1,
  },
];
const prompts = Array.from({ length: 44 }, (_, index) => {
  const topic = TOPICS[index % TOPICS.length];
  const form = ["What is the best software to", "Which tools help a small team to", "How do I"][Math.floor(index / 16)];
  const product = products[index % 5 === 0 ? 1 : 0];
  return {
    id: uuid(),
    prompt: `${form} ${topic}? We run a shop with ${12 + index} employees and want something that is quick to set up.`,
    enabled: index % 7 !== 3,
    source: index < 30 ? "custom" : "auto",
    createdAt: index < 30 ? at(1 + (index % 20)) : null,
    productId: product.id,
    intent: pick(["list", "how_to", "comparison"]),
    wording: null,
    branded: false,
    scored: true,
    unscoredReason: null,
    product,
    tags: [],
  };
});

const page = (site, topic, index) => ({
  url: `https://www.${site}/guides/2026/${topic.replaceAll(" ", "-")}-${index}?utm_source=openai`,
  domain: site,
  title: `${int(7, 19)} tools to ${topic}, tested by our team in 2026 | ${site.split(".")[0]}`,
});

const checks = prompts.slice(0, 32).flatMap((prompt, index) =>
  ENGINES.map((engine, engineIndex) => {
    const mentioned = (index + engineIndex) % 4 === 0;
    const rivals = some(COMPETITORS, int(3, 6)).map(({ name }) => name);
    const topic = TOPICS[index % TOPICS.length];
    const sources = Array.from({ length: int(4, 8) }, (_, rank) => page(pick(SITES), topic, index * 10 + rank));
    if (index % 8 === 2) sources.push({ ...page(OWN.domain, topic, index), title: `How to ${topic} with Tidewell` });
    const retrieved =
      engine === "openai/chatgpt"
        ? Array.from({ length: 20 }, (_, rank) => ({ ...page(pick(SITES), pick(TOPICS), 500 + rank), owned: false }))
        : [];
    if (engine === "openai/chatgpt" && index % 3 === 1) {
      retrieved[int(6, 17)] = {
        ...page(OWN.domain, topic, 900 + index),
        title: `Tidewell guide: ${topic}`,
        owned: true,
      };
    }
    const price = 19 + ((index * 7 + engineIndex * 13) % 60);
    const answer = [
      `To ${topic}, look for three things: a live count per location, alerts before stock runs out, and an import that takes minutes.`,
      ...rivals.map(
        (name, rank) =>
          `### ${rank + 1}. ${name}\n\n**${name}** suits teams that ${pick(TOPICS)}. Plans start at $${rank === 0 ? price : 20 + int(1, 70)} per month. Its weak spot is ${pick(["reporting", "the mobile app", "support hours", "import speed", "multi-currency orders"])}, which several reviewers bring up. Expect ${int(2, 14)} days to set it up, including the first full count.\n\n- Works with ${int(8, 60)} shop systems\n- Free trial of ${int(7, 30)} days\n- Rated ${(3.6 + random()).toFixed(1)} out of 5 by its users`,
      ),
      mentioned
        ? `**Tidewell** is also worth a look if you have several warehouses, though its reports are basic.`
        : `If you only have one location, a spreadsheet can still be enough for the first year.`,
      `## How to choose\n\nWrite down how many locations, products and people you have. Try two of these with your real product list for a week, then compare how many counts were wrong. ${"Most teams underestimate how long the first count takes, so plan it for a quiet day. ".repeat(3)}`,
    ].join("\n\n");
    const lossReason = mentioned
      ? index % 2
        ? "named_not_picked"
        : null
      : index % 9 === 5
        ? "no_recommendation"
        : "not_mentioned";
    return {
      checkId: uuid(),
      scanId: "scan-november",
      promptId: prompt.id,
      engine,
      prompt: prompt.prompt,
      mentioned,
      ownedSourceCited: sources.some(({ domain }) => domain === OWN.domain),
      position: mentioned ? rivals.length + 1 : null,
      sentiment: mentioned ? "neutral" : null,
      competitors: rivals,
      recommended: lossReason === "no_recommendation" ? [] : rivals.slice(0, 3),
      lossReason,
      downside: mentioned ? "basic reports" : null,
      lastCheckedAt: at(24 - (index % 4), engineIndex),
      answer,
      excerpt: answer.slice(0, 300),
      searchQueries: [`${topic} software 2026`, `best tools to ${topic} small business reviews`],
      sources,
      retrievedSources: retrieved,
      surfaces:
        engine === "openai/chatgpt"
          ? {
              provider: "olostep",
              model: "auto",
              webSearched: true,
              ads: [],
              products: [],
              shoppingCards: null,
              relatedQueries: [],
            }
          : null,
    };
  }),
);

const shelf = Array.from({ length: 36 }, (_, index) => {
  const own = index % 9 === 4 ? "present" : index % 6 === 5 ? "unknown" : "absent";
  const checkedAt = at(20 - (index % 5), index);
  const placement = (brand, status) => ({
    competitorId: brand.id ?? null,
    brandName: brand.name,
    brandDomain: brand.domain,
    status,
    position: status === "present" ? int(1, 12) : null,
    hasLink: status === "present" && random() > 0.4,
    evidence: "fetch",
    excerpt: status === "present" ? `${brand.name} is one of the tools we tried for this guide.` : null,
    checkedAt,
  });
  const listed = new Set(index % 2 ? [] : some(COMPETITORS, int(1, 3)));
  const topic = TOPICS[index % TOPICS.length];
  return {
    id: uuid(),
    ...page(SITES[index % SITES.length], topic, 100 + index),
    kind: index % 2 ? "other" : "listicle",
    ownership: "third_party",
    origin: "scan",
    fetchStatus: own === "unknown" ? "blocked" : "ok",
    lastFetchedAt: own === "unknown" ? null : checkedAt,
    citations: {
      windowCount: int(1, 60),
      totalCount: int(61, 300),
      promptCount: int(1, 12),
      engines: some(ENGINES, int(1, 4)).sort(),
      firstCitedAt: at(1, index),
      lastCitedAt: at(23, index),
    },
    placements: [
      placement(OWN, own),
      ...(own === "unknown"
        ? []
        : COMPETITORS.map((brand) => placement(brand, listed.has(brand) ? "present" : "absent"))),
    ],
    opportunity: null,
    createdByUserId: null,
    createdAt: at(1, index),
    updatedAt: at(24, 59 - index),
  };
});

const target = (title, url = null) => ({
  id: uuid(),
  url,
  kind: url ? "page" : "post",
  draft: !url,
  score: random(),
  title,
});
const recommendation = (index, topic) => ({
  action: ["create", "update", "ignore"][index % 3],
  reason: [
    "No page covers this question yet; a new one can own it.",
    "A page about this exists already; extend it instead of writing a second one.",
    "Too few people ask this so far to justify a page.",
  ][index % 3],
  targets:
    index % 3 === 2
      ? []
      : [target(`How to ${topic}`, index % 3 ? `https://${OWN.domain}/blog/${topic.replaceAll(" ", "-")}` : null)],
});
const promptGaps = prompts.slice(0, 18).map((prompt, index) => ({
  id: prompt.id,
  won: false,
  brief: null,
  title: null,
  intent: prompt.intent,
  prompt: prompt.prompt,
  engines: ENGINES,
  competitors: some(COMPETITORS, 7).map(({ name }) => name),
  opportunity: 96 - index * 4,
  siteSearches: [],
  searchQueries: [`${TOPICS[index % 16]} software 2026`, `best way to ${TOPICS[index % 16]} for a small team`],
  engineCoverage: 4,
  ownMentionRate: 0,
  recommendation: recommendation(index, TOPICS[index % 16]),
  ownSiteSearched: false,
  mentionedEngines: [],
  discoveredCompetitors: ["Nettlebay", "Oakline", "Pebblework"],
  claim: null,
  verification: null,
}));
const searchGaps = TOPICS.slice(0, 9).map((topic, index) => ({
  id: uuid(),
  brief: null,
  title: `How to ${topic}`,
  clicks: index,
  engine: index % 4 === 3 ? "bing" : "google",
  prompt: `How can a small shop ${topic} without hiring someone?`,
  queries: [
    {
      page: `https://${OWN.domain}/blog/${index}`,
      query: topic,
      clicks: index,
      position: 8.4,
      impressions: 900 - index * 70,
    },
  ],
  position: 8.4,
  impressions: 900 - index * 70,
  recommendation: recommendation(index + 1, topic),
  claim: null,
  verification: null,
}));
const aiSearchGaps = TOPICS.map((topic, index) => ({
  id: `${topic} 2026`,
  brief: null,
  query: `${topic} tools compared 2026`,
  engines: some(ENGINES, 2),
  prompts: [prompts[index].prompt],
  searches: 40 - index * 2,
  variants: [`best tools to ${topic}`],
  promptIds: [prompts[index].id],
  competitors: some(COMPETITORS, 6).map(({ name }) => name),
  opportunity: 90 - index * 3,
  ownMentionRate: 0,
  recommendation: recommendation(index, topic),
  discoveredCompetitors: ["Nettlebay", "Oakline", "Quillhaven", "Ravelstone"],
  claim: null,
  verification: null,
}));

const posts = TOPICS.concat(TOPICS.slice(0, 8)).map((topic, index) => {
  const sections = ["What goes wrong", "What to set up first", "A week by week plan", "What it costs"].slice(
    0,
    3 + (index % 2),
  );
  const paragraph = `Shops that ${topic} well do the boring part first: one list of products, one owner and one count that everybody trusts. In our survey of ${200 + index * 3} shops, ${30 + index} percent skipped that and had to start again within a year.`;
  const blocks = sections.map((heading) => [heading, Array.from({ length: 4 }, () => paragraph)]);
  const published = index % 3 !== 0;
  return {
    id: `post-${uuid().slice(0, 12)}`,
    title: `How to ${topic}${index >= 16 ? " (updated)" : ""}`,
    slug: `${topic.replaceAll(" ", "-")}-${index}`,
    projectId: null,
    content: blocks
      .map(([heading, body]) => `<h2>${heading}</h2>\n${body.map((text) => `<p>${text}</p>`).join("\n")}`)
      .join("\n"),
    htmlUrl: null,
    markdown: blocks.map(([heading, body]) => `## ${heading}\n\n${body.join("\n\n")}`).join("\n\n"),
    rawHtml: null,
    recommendations: null,
    contentType: index % 5 === 4 ? "changelog" : "blog_post",
    sourceMetadata: null,
    metadata: null,
    status: published ? "published" : "draft",
    createdAt: at(24 - index, index),
    publishedAt: published ? at(24 - index, 30) : null,
    updatedAt: at(24 - index, 45),
    site: null,
  };
});

const citations = checks.flatMap((check) =>
  check.sources.map((source, index) => ({
    checkId: check.checkId,
    scanId: check.scanId,
    capturedAt: check.lastCheckedAt,
    updatedAt: check.lastCheckedAt,
    date: check.lastCheckedAt.slice(0, 10),
    engine: check.engine,
    language: "English",
    promptId: check.promptId,
    promptKind: "prompt",
    prompt: check.prompt,
    rank: index + 1,
    ...source,
    owned: source.domain === OWN.domain,
    mentioned: check.mentioned,
    lossReason: check.lossReason,
  })),
);

const scores = SITES.concat(
  SITES.map((site) => `blog.${site}`),
  SITES.map((site) => `community.${site}`),
).map((domain, index) => {
  const community = domain.startsWith("community.");
  const facts = (offset) => ({
    score: Number((97 - index * 2 - offset * 1.5).toFixed(1)),
    citations: 400 - index * 15 - offset * 4,
    previousCitations: 200 - index * 7 - offset * 2,
    trend: "rising",
    promptCount: Math.max(1, 30 - index - offset),
    engines: some(ENGINES, 3).sort(),
    firstCitedAt: at(1, index),
    lastCitedAt: at(23, index),
    brandState: index % 4 === 1 ? "present" : "absent",
    competitorsPresent: community ? [] : some(COMPETITORS, 2).map(({ name }) => name),
    opportunity: community ? "community" : index % 4 === 1 ? "ignore" : "outreach_target",
    opportunityScore: 40 + ((index * 17) % 53) - offset,
  });
  return {
    domain,
    sourceClass: community ? "ugc" : index % 2 ? "news" : "blog_review",
    ...facts(0),
    urlCount: 12,
    angle: community ? null : "Pitch a test account to the author of the guide.",
    topUrls: Array.from({ length: 12 }, (_, offset) => {
      const { url, title } = page(domain, TOPICS[(index + offset) % 16], 300 + offset);
      return { url, title, ...facts(offset + 1), fetchedAt: at(20, index), evaluatedAt: at(21, index) };
    }),
  };
});

const activity = TOPICS.map((topic, index) => ({
  ref: String(410 - index),
  title: `${index % 3 ? "feat" : "fix"}: ${topic}`,
  body: `Shops asked for a way to ${topic}. This adds it behind the ${["harbor", "lagoon", "estuary", "delta"][index % 4]}-${index} flag. ${"It covers the shop, the phone app and the import, and keeps old settings as they are. ".repeat(6)}`,
  labels: index % 3 ? ["feature"] : ["bug", "customer-report"],
  author: pick(["mira-okafor", "teo-lindqvist", "ana-ferro"]),
  url: `https://github.example/tidewell/shop/pull/${410 - index}`,
  occurredAt: at(24 - Math.floor(index / 3), index),
}));

const PATH = `/v1/projects/${PROJECT_ID}/geo`;
const slice = (rows, start, limit) => ({ rows: rows.slice(start, start + limit), more: start + limit < rows.length });

function respond(path, query) {
  const number = (name, fallback) => Number(query.get(name) ?? fallback);
  const list = (name) =>
    query
      .getAll(name)
      .flatMap((value) => value.split(","))
      .filter(Boolean);

  // tools/list asks for this first, to check the key.
  if (path === "/v1/me/workspaces") return { workspaces: [organization] };
  if (path === "/v1/projects") {
    return {
      projects: [
        {
          id: PROJECT_ID,
          name: "Tidewell",
          isPitch: false,
          brandSettingsId: "brand-tidewell",
          projectType: "business",
          pitchEndsAt: null,
          createdAt: at(1),
        },
      ],
    };
  }
  if (path === "/v1/posts") {
    const status = list("status");
    const type = list("contentType");
    const limit = number("limit", 10);
    const current = number("page", 1);
    const rows = posts.filter(
      (post) => (!status.length || status.includes(post.status)) && (!type.length || type.includes(post.contentType)),
    );
    if (query.get("sort") === "asc") rows.reverse();
    const totalPages = Math.ceil(rows.length / limit);
    return {
      posts: rows.slice((current - 1) * limit, current * limit),
      pagination: {
        limit,
        currentPage: current,
        nextPage: current < totalPages ? current + 1 : null,
        previousPage: current > 1 ? current - 1 : null,
        totalPages,
        totalItems: rows.length,
      },
    };
  }
  if (path.startsWith("/v1/posts/")) {
    const post = posts.find(({ id }) => id === decodeURIComponent(path.slice("/v1/posts/".length)));
    return post && { post, githubSync: null };
  }
  if (path.startsWith("/v1/integrations/github/")) {
    const search = query.get("search")?.toLowerCase();
    const items = activity.filter((item) => !search || JSON.stringify(item).toLowerCase().includes(search));
    return {
      integration: {
        id: "int-shop",
        displayName: "tidewell/shop",
        owner: "tidewell",
        repo: "shop",
        defaultBranch: "main",
      },
      type: query.get("type") ?? "pull_requests",
      since: at(17),
      until: at(24),
      items: items.map((item) => ({
        ...item,
        body: query.get("detail") === "full" ? item.body : `${item.body.slice(0, 279)}…`,
      })),
      pagination: { page: 1, nextPage: null },
    };
  }
  if (path === `${PATH}/prompts`) return { configured: true, prompts };
  if (path === `${PATH}/gaps`) return { promptGaps, searchGaps, aiSearchGaps, hasScanData: true, snapshotReady: true };
  if (path === `${PATH}/visibility/prompt-results/summaries`) {
    const mentioned = query.get("mentioned");
    const text = query.get("query")?.toLowerCase();
    const start = number("cursor", 0);
    const limit = number("limit", 20);
    const rows = checks.filter(
      (check) =>
        (!query.get("engine") || check.engine === query.get("engine")) &&
        (mentioned === null || String(check.mentioned) === mentioned) &&
        (!text || check.prompt.toLowerCase().includes(text)),
    );
    const result = slice(rows, start, limit);
    return {
      configured: true,
      results: result.rows.map(
        ({
          answer: _answer,
          excerpt,
          sources,
          searchQueries: _queries,
          retrievedSources: _retrieved,
          surfaces: _surfaces,
          ...row
        }) => ({
          ...row,
          answerExcerpt: excerpt,
          sourceDomains: [...new Set(sources.map(({ domain }) => domain))].slice(0, 10),
        }),
      ),
      nextCursor: result.more ? String(start + limit) : null,
    };
  }
  if (path.startsWith(`${PATH}/visibility/prompt-results/`)) {
    const check = checks.find(({ checkId }) => path.endsWith(checkId));
    if (!check) return undefined;
    const { checkId: _checkId, scanId: _scanId, ...row } = check;
    return {
      result: {
        ...row,
        finishReason: null,
        promptTokens: null,
        outputTokens: null,
        reasoningTokens: null,
        truncated: null,
      },
    };
  }
  if (path === `${PATH}/citations`) {
    const engines = list("engine");
    const ids = list("promptId");
    const start = number("cursor", 0);
    const limit = number("limit", 50);
    const since = query.get("since");
    const until = query.get("until");
    const rows = citations.filter(
      (row) =>
        (!engines.length || engines.includes(row.engine)) &&
        (!ids.length || ids.includes(row.promptId)) &&
        (!since || row.capturedAt >= since) &&
        (!until || row.capturedAt < (until.length === 10 ? `${until}T24` : until)),
    );
    const result = slice(rows, start, limit);
    return { citations: result.rows, nextCursor: result.more ? String(start + limit) : null };
  }
  if (path === `${PATH}/shelf-sources`) {
    const start = number("offset", 0);
    const limit = number("limit", 10);
    const result = slice(shelf, start, limit);
    return { sources: result.rows, nextOffset: result.more ? start + limit : null };
  }
  if (path === `${PATH}/shelf-sources/scores`) {
    const classes = list("class");
    const opportunity = query.get("opportunity");
    const key =
      { opportunity_score: "opportunityScore", citations: "citations", prompts: "promptCount" }[query.get("sort")] ??
      "score";
    const rows = scores
      .filter(
        (row) =>
          (!classes.length || classes.includes(row.sourceClass)) && (!opportunity || row.opportunity === opportunity),
      )
      .sort((a, b) => b[key] - a[key])
      .map((row) => ({ ...row, topUrls: row.topUrls.slice(0, number("urlLimit", 3)) }));
    return {
      from: "2026-11-01",
      to: "2026-11-24",
      trackedEngines: ENGINES,
      sources: rows.slice(0, number("limit", 50)),
      hints: [],
    };
  }
  return undefined;
}

/** Stands in for the Notra API: read only, and anything unknown is a 404. */
export async function fakeFetch(input, init) {
  const url = new URL(typeof input === "string" || input instanceof URL ? input : input.url);
  const data = (init?.method ?? "GET") === "GET" ? respond(url.pathname, url.searchParams) : undefined;
  return data ? Response.json({ ...data, organization }) : Response.json({ error: "Not found" }, { status: 404 });
}

export const world = {
  PROJECT_ID,
  OWN,
  COMPETITORS,
  prompts,
  checks,
  shelf,
  promptGaps,
  posts,
  citations,
  scores,
  activity,
};
