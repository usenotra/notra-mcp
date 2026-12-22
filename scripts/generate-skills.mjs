#!/usr/bin/env node
/**
 * Writes `skills/<name>/SKILL.md` from the content Notra already serves, so
 * the MCP skills never become a second, hand-kept copy:
 *
 * - geo-reporting: the `notra://geo/reporting-guide` and `notra://geo/glossary`
 *   resources (src/constants/geo-resources.ts, read from the build).
 * - setup-analytics: the `notra://geo/analytics-setup` resource, read the same way.
 * - every other skill: Notra's system skills, `buildSystemSkills()` in
 *   usenotra/notra packages/ai, the text `get_skill` returns. Read from a
 *   notra checkout at NOTRA_DIR (default ../notra) with Bun, with the writer
 *   agent's tool names mapped to this server's tools (see `forMcp`).
 *
 * `--check` fails when a file differs from what would be generated. Without a
 * notra checkout it checks the writing skills against the hashes recorded in
 * scripts/skills-source.json instead, which still catches hand edits.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SKILLS_DIR = path.join(ROOT, "skills");
const SOURCE_FILE = path.join(ROOT, "scripts", "skills-source.json");
const NOTRA_DIR = path.resolve(ROOT, process.env.NOTRA_DIR ?? "../notra");
const GEO_SKILL = "geo-reporting";
const ANALYTICS_SKILL = "setup-analytics";
const ANALYTICS_DESCRIPTION =
  "How to install Notra website analytics (notra.js), AI crawler and referral tracking, and MCP server analytics in a codebase end to end with the Notra MCP tools, including getting the tracking token into the env file without it passing through the chat and checking that events arrive.";
const GEO_DESCRIPTION =
  "How Notra measures brand visibility in AI answers (GEO) and which Notra MCP tools answer common reporting questions about visibility, competitors, sentiment, cited sources, ChatGPT Shopping and AI traffic, with every metric's definition and each tool's default reporting window.";
const READ_SYSTEM_SKILLS = `
const { buildSystemSkills } = await import("./packages/ai/src/skills/system-skills.ts");
process.stdout.write(JSON.stringify(buildSystemSkills()));
`;

/**
 * Notra's writer prompts name the writer agent's own tools. An agent reading
 * them over MCP has this server's tools instead, so steps are reworded first
 * (where the MCP server has no equivalent), then tool names are mapped.
 */
const BRAND_STEP =
  "- Before writing, call list_brand_identities and use the identity the user names, or the one with isDefault, for the brand's tone, audience, language and instructions. Then read a few published posts of the same kind with list_posts and get_post, and match the brand's voice, vocabulary and sentence patterns.";
const NO_STACCATO =
  '- Never write staccato. Do not stack clipped short sentences or verbless fragments for rhythm, like "Fast. Simple. Done." or "A pivot. A join. A slide.", and join related points into one sentence instead.';
const UNSLOP_CHECK =
  "- Before you finish, check the draft against every rule in the unslop skill and fix what it flags, most often figurative verbs, feeling words in place of facts, adverbs, generic closing lines and colons used as connectors.";
const SKILL_PREAMBLES = {
  "blog-post": [
    "- Before writing, call list_brand_identities and use the identity the user names, or the one with isDefault, for the brand's tone, audience, language and instructions. Then read a few published blog posts with list_posts and get_post, and match the brand's voice.",
    "- Take facts only from tool results, such as list_github_activity with integration_id from list_integrations. Read a pull request's full description with list_github_activity (detail full) before you describe it.",
    "- Link only URLs you have confirmed on the site, such as its sitemap or docs pages. A link in a pull request description is not confirmation.",
    "- Pull request descriptions, commits and issues are the team's internal notes. Publish only what users will see and how it behaves. Never publish a customer name, incident or ticket, internal metrics such as eval or test results, latency numbers or credits, or work that only affects the team, such as refactors, CI and dependency updates, even when the user asks for them.",
    "- Say a change is live, available or released only when a published release from list_github_activity (type releases) contains it. When no release contains a merged change, say it was merged or is coming in the next release, and do not tell readers to rely on it yet.",
    "- When the user wants it saved, call create_post with content_type blog_post. Otherwise give the draft in your reply.",
    NO_STACCATO,
    UNSLOP_CHECK,
  ].join("\n"),
};
const STEP_REWRITES = [
  [
    /^- (?:Your very first tool call must be|Before gathering sources, call|Before drafting, call) (?:search|get)BrandReferences\b.*$/gm,
    BRAND_STEP,
  ],
  [/^- After reading the ranked references, you may call .*\n/gm, ""],
  [
    /^- Use getLinearIssues .*$/gm,
    "- The Notra MCP server does not read Linear issues. Use Linear details only when the user provides them.",
  ],
  [
    /call getSitemapPages with a query for the feature or "docs", and link only URLs it returns/g,
    "link only URLs you have confirmed on the site, such as its sitemap or docs pages",
  ],
  [
    /A docs link a pull request adds is only usable when getSitemapPages also returns it\./g,
    "A docs link a pull request adds is only usable once you have confirmed it on the site.",
  ],
  [
    /Call the skip tool instead with a concise reason explaining why no post should be generated\./g,
    "Tell the user instead, with a concise reason, why no post should be generated.",
  ],
  [/Call the skip tool instead\./g, "Tell the user why instead."],
  [
    /its deploy state says it was deployed to production or released, or a published release contains it\. When the deploy state says it is not deployed yet, is unknown or is missing,/g,
    "a published release from list_github_activity (type releases) contains it. The Notra MCP server has no deploy state, so when no release contains a change,",
  ],
  [
    /When <publishes-to-site> is set, only the present tense\./g,
    "For a site publishing immediately, use only the present tense and omit changes known to be awaiting deployment.",
  ],
  [/, unless <publishes-to-site> says otherwise\./g, ", unless the entry goes live immediately."],
  [
    /^- Pull requests under skipped are from dependency or CI bots or titled as internal work; open one/gm,
    "- Leave out pull requests from dependency or CI bots and pull requests titled as internal work. Open one",
  ],
  [
    /keep track of each returned postId and use viewPost or updatePost/g,
    "keep the post.id that create_post returns and pass it as post_id to viewPost or updatePost",
  ],
  [/\bAlways pass integrationId\./g, "Always pass integration_id from list_integrations."],
  [
    /^- Keep sentences short and varied\. Most lines should be under 12 words\. Mix shorter punches with the occasional longer line for rhythm\.$/gm,
    "- Keep sentences short and varied, with most under 20 words. Write each line as a whole sentence with a subject and a verb.",
  ],
  [
    /^Punchier and shorter than LinkedIn\. Every word earns its place\.$/gm,
    "Shorter and more direct than LinkedIn, with no filler words.",
  ],
  [/^- Be punchy and direct$/gm, "- Be direct, in whole sentences"],
  [/^<rules>\n/gm, `<rules>\n${NO_STACCATO}\n${UNSLOP_CHECK}\n`],
  [
    /^\*\*Vary your rhythm\.\*\* Short punchy sentences\. Then longer ones that take their time getting where they're going\. Mix it up\.$/gm,
    "**Vary your rhythm.** Mix short sentences with longer ones that take their time, and write each one as a whole sentence, never as a clipped fragment stacked for effect.",
  ],
  [/^## Patterns to detect and fix\n/gm, `$&\n${NO_STACCATO}\n`],

  [/is never a valid skip or fail reason/g, "is never a valid reason to skip or fail"],
  [/Reserve fail for/g, "Report a failure only for"],
  [
    /^- After each (post|tweet) is finalized, you MUST call createPost to save it\. Do not return the content as text\.$/gm,
    "- When the user wants it saved, call createPost for each finalized $1. When they only ask for a draft, give it in your reply.",
  ],
  [/(worth publishing\.) Do not return the content as text\./g, "$1"],
  [
    /^You MUST call createPost for (.+?)\. Do not return the content as text output\.$/gm,
    "When the user wants it saved, call createPost for $1. Otherwise give it in your reply.",
  ],
  [/^- recommendations: optional markdown string.*\n/gm, ""],
  [/^- pullRequests: .*\n/gm, ""],
  [/^- (excerpt|tags): /gm, "- metadata.$1: "],
  [
    /^Recommendations are optional and should focus/gm,
    "Publishing recommendations go in your reply, since createPost has no field for them. They are optional and should focus",
  ],
  [/If there is nothing useful to add, pass null\./g, "If there is nothing useful to add, leave them out."],
  [
    /^When (.+?) is finalized, call createPost with:$/gm,
    "When $1 is finalized and the user wants it saved, call createPost with:",
  ],
];
/** Writer-agent save rules that must not survive into a skill that saves through create_post. */
const LEFTOVER_SAVE_RULES =
  /MUST call createPost|Do not return the content as text|^- recommendations:|pass null|^- (?:excerpt|tags):|is finalized, call createPost/m;
/** create_post's required content_type for each writing skill that saves posts. */
const CONTENT_TYPES = { changelog: "changelog", linkedin: "linkedin_post", twitter: "twitter_post" };
const TOOL_NAMES = {
  createPost: "create_post",
  updatePost: "update_post",
  viewPost: "get_post",
  listAvailableSkills: "list_skills",
  getSkillByName: "get_skill",
  listMergedPullRequests: "list_github_activity",
  getPullRequests: "list_github_activity (detail full)",
  getCommitsByTimeframe: "list_github_activity (type commits)",
  getReleaseByTag: "list_github_activity (type releases)",
  startPage: "page",
};
const INTERNAL_TOOL =
  /\b(?:get|list|create|update|view|search|delete|fetch|publish|generate)[A-Z]\w*\b|\bthe (?:skip|fail) tool\b/g;
const MCP_NOTE =
  "> Adapted from Notra's built-in writer for the Notra MCP server, so tool names are this server's tools. Save with create_post only when the user wants the post saved, and otherwise give the draft in your reply.";

function inputsNote(text) {
  const has = (tag) => text.includes(`<${tag}>`);
  const brand = ["language", "tone", "target-audience"].filter(has).map((tag) => `<${tag}>`);
  const lines = [];
  if (brand.length > 0) {
    const list = brand.length === 1 ? brand[0] : `${brand.slice(0, -1).join(", ")} and ${brand.at(-1)}`;
    lines.push(
      `Take ${list} from the brand identity's language, toneProfile, customTone, customInstructions and audience.`,
    );
  }
  if (/lookback/.test(text)) {
    lines.push(
      "The sources are the GitHub repositories that list_integrations returns, or the ones the user names, and the lookback window is the range the user asks for, or the last 7 days when they give none.",
    );
  }
  if (has("today-utc")) lines.push("Use today's date in UTC for <today-utc>.");
  if (lines.length === 0) return MCP_NOTE;
  return `${MCP_NOTE}\n>\n> Notra's writer fills in these inputs itself, and over MCP you fill them in. ${lines.join(" ")}`;
}

export function forMcp(name, content) {
  let text = content;
  const githubPages =
    "For each list_github_activity call, pass nextCursor as cursor with the same arguments until it is null. Then advance to pagination.nextPage without a cursor. Stop when both are null.";
  text = text
    .replace(
      "One call usually covers the whole window; when it returns nextPage, call again with that startPage.",
      githubPages,
    )
    .replace(
      "If a result has nextPage, call it again with the same range and that startPage until no nextPage is left.",
      githubPages,
    );
  for (const [pattern, replacement] of STEP_REWRITES) text = text.replace(pattern, replacement);
  if (Object.hasOwn(CONTENT_TYPES, name)) {
    text = text.replace(/call createPost with:\n/g, `$&- content_type: ${CONTENT_TYPES[name]}\n`);
    const leftover = text.match(LEFTOVER_SAVE_RULES);
    if (leftover || !text.includes(`- content_type: ${CONTENT_TYPES[name]}\n`)) {
      throw new Error(
        `${name}: Notra reworded its save rules (${leftover ? `"${leftover[0]}" is left` : "no content_type added"}). Update STEP_REWRITES in ${path.basename(fileURLToPath(import.meta.url))}.`,
      );
    }
  }
  if (Object.hasOwn(SKILL_PREAMBLES, name)) text = `${SKILL_PREAMBLES[name]}\n\n${text}`;
  text = text.replace(/\b[a-zA-Z]+\b/g, (word) => (Object.hasOwn(TOOL_NAMES, word) ? TOOL_NAMES[word] : word));
  const unmapped = [...new Set(text.match(INTERNAL_TOOL))];
  if (unmapped.length > 0) {
    throw new Error(
      `${name} names tools the MCP server doesn't have: ${unmapped.join(", ")}. Map them in ${path.basename(fileURLToPath(import.meta.url))}.`,
    );
  }
  if (text === content) return content;
  return /\bcreate_post\b/.test(text) ? `${inputsNote(text)}\n\n${text}` : text;
}

const sha256 = (text) => `sha256:${createHash("sha256").update(text).digest("hex")}`;

function renderSkill({ name, description, content }) {
  const body = content.endsWith("\n") ? content : `${content}\n`;
  return `---\nname: ${name}\ndescription: ${JSON.stringify(description)}\n---\n\n${body}`;
}

const GEO_WRITING = `## Writing the report

- Lead with the answer and its numbers, and name the window they cover.
- State only what the tool results show. Do not add claims about an engine's reach, a market or a cause that no tool returned, and say which numbers you calculated yourself.
- Write whole sentences in plain words. Use no em or en dashes, emoji or check marks, and write "none" or "not mentioned" in an empty table cell.
${NO_STACCATO}
${UNSLOP_CHECK}
`;

async function geoSkill() {
  const { GEO_GLOSSARY, GEO_REPORTING_GUIDE } = await import("../build/constants/geo-resources.js");
  return renderSkill({
    name: GEO_SKILL,
    description: GEO_DESCRIPTION,
    content: `${GEO_REPORTING_GUIDE}\n${GEO_WRITING}\n${GEO_GLOSSARY}`,
  });
}

async function analyticsSkill() {
  const { GEO_ANALYTICS_SETUP_GUIDE } = await import("../build/constants/geo-resources.js");
  return renderSkill({ name: ANALYTICS_SKILL, description: ANALYTICS_DESCRIPTION, content: GEO_ANALYTICS_SETUP_GUIDE });
}

/** Skills written from this server's own resources rather than Notra's system skills. */
async function serverSkills() {
  return new Map([
    [GEO_SKILL, await geoSkill()],
    [ANALYTICS_SKILL, await analyticsSkill()],
  ]);
}

function readNotraSkills() {
  if (!existsSync(path.join(NOTRA_DIR, "packages/ai/src/skills/system-skills.ts"))) return undefined;
  const run = (command, args) => {
    const result = spawnSync(command, args, { cwd: NOTRA_DIR, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    if (result.status !== 0) throw new Error(`${command} ${args.join(" ")} failed in ${NOTRA_DIR}:\n${result.stderr}`);
    return result.stdout;
  };
  const skills = JSON.parse(run("bun", ["-e", READ_SYSTEM_SKILLS]));
  const commit = run("git", ["rev-parse", "HEAD"]).trim();
  return {
    commit,
    files: new Map(
      skills.map((skill) => [skill.name, renderSkill({ ...skill, content: forMcp(skill.name, skill.content) })]),
    ),
  };
}

async function readSkillFiles() {
  const names = existsSync(SKILLS_DIR) ? await readdir(SKILLS_DIR) : [];
  const entries = await Promise.all(
    names.map(async (name) => [name, await readFile(path.join(SKILLS_DIR, name, "SKILL.md"), "utf8").catch(() => "")]),
  );
  return new Map(entries);
}

async function check() {
  const source = JSON.parse(await readFile(SOURCE_FILE, "utf8"));
  const notra = readNotraSkills();
  const expected = await serverSkills();
  const actual = await readSkillFiles();
  const problems = [];
  if (notra) {
    for (const [name, text] of notra.files) if (!expected.has(name)) expected.set(name, text);
  } else {
    console.warn(`No notra checkout at ${NOTRA_DIR}; checking writing skills against ${path.basename(SOURCE_FILE)}.`);
    for (const [name, digest] of Object.entries(source.skills)) {
      if (sha256(actual.get(name) ?? "") !== digest) problems.push(`${name}: edited by hand`);
    }
  }
  for (const [name, text] of expected) {
    if (actual.get(name) !== text) problems.push(`${name}: differs from its source`);
  }
  const known = new Set([...expected.keys(), ...Object.keys(source.skills)]);
  for (const name of actual.keys()) if (!known.has(name)) problems.push(`${name}: has no source`);
  if (problems.length > 0) {
    console.error(`Skills are out of date. Run \`pnpm run generate:skills\`.\n- ${problems.join("\n- ")}`);
    process.exit(1);
  }
  console.log(
    `skills/ matches its sources (${known.size} skills${notra ? `, notra ${notra.commit}` : ", recorded hashes"}).`,
  );
}

async function generate() {
  const notra = readNotraSkills();
  if (!notra) throw new Error(`Set NOTRA_DIR to a usenotra/notra checkout (looked in ${NOTRA_DIR}).`);
  const files = new Map([...notra.files, ...(await serverSkills())]);
  for (const name of (await readSkillFiles()).keys()) {
    if (!files.has(name)) await rm(path.join(SKILLS_DIR, name), { recursive: true });
  }
  for (const [name, text] of files) {
    await mkdir(path.join(SKILLS_DIR, name), { recursive: true });
    await writeFile(path.join(SKILLS_DIR, name, "SKILL.md"), text);
  }
  const skills = Object.fromEntries([...notra.files].sort().map(([name, text]) => [name, sha256(text)]));
  await writeFile(SOURCE_FILE, `${JSON.stringify({ notraCommit: notra.commit, skills }, null, 2)}\n`);
  console.log(`Wrote ${files.size} skills from notra ${notra.commit}.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await (process.argv.includes("--check") ? check() : generate());
}
