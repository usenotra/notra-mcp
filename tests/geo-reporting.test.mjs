import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { createInterface } from "node:readline";
import { after, before, test } from "node:test";
import { geoSnapshotOutputSchema } from "../build/schemas/geo-diagnostics.js";

let api, mcp, endpoint;
const apiRequests = [];
const shelfBodies = [];

function shelfEntry(id) {
  return {
    id,
    url: "https://example.com/best-tools",
    domain: "example.com",
    title: "Best tools",
    kind: "listicle",
    ownership: "third_party",
    origin: "scan",
    readStatus: "ok",
    nextStep: {
      kind: "get_listed",
      actionable: true,
      priority: 290,
      why: "Lists Other, not Example.",
      suggestedAction: "Pitch the editor to add Example.",
    },
    evidence: {
      citations30d: 9,
      citationsTotal: 14,
      promptCount: 5,
      prompts: [],
      engines: ["openai"],
      lastCitedAt: day,
    },
    onPage: [
      {
        competitorId: null,
        name: "Example",
        domain: "example.com",
        isYou: true,
        status: "absent",
        position: null,
        hasLink: false,
        excerpt: null,
        checkedBy: "fetch",
      },
    ],
    competitorsListed: ["Other"],
    contacts: [],
    ticket: null,
    outreach: null,
    dashboardUrl: "https://app.usenotra.com/example/geo/shelf-space?q=example.com",
    updatedAt: day,
  };
}
const day = "2026-11-01";
const points = [
  ["crawler", 2],
  ["ai_referral", 1],
  ["human", 2],
  ["unknown", 15],
].map(([visitorType, visits]) => ({ day, visitorType, visits, source: visitorType }));
const totals = Object.fromEntries(
  ["requests", "toolCalls", "errors", "sessions", "users", "p95Ms", "toolErrors", "toolSessions", "toolP95Ms"].flatMap(
    (key) => [
      [key, 0],
      [`previous${key[0].toUpperCase()}${key.slice(1)}`, 0],
    ],
  ),
);

before(
  async () => {
    api = createServer(async (req, res) => {
      if (req.method === "GET" && req.url === "/v1/me/workspaces") return res.writeHead(200).end("{}");
      const requestUrl = new URL(req.url, "http://localhost");
      const path = requestUrl.pathname;
      apiRequests.push(requestUrl);
      const slug = req.headers["x-notra-organization-id"];
      const organization = { id: `org_${slug}`, slug, name: slug, logo: null, category: null };
      const configured = !path.includes("/disabled/");
      const active = path.includes("/active/");
      let data;
      if (path.endsWith("/settings")) {
        const settings = {
          id: "settings-id",
          organizationId: organization.id,
          projectId: "active",
          companyName: "Example",
          aliases: [],
          conversionPaths: [],
          domains: ["example.com"],
          competitors: ["Other", "Scrunch"],
          languages: ["English"],
          promptLanguage: "English",
          engines: ["google/ai-overview"],
          enforceZdr: false,
          nonZdrApprovedEngines: [],
          trackWithoutSearch: false,
          shoppingTracking: false,
          pausedAutoPromptIds: [],
          removedAutoPromptIds: [],
          enabled: false,
          scanIntervalHours: 24,
          nextScanAt: null,
          scanStartedAt: null,
          lastScanAt: null,
          isScanning: false,
          rescore: null,
          createdAt: day,
          updatedAt: day,
        };
        if (req.method === "PATCH") {
          const chunks = [];
          for await (const chunk of req) chunks.push(chunk);
          const { domains } = JSON.parse(Buffer.concat(chunks));
          if (domains) {
            settings.domains = [...new Set(domains.map((domain) => domain.replace(/^www\./, "")))];
          }
        }
        data = { configured, organization, settings };
      } else if (path.endsWith("/traffic/journeys")) {
        const samplePaths = Array.from({ length: 300 }, (_, i) => `/guides/integrations/${i}`);
        const journeys = Array.from({ length: 20 }, (_, i) => ({
          journeyId: String(i),
          source: "Example",
          visitorType: "crawler",
          pages: 350,
          distinctPaths: 300,
          firstSeenAt: day,
          lastSeenAt: day,
          entryPath: samplePaths[0],
          samplePaths,
        }));
        data = { configured, organization, journeys };
      } else if (path.endsWith("/traffic/journeys/0")) {
        const events = Array.from({ length: 200 }, (_, i) => ({
          capturedAt: day,
          path: `/guides/${i}`,
          host: "example.com",
          method: "GET",
          referer: "",
          country: "",
          agent: "Example",
          category: "search-index",
        }));
        data = { configured, organization, events };
      } else if (path.endsWith("/traffic/journey-stats")) {
        const daily = Array.from({ length: 30 }, (_, i) => ({
          day: `2026-11-${String(i + 1).padStart(2, "0")}`,
          journeys: 1,
        }));
        const pages = Array.from({ length: 100 }, (_, i) => ({
          path: `/guides/${i}`,
          journeys: 30,
          previousJourneys: 0,
          entries: 1,
          lastSeenAt: day,
          daily,
        }));
        data = { configured, organization, pages, sources: [], totalPages: 100, previousTotalPages: 0 };
      } else if (path.endsWith("/traffic/mcp")) {
        data = {
          configured,
          organization,
          server: null,
          totals: { ...totals, requests: active ? 2 : 0, previousRequests: path.includes("/quiet/") ? 5 : 0 },
          catalog: path.includes("/large/")
            ? {
                listedAt: day,
                unusedTools: Array.from({ length: 200 }, (_, i) => ({
                  name: `tool_${i}`,
                  description: "Example ".repeat(70),
                })),
              }
            : null,
          clients: [],
          daily: [],
          elicitations: [],
          errorRequests: [],
          intents: [],
          methods: [],
          models: [],
          tools: [],
          uiRenders: [],
        };
      } else if (path.endsWith("/traffic/overview")) {
        data = {
          configured,
          organization,
          totals: { crawler: 2, cited: 0, aiReferral: 1, conversions: null },
          sources: [],
          points: active ? points : [],
          previousConversions: null,
        };
      } else if (path.endsWith("/shelf-sources/scores")) {
        const citation = {
          score: 82.4,
          citations: 41,
          previousCitations: null,
          trend: null,
          promptCount: 12,
          engines: ["google/ai-overview", "openai/chatgpt"],
          firstCitedAt: "2026-10-05T10:00:00.000Z",
          lastCitedAt: "2026-10-31T10:00:00.000Z",
          brandState: "absent",
          competitorsPresent: ["Rally"],
          opportunity: "outreach_target",
          opportunityScore: 82.4,
        };
        data = {
          from: "2026-10-03",
          to: day,
          trackedEngines: ["google/ai-overview", "openai/chatgpt"],
          sources: [
            {
              domain: "example-reviews.com",
              sourceClass: "blog_review",
              ...citation,
              urlCount: 1,
              angle: "Get added to the listicle https://example-reviews.com/best that lists Rally",
              topUrls: [
                {
                  url: "https://example-reviews.com/best",
                  title: null,
                  ...citation,
                  fetchedAt: null,
                  evaluatedAt: null,
                },
              ],
            },
          ],
          hints: [{ code: "no_competitors_tracked", message: "Add competitors." }],
          organization,
        };
      } else if (path.endsWith("/shelf-sources/platforms")) {
        const entry = {
          platform: "reddit",
          citations: 6,
          previousCitations: null,
          trend: null,
          engines: ["openai/chatgpt"],
          prompts: [{ promptId: "prompt-1", prompt: "best seo tool", engines: ["openai/chatgpt"], citations: 6 }],
          lastCitedAt: "2026-10-31T10:00:00.000Z",
          brandState: "absent",
          competitorsPresent: ["Rally"],
        };
        data = {
          from: "2026-10-03",
          to: day,
          trackedEngines: ["openai/chatgpt"],
          platforms: [
            { platform: "reddit", citations: 6, previousCitations: null, trend: null, pageCount: 1, groupCount: 1 },
          ],
          pages: [
            {
              ...entry,
              url: "https://www.reddit.com/r/SEO/comments/abc/best_tools/",
              title: null,
              label: "Best tools",
              group: { key: "r/seo", label: "r/SEO", url: "https://www.reddit.com/r/SEO/" },
              shelfSourceId: null,
            },
          ],
          groups: [{ ...entry, key: "r/seo", label: "r/SEO", url: "https://www.reddit.com/r/SEO/", pageCount: 1 }],
          organization,
        };
      } else if (/\/geo\/shelf(\/|$)/.test(path)) {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        shelfBodies.push(chunks.length ? JSON.parse(Buffer.concat(chunks)) : null);
        const entry = shelfEntry(path.split("/").at(-1));
        data =
          path.endsWith("/shelf") && req.method === "GET"
            ? { entries: [entry], nextOffset: null, totalCount: 1852, filteredCount: 1, organization }
            : path.endsWith("/next")
              ? { entries: [entry], nextOffset: 1, totalCount: 1852, filteredCount: 259, organization }
              : { entry, organization };
      } else if (path.endsWith("/whats-next")) {
        const item = {
          kind: "write_content",
          why: "Nobody is writing about this yet.",
          suggestedAction: "Write a page that answers it.",
          score: 1,
          detail: null,
          codingPrompt: null,
          todo: null,
          draft: null,
          readiness: null,
          gap: null,
        };
        data = {
          items: [
            {
              ...item,
              key: "todo:todo-1",
              rank: 1,
              featured: true,
              source: "todo",
              category: "blocker",
              score: 90,
              title: "Let AI crawlers in",
              detail: "robots.txt blocks GPTBot.",
              url: "https://example.com/robots.txt",
              codingPrompt: "Allow GPTBot in robots.txt.",
              todo: { id: "todo-1", kind: "crawlers_blocked", fixable: true },
            },
            {
              ...item,
              key: "finding:finding-1",
              rank: 2,
              featured: true,
              source: "draft",
              category: "site_fix_draft",
              title: "Review the FAQ schema fix",
              url: "https://github.com/example/site/pull/7",
              draft: {
                findingId: "finding-1",
                type: "pull_request",
                pullRequestUrl: "https://github.com/example/site/pull/7",
                waitingSince: "2026-10-30T09:00:00.000Z",
              },
            },
            {
              ...item,
              key: "readiness:llms-txt",
              rank: 3,
              featured: false,
              source: "readiness",
              category: "recommended_fix",
              title: "Add llms.txt",
              url: null,
              readiness: { checkId: "llms-txt", result: "partial", tier: "recommended" },
            },
            {
              ...item,
              key: "gap:prompt:prompt-1",
              rank: 4,
              featured: false,
              source: "gap",
              category: "content_gap",
              title: "Write about pricing",
              url: "https://app.usenotra.com/example/geo/gaps",
              gap: {
                signal: { kind: "answers", engines: ["openai"] },
                sourceKind: "prompt",
                sourceId: "prompt-1",
                topic: "Best GEO tools for startups",
              },
            },
          ],
          organization,
        };
      } else if (path.endsWith("/sentiment/evidence")) {
        const filter = requestUrl.searchParams.get("sentiment") ?? "negative";
        const labels = filter === "all" ? ["positive", "negative", "neutral"] : [filter];
        data = {
          organization,
          items: labels.map((sentiment, index) => ({
            id: `check-${index + 1}`,
            scanId: "scan-1",
            promptId: "prompt-1",
            prompt: "Compare tools",
            engine: "openai",
            language: "English",
            capturedAt: "2026-10-01T10:00:00Z",
            answer: "Example has a free plan.",
            excerpt: "Example has a free plan.",
            downside: null,
            sentiment: path.includes("/legacy/") ? undefined : path.includes("/invalid/") ? "all" : sentiment,
          })),
          nextCursor: requestUrl.searchParams.has("cursor") ? null : "next+/=",
        };
      } else if (path.endsWith("/visibility/content-citations")) {
        data = {
          configured,
          organization,
          from: "2026-10-03",
          to: day,
          published: 2,
          cited: 1,
          citations: 9,
          medianDaysToFirstCitation: 4,
          impactMinAnswers: 8,
          posts: [
            {
              postId: "post-uncited",
              title: "Measuring AI referral traffic",
              url: null,
              publishedDay: "2026-10-28",
              firstCitedDay: null,
              daysToFirstCitation: null,
              firstCitedBy: null,
              origin: "manual",
              citations: 0,
              citingPrompts: 0,
              engines: [],
              impact: null,
            },
            {
              postId: "post-cited",
              title: "What is generative engine optimization?",
              url: "https://example.com/blog/geo",
              publishedDay: "2026-10-20",
              firstCitedDay: "2026-10-24",
              daysToFirstCitation: 4,
              firstCitedBy: "openai/gpt-5.4-grounded",
              origin: "brief",
              citations: 9,
              citingPrompts: 2,
              engines: [{ engine: "openai/gpt-5.4-grounded", citations: 9, firstCitedDay: "2026-10-24" }],
              impact: {
                status: "ok",
                windowDays: 14,
                answersBefore: 28,
                answersAfter: 28,
                targetedBefore: 0.14,
                targetedAfter: 0.61,
                otherBefore: 0.28,
                otherAfter: 0.3,
                liftPts: 45,
              },
            },
          ],
        };
      } else if (path.endsWith("/visibility/fan-outs")) {
        data = {
          organization,
          answers: 250,
          searchedAnswers: 225,
          distinctQueries: 200,
          engines: [],
          searchData: { googleConnected: false, bingConnected: false, refreshedAt: null },
          queries: Array.from({ length: 100 }, (_, i) => ({
            query: `Search ${i}`,
            answers: 100 - i,
            engines: ["example"],
            promptCount: 1,
            prompts: [{ id: "question", prompt: "Which tool?" }],
            citedAnswers: 1,
            mentionedAnswers: 1,
            searchRank: null,
            lastSeenAt: "2026-11-01T00:00:00Z",
          })),
        };
      } else if (path.endsWith("/visibility/fan-outs/question")) {
        data = { organization, engines: [], promptId: "question" };
      } else if (path.endsWith("/visibility/competitor-share")) {
        const points = Array.from({ length: 50 }, (_, i) => ({
          brand: `Brand ${i}`,
          domain: `brand${i}.example`,
          mentions: 2,
          trend: [{ day, value: 0.02 }],
        }));
        data = {
          configured,
          organization,
          points,
          timeseries: [
            ...points.map(({ brand, mentions }) => ({ day, brand, mentions })),
            { day, brand: "Tail", mentions: 1 },
          ],
          ...(active ? { checksByDay: [{ day, checks: 30 }] } : {}),
        };
      } else if (path.endsWith("/visibility/timeseries")) {
        data = {
          configured,
          organization,
          points: [
            { day, checks: 10 },
            { day, checks: 20 },
          ],
        };
      } else if (path.includes("/visibility/days/")) {
        const scan = { answers: 2, becameVisible: 0, noLongerVisible: 0 };
        const result = { position: null, cited: false, citedPost: null, cause: null };
        data = {
          configured,
          organization,
          day: path.split("/").at(-1),
          from: "2026-10-03",
          to: day,
          previousDay: "2026-10-31",
          visibilityPct: 25,
          previousVisibilityPct: 0,
          changePts: 25,
          engines: [{ engine: "openai", name: "ChatGPT", visibilityPct: 25, changePts: 25, answers: 4, visible: 1 }],
          scans: [
            { ...scan, scanId: "morning", capturedAt: `${day}T06:00:00.000Z`, visible: 1, becameVisible: 1 },
            { ...scan, scanId: "evening", capturedAt: `${day}T17:00:00.000Z`, visible: 0, noLongerVisible: 1 },
          ],
          events: [],
          counts: { prompts: 2, up: 1, down: 0, changed: 1, turnedBack: 1 },
          changes: [
            {
              promptId: "prompt-1",
              prompt: "Best tools",
              engine: "openai",
              language: "English",
              previousPct: 0,
              pct: 50,
              wasVisible: false,
              turnedBack: true,
              results: [
                { ...result, scanId: "morning", checkId: "check-1", mentioned: true, position: 2 },
                { ...result, scanId: "evening", checkId: "check-2", mentioned: false },
              ],
            },
          ],
        };
      } else if (path.endsWith("/visibility/overview")) {
        data = { configured, organization, engines: [] };
      } else {
        res.writeHead(404).end();
        return;
      }
      res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(data));
    }).listen(0, "127.0.0.1");
    await once(api, "listening");
    mcp = spawn(process.execPath, ["build/http.js"], {
      env: {
        PORT: "0",
        DOTENV_CONFIG_PATH: "/dev/null",
        WORKOS_AUTHKIT_DOMAIN: "127.0.0.1:1",
        NOTRA_API_BASE: `http://127.0.0.1:${api.address().port}`,
        MCP_USE_ANONYMIZED_TELEMETRY: "false",
      },
      stdio: ["ignore", "pipe", "inherit"],
    });
    for await (const line of createInterface({ input: mcp.stdout })) {
      const match = line.match(/Notra MCP HTTP server listening on port (\d+)/);
      if (match) {
        endpoint = `http://127.0.0.1:${match[1]}/mcp`;
        break;
      }
    }
    assert.ok(endpoint, "MCP server exited before listening");
  },
  { timeout: 15000 },
);

after(async () => {
  mcp?.kill();
  await new Promise((resolve) => api?.close(resolve));
});

test("declines standalone SSE without breaking OAuth discovery or stateless POSTs", async () => {
  for (const path of ["", "/alpha"]) {
    const url = `${endpoint}${path}`;
    const accept = { Accept: "text/event-stream", "MCP-Protocol-Version": "2025-06-18" };
    const challenge = await fetch(url, { headers: accept, signal: AbortSignal.timeout(5000) });
    assert.equal(challenge.status, 401);
    assert.match(challenge.headers.get("www-authenticate"), /Bearer .*resource_metadata=/);
    await challenge.body?.cancel();

    for (const Accept of ["text/event-stream", "application/json, Text/Event-Stream; q=0.9"]) {
      const res = await fetch(url, {
        headers: { ...accept, Accept, Authorization: "Bearer fixture-key" },
        signal: AbortSignal.timeout(5000),
      });
      assert.equal(res.status, 405, Accept);
      assert.equal(res.headers.get("allow"), "POST");
      await res.body?.cancel();
    }

    const { tools } = await rpc("tools/list", undefined, "alpha", path);
    assert.ok(tools.some((tool) => tool.name === "get_geo_snapshot"));
  }
});

async function rpc(method, params, workspace = "alpha", path = "", query = "") {
  const res = await fetch(`${endpoint}${path}?toolsets=geo${query}`, {
    method: "POST",
    headers: {
      Authorization: "Bearer fixture-key",
      "X-Notra-Organization-Id": workspace,
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "MCP-Protocol-Version": "2025-06-18",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(5000),
  });
  const text = await res.text();
  assert.equal(res.status, 200, text);
  const message = JSON.parse(
    text.startsWith("{")
      ? text
      : text
          .split("\n")
          .find((line) => line.startsWith("data:"))
          .slice(5),
  );
  assert.ok(message.result && !message.result.isError, text);
  return message.result;
}

async function call(name, projectId, workspace, path) {
  const { content, structuredContent } = await rpc("tools/call", { name, arguments: { projectId } }, workspace, path);
  assert.deepEqual(JSON.parse(content[0].text), structuredContent);
  return structuredContent;
}

test("updating GEO domains explains when www hosts are saved without the prefix", async () => {
  const name = "update_geo_settings";
  const { tools } = await rpc("tools/list", {});
  assert.match(tools.find((tool) => tool.name === name).description, /drop the leading www\./);

  for (const [domains, expectWarning] of [
    [["example.com", "www.example.com"], true],
    [["www.example.com", "example.com"], true],
    [["www.example.com"], true],
    [["example.com"], false],
    [undefined, false],
  ]) {
    const { content, structuredContent } = await rpc("tools/call", {
      name,
      arguments: { projectId: "active", ...(domains ? { domains } : { enabled: false }) },
    });
    assert.deepEqual(JSON.parse(content[0].text), structuredContent);
    assert.deepEqual(structuredContent.settings.domains, ["example.com"]);
    if (expectWarning) {
      assert.match(structuredContent.warnings[0], /Traffic from www\. hosts is still covered/);
    } else {
      assert.equal(structuredContent.warnings, undefined);
    }
  }
});

test("a single MCP endpoint scopes parallel calls by header; a scoped URL wins", async () => {
  const workspaces = await Promise.all(
    ["alpha", "beta"].map((slug) => call("get_geo_traffic_overview", "active", slug)),
  );
  assert.deepEqual(
    workspaces.map((result) => result.organization.slug),
    ["alpha", "beta"],
  );
  const pinned = await call("get_geo_traffic_overview", "active", "alpha", "/beta");
  assert.equal(pinned.organization.slug, "beta");
  for (const [path, visible] of [
    ["", true],
    ["/beta", false],
  ]) {
    const { tools } = await rpc("tools/list", {}, "alpha", path);
    assert.equal(
      tools.some((tool) => tool.name === "list_workspaces"),
      visible,
    );
    for (const [name, field] of [
      ["get_geo_mcp_analytics", "reportingStatus"],
      ["get_geo_traffic_overview", "classification"],
    ]) {
      assert.ok(tools.find((tool) => tool.name === name).outputSchema.required.includes(field));
    }
  }
});

test("traffic journeys keep counts in summary and page through the sampled paths and events", async () => {
  const list = "list_geo_traffic_journeys";
  const { structuredContent: summary } = await rpc("tools/call", {
    name: list,
    arguments: { project_id: "active", detail: "summary" },
  });
  assert.equal(summary.journeys.length, 5);
  assert.equal(summary.journeys[0].samplePaths.length, 5);
  assert.equal(summary.journeys[0].distinctPaths, 300);
  const args = { project_id: "active", journey_id: summary.journeys[0].journeyId, days: 7, limit: 25 };
  const events = (cursor) => rpc("tools/call", { name: "get_geo_traffic_journey", arguments: { ...args, cursor } });
  const { structuredContent: first } = await events();
  assert.equal(first.events.length, 25);
  assert.equal(first.totalCount, 200);
  const { structuredContent: second } = await events(first.nextCursor);
  assert.equal(second.events[0].path, "/guides/25");
  assert.deepEqual(Object.fromEntries(apiRequests.at(-1).searchParams), { days: "7" });
});

test("fan-outs return together when they fit", async () => {
  const fanouts = await call("list_geo_fanouts", "active");
  assert.equal(fanouts.queries.length, 100);
  assert.equal(fanouts.nextCursor, null);
});

test("journey paths stay complete by default", async () => {
  const journeys = await call("list_geo_traffic_journeys", "active");
  assert.equal(journeys.journeys[0].samplePaths.length, 300);
});

test("journey events return together when they fit", async () => {
  const { structuredContent } = await rpc("tools/call", {
    name: "get_geo_traffic_journey",
    arguments: { project_id: "active", journey_id: "0" },
  });
  assert.equal(structuredContent.events.length, 200);
  assert.equal(structuredContent.nextCursor, null);
});

test("large traffic reports end before the size cap and resume on the next row", async () => {
  for (const [name, args, rows, count] of [
    ["list_geo_traffic_journeys", { limit: 100, detail: "full" }, (data) => data.journeys, 20],
    ["get_geo_traffic_journey_stats", { limit: 200, detail: "full" }, (data) => data.pages, 100],
    ["get_geo_mcp_analytics", { limit: 200 }, (data) => data.catalog.unusedTools, 200],
  ]) {
    let cursor;
    let seen = 0;
    do {
      const { structuredContent: data, content } = await rpc("tools/call", {
        name,
        arguments: { project_id: "large", ...args, cursor },
      });
      assert.deepEqual(JSON.parse(content[0].text), data);
      const page = rows(data);
      assert.ok(page.length > 0 && page.length < count);
      assert.equal(data.totalCount, count);
      for (const row of page) {
        if (row.samplePaths) assert.equal(row.samplePaths.length, 300);
        assert.equal(row.journeyId ?? row.path?.split("/").at(-1) ?? row.name.slice(5), String(seen++));
      }
      cursor = data.nextCursor;
      assert.equal(cursor, seen === count ? null : String(seen));
    } while (cursor);
  }
});

test("MCP reporting status distinguishes configuration and activity in the selected window", async () => {
  for (const [project, status] of [
    ["disabled", "not_configured"],
    ["empty", "no_requests_in_window"],
    ["quiet", "no_requests_in_window"],
    ["active", "reporting"],
  ]) {
    const result = await call("get_geo_mcp_analytics", project);
    assert.equal(result.reportingStatus, status);
  }
});

test("snapshot leaders match the compact output contract when competitors have domains", async () => {
  const snapshot = await call("get_geo_snapshot", "active");
  geoSnapshotOutputSchema.shape.competitors.parse(snapshot.competitors);
  assert.deepEqual(snapshot.competitors.leaders, [
    { brand: "Brand 0", domain: "brand0.example", mentions: 2 },
    { brand: "Brand 1", domain: "brand1.example", mentions: 2 },
  ]);
});

test("classification counts requests, including humans and unknowns, across the overview and snapshot", async () => {
  const expected = { totalRequests: 20, unknownRequests: 15, classifiedShare: 0.25 };
  assert.deepEqual((await call("get_geo_traffic_overview", "active")).classification, expected);
  const snapshot = await call("get_geo_snapshot", "active");
  assert.deepEqual(snapshot.traffic.classification, expected);
  assert.deepEqual(snapshot.window, { days: 30 });
  assert.ok(snapshot.recommendedNextActions.some((item) => item.arguments?.project_id === "active"));
  assert.deepEqual((await call("get_geo_traffic_overview", "empty")).classification, {
    totalRequests: 0,
    unknownRequests: 0,
    classifiedShare: null,
  });
});

test("sentiment evidence accepts all only as a filter and keeps actual labels across pages", async () => {
  const { tools } = await rpc("tools/list", {}, "alpha", "", "&schemas=full");
  const tool = tools.find(({ name }) => name === "list_geo_sentiment_evidence");
  assert.deepEqual(tool.inputSchema.properties.sentiment.enum, ["negative", "positive", "neutral", "all"]);
  const row = tool.outputSchema.properties.items.items;
  assert.ok(row.required.includes("sentiment"));
  assert.deepEqual(row.properties.sentiment.enum, ["negative", "positive", "neutral"]);
  const filters = { projectId: "active", from: "2026-10-01", to: "2026-10-31", sentiment: "all" };
  const first = await rpc("tools/call", { name: tool.name, arguments: filters });
  assert.deepEqual(
    first.structuredContent.items.map((item) => item.sentiment),
    ["positive", "negative", "neutral"],
  );
  const cursor = first.structuredContent.nextCursor;
  assert.equal(cursor, "next+/=");
  const second = await rpc("tools/call", { name: tool.name, arguments: { ...filters, cursor } });
  assert.equal(second.structuredContent.nextCursor, null);
  const request = apiRequests.findLast((url) => url.pathname.endsWith("/sentiment/evidence"));
  assert.equal(request.pathname, "/v1/projects/active/geo/sentiment/evidence");
  assert.deepEqual(Object.fromEntries(request.searchParams), {
    from: filters.from,
    to: filters.to,
    sentiment: "all",
    cursor,
  });
});

test("legacy evidence is negative only and invalid row labels never reach callers", async () => {
  const call = (projectId, sentiment) =>
    rpc("tools/call", { name: "list_geo_sentiment_evidence", arguments: { projectId, sentiment } });
  assert.equal((await call("legacy")).structuredContent.items[0].sentiment, "negative");
  await assert.rejects(call("legacy", "positive"), /did not return valid labels/);
  await assert.rejects(call("invalid", "all"), /did not return valid labels/);
});

test("sentiment evidence forwards the selected label and returns attributable answers", async () => {
  for (const sentiment of [undefined, "positive", "neutral", "negative"]) {
    const { structuredContent } = await rpc("tools/call", {
      name: "list_geo_sentiment_evidence",
      arguments: { projectId: "active", days: 14, sentiment, cursor: "page-2" },
    });
    const request = apiRequests.findLast((url) => url.pathname.endsWith("/sentiment/evidence"));
    assert.equal(request.searchParams.get("sentiment"), sentiment ?? null);
    assert.equal(request.searchParams.get("days"), "14");
    assert.equal(request.searchParams.get("cursor"), "page-2");
    assert.equal(structuredContent.items[0].sentiment, sentiment ?? "negative");
    assert.equal(structuredContent.items[0].id, "check-1");
  }
});

test("fan-out searches default to 30 days and expose the API top 100 across pages", async () => {
  apiRequests.length = 0;
  const name = "list_geo_fanouts";
  const args = { project_id: "active" };
  const { structuredContent: first } = await rpc("tools/call", { name, arguments: { ...args, limit: 10 } });
  assert.equal(first.distinctQueries, 200);
  assert.equal(first.totalCount, 100);
  assert.equal(first.queries.length, 10);
  assert.equal(first.nextCursor, "10");
  const { structuredContent: last } = await rpc("tools/call", {
    name,
    arguments: { ...args, cursor: first.nextCursor, limit: 90 },
  });
  assert.equal(last.queries[0].query, "Search 10");
  assert.equal(last.queries.at(-1).query, "Search 99");
  assert.equal(last.nextCursor, null);
  await rpc("tools/call", { name: "get_geo_prompt_fanouts", arguments: { ...args, prompt_id: "question" } });
  await rpc("tools/call", { name, arguments: { ...args, days: 7 } });
  await rpc("tools/call", {
    name: "get_geo_prompt_fanouts",
    arguments: { ...args, prompt_id: "question", from: day, to: day },
  });
  assert.deepEqual(
    apiRequests.map((url) => Object.fromEntries(url.searchParams)),
    [{ days: "30" }, { days: "30" }, { days: "30" }, { days: "7" }, { from: day, to: day }],
  );
});

test("share of voice includes brands outside the API top 50 and reuses daily check counts", async () => {
  apiRequests.length = 0;
  const {
    content,
    structuredContent: share,
    _meta,
  } = await rpc("tools/call", {
    name: "get_geo_competitor_share",
    arguments: { project_id: "active", days: 30, brands: ["Brand 0", "tail"], include_trends: true },
  });
  assert.deepEqual(JSON.parse(content[0].text), share);
  assert.equal(share.totalBrands, 51);
  assert.equal(share.totalMentions, 101);
  assert.deepEqual(share.points, [
    { brand: "Brand 0", domain: "brand0.example", mentions: 2, share: 0.0198, trend: [{ day, value: 0.0198 }] },
    { brand: "Tail", domain: null, mentions: 1, share: 0.0099, trend: [{ day, value: 0.0099 }] },
  ]);
  assert.deepEqual(share.otherBrands, { count: 49, mentions: 98, share: 0.9703 });
  assert.equal(share.timeseries.length, 2);
  assert.deepEqual(_meta["notra/shareOfVoiceTrend"].totals, [101]);
  assert.deepEqual(_meta["notra/shareOfVoiceTrend"].checks, [30]);
  assert.equal(apiRequests.length, 1);
});

test("share of voice falls back to daily visibility when the API omits checks", async () => {
  apiRequests.length = 0;
  const { structuredContent: share, _meta } = await rpc("tools/call", {
    name: "get_geo_competitor_share",
    arguments: { project_id: "legacy", days: 7 },
  });
  assert.deepEqual(_meta["notra/shareOfVoiceTrend"].checks, [30]);
  assert.equal(share.points.length, 10);
  assert.equal(share.points[0].trend, undefined);
  assert.equal(share.timeseries, undefined);
  assert.equal(
    apiRequests.find((url) => url.pathname.endsWith("/visibility/timeseries")).searchParams.get("days"),
    "7",
  );
});

test("content citations pass the window through and keep the API's posts, per-engine citations and impact", async () => {
  apiRequests.length = 0;
  const { content, structuredContent } = await rpc("tools/call", {
    name: "get_geo_content_citations",
    arguments: { projectId: "active", days: 30 },
  });
  assert.deepEqual(JSON.parse(content[0].text), structuredContent);
  const request = apiRequests.find((url) => url.pathname.endsWith("/visibility/content-citations"));
  assert.ok(request, "content citations route was not called");
  assert.match(request.pathname, /\/projects\/active\/geo\/visibility\/content-citations$/);
  assert.equal(request.searchParams.get("days"), "30");
  assert.equal(structuredContent.cited, 1);
  assert.deepEqual(
    structuredContent.posts.map((post) => [post.postId, post.impact?.liftPts ?? null]),
    [
      ["post-uncited", null],
      ["post-cited", 45],
    ],
  );
  const cited = structuredContent.posts.find((post) => post.postId === "post-cited");
  assert.equal(structuredContent.citations, 9);
  assert.equal(cited.citations, 9);
  assert.equal(cited.citingPrompts, 2);
  assert.equal(cited.firstCitedDay, "2026-10-24");
  assert.equal(cited.daysToFirstCitation, 4);
  assert.deepEqual(cited.engines, [{ engine: "openai/gpt-5.4-grounded", citations: 9, firstCitedDay: "2026-10-24" }]);
});

test("a visibility day takes one API call and keeps each scan and what was undone", async () => {
  const name = "get_geo_visibility_day";
  apiRequests.length = 0;
  const { content, structuredContent } = await rpc("tools/call", {
    name,
    arguments: { project_id: "active", day, from: "2026-10-03", to: day },
  });
  assert.deepEqual(JSON.parse(content[0].text), structuredContent);
  const requests = apiRequests.filter((url) => url.pathname.includes("/projects/"));
  assert.equal(requests.length, 1);
  assert.match(requests[0].pathname, /\/projects\/active\/geo\/visibility\/days\/2026-11-01$/);
  assert.deepEqual(Object.fromEntries(requests[0].searchParams), { from: "2026-10-03", to: day, limit: "20" });
  assert.deepEqual(
    structuredContent.scans.map((scan) => [scan.scanId, scan.visible]),
    [
      ["morning", 1],
      ["evening", 0],
    ],
  );
  assert.equal(structuredContent.changes[0].turnedBack, true);
  assert.deepEqual(
    structuredContent.changes[0].results.map((result) => [result.mentioned, result.cause]),
    [
      [true, null],
      [false, null],
    ],
  );

  apiRequests.length = 0;
  for (const [extra, message] of [
    [{ start_date: day }, /start_date/],
    [{ from: day }, /Set from and to together/],
    [{ day: "yesterday" }, /YYYY-MM-DD/],
  ]) {
    await assert.rejects(rpc("tools/call", { name, arguments: { project_id: "active", day, ...extra } }), message);
  }
  assert.equal(apiRequests.filter((url) => url.pathname.includes("/projects/")).length, 0);
});

test("cited source scores send the filters and keep nullable trend fields and hints", async () => {
  apiRequests.length = 0;
  const { content, structuredContent } = await rpc("tools/call", {
    name: "list_cited_source_scores",
    arguments: {
      projectId: "active",
      class: ["blog_review", "news"],
      opportunity: "outreach_target",
      sort: "opportunity_score",
      urlLimit: 5,
    },
  });
  assert.deepEqual(JSON.parse(content[0].text), structuredContent);
  const request = apiRequests.find((url) => url.pathname.endsWith("/shelf-sources/scores"));
  assert.ok(request, "cited source scores route was not called");
  assert.match(request.pathname, /\/projects\/active\/geo\/shelf-sources\/scores$/);
  assert.equal(request.searchParams.get("class"), "blog_review,news");
  assert.equal(request.searchParams.get("opportunity"), "outreach_target");
  assert.equal(request.searchParams.get("sort"), "opportunity_score");
  assert.equal(request.searchParams.get("urlLimit"), "5");
  const [source] = structuredContent.sources;
  assert.equal(source.trend, null);
  assert.equal(source.topUrls[0].fetchedAt, null);
  assert.deepEqual(
    structuredContent.hints.map((hint) => hint.code),
    ["no_competitors_tracked"],
  );
});

test("cited platforms send the platform, group and limit filters and keep nullable trends", async () => {
  apiRequests.length = 0;
  const { content, structuredContent } = await rpc("tools/call", {
    name: "list_cited_platforms",
    arguments: { projectId: "active", platform: ["reddit", "youtube"], group: "r/seo", limit: 25, days: 14 },
  });
  assert.deepEqual(JSON.parse(content[0].text), structuredContent);
  const request = apiRequests.find((url) => url.pathname.endsWith("/shelf-sources/platforms"));
  assert.ok(request, "cited platforms route was not called");
  assert.match(request.pathname, /\/projects\/active\/geo\/shelf-sources\/platforms$/);
  assert.equal(request.searchParams.get("platform"), "reddit,youtube");
  assert.equal(request.searchParams.get("group"), "r/seo");
  assert.equal(request.searchParams.get("limit"), "25");
  assert.equal(request.searchParams.get("days"), "14");
  assert.equal(structuredContent.platforms[0].trend, null);
  assert.deepEqual(structuredContent.pages[0].group, {
    key: "r/seo",
    label: "r/SEO",
    url: "https://www.reddit.com/r/SEO/",
  });
  assert.equal(structuredContent.groups[0].prompts[0].citations, 6);
});

test("what's next keeps the API's ranked items, featured flags and per-source details", async () => {
  apiRequests.length = 0;
  const { content, structuredContent } = await rpc("tools/call", {
    name: "list_geo_whats_next",
    arguments: { projectId: "active" },
  });
  assert.deepEqual(JSON.parse(content[0].text), structuredContent);
  const request = apiRequests.find((url) => url.pathname.endsWith("/whats-next"));
  assert.ok(request, "what's next route was not called");
  assert.match(request.pathname, /\/projects\/active\/geo\/whats-next$/);
  assert.deepEqual(
    structuredContent.items.map(({ rank, featured, source }) => [rank, featured, source]),
    [
      [1, true, "todo"],
      [2, true, "draft"],
      [3, false, "readiness"],
      [4, false, "gap"],
    ],
  );
  assert.equal(structuredContent.items[0].codingPrompt, "Allow GPTBot in robots.txt.");
  assert.equal(structuredContent.items[2].url, null);
  assert.deepEqual(structuredContent.items[3].gap.signal, { kind: "answers", engines: ["openai"] });
});

test("shelf tools call the Shelf Space routes and keep clearing values", async () => {
  apiRequests.length = 0;
  shelfBodies.length = 0;
  const next = await rpc("tools/call", {
    name: "list_geo_shelf",
    arguments: { projectId: "active", view: "next", limit: 3 },
  });
  assert.equal(next.structuredContent.entries[0].nextStep.kind, "get_listed");
  const list = await rpc("tools/call", { name: "list_geo_shelf", arguments: { projectId: "active", ticket: "mine" } });
  assert.equal(list.structuredContent.totalCount, 1852);
  const entry = await rpc("tools/call", {
    name: "get_geo_shelf_entry",
    arguments: { projectId: "active", entryId: "e1" },
  });
  assert.equal(entry.structuredContent.entry.id, "e1");
  await rpc("tools/call", {
    name: "update_geo_shelf_entry",
    arguments: {
      projectId: "active",
      entryId: "e1",
      assigneeMemberId: null,
      dueAt: "2026-12-14T09:00:00-05:00",
      onPage: [{ competitorId: null, status: "present" }],
    },
  });
  await rpc("tools/call", {
    name: "add_geo_shelf_entry",
    arguments: { projectId: "active", url: "https://example.com/new-list" },
  });

  const shelf = apiRequests.filter((url) => /\/geo\/shelf(\/|$)/.test(url.pathname));
  assert.deepEqual(
    shelf.map((url) => url.pathname.replace(/^.*\/geo/, "")),
    ["/shelf/next", "/shelf", "/shelf/e1", "/shelf/e1", "/shelf"],
  );
  assert.equal(shelf[0].searchParams.get("limit"), "3");
  assert.equal(shelf[1].searchParams.get("ticket"), "mine");
  assert.equal(shelf[1].searchParams.get("filter"), "next_steps");
  assert.deepEqual(shelfBodies[3], {
    assigneeMemberId: null,
    dueAt: "2026-12-14T14:00:00.000Z",
    onPage: [{ competitorId: null, status: "present" }],
  });
  assert.deepEqual(shelfBodies[4], { url: "https://example.com/new-list", openTicket: false });
});
