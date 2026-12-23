/**
 * Asks a model the same questions through two builds of this server and compares answers, calls and tokens.
 *
 *   node evals/results/run.mjs --before <old build dir> --after build --model opencode-go/deepseek-v4.1-flash
 *
 * Models run through the OpenCode CLI with its own sign-in, so no key is read here. Options: --habits text,claude-code,cursor,both
 * --repeat 1 --parallel 2 --only <question id prefix,...> --out <results.jsonl>
 * --user-config: keep your own OpenCode config loaded, for models from a provider that is set up there. Name its MCP
 * servers in --disable-servers so they stay off.
 *
 * Sometimes OpenCode asks the model before the test server is connected. Such a run has no calls, says nothing about the
 * answers and is repeated, up to 3 attempts. "attempts" in the results counts them.
 */
import { spawn } from "node:child_process";
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { grade, questions } from "./questions.mjs";

const { values: options } = parseArgs({
  options: {
    before: { type: "string" },
    after: { type: "string", default: "build" },
    model: { type: "string", default: "opencode-go/deepseek-v4.1-flash" },
    habits: { type: "string", default: "text,claude-code,cursor" },
    repeat: { type: "string", default: "1" },
    parallel: { type: "string", default: "2" },
    only: { type: "string" },
    "user-config": { type: "boolean", default: false },
    "disable-servers": { type: "string", default: "" },
    out: { type: "string", default: "results.jsonl" },
  },
});
const TIMEOUT_MS = 240_000;
const MAX_ATTEMPTS = 3;
const SYSTEM =
  "You answer questions about a workspace with the notra tools. Read tool descriptions before you call. Follow cursors when a question is about all rows. End with one line that holds only the JSON object the question asks for.";

function configure(directory, build, habit, log) {
  const config = options["user-config"] ? directory : join(directory, "opencode");
  mkdirSync(config, { recursive: true });
  writeFileSync(
    join(config, "opencode.json"),
    JSON.stringify({
      snapshots: false,
      update: "disable",
      tool_output: { max_lines: 100_000, max_bytes: 1_000_000 },
      mcp: {
        servers: {
          ...Object.fromEntries(
            options["disable-servers"]
              .split(",")
              .filter(Boolean)
              .map((name) => [name, { type: "local", command: ["true"], disabled: true }]),
          ),
          notra: {
            type: "local",
            codemode: false,
            command: ["node", resolve(import.meta.dirname, "server.mjs"), resolve(build), habit, log],
          },
        },
      },
      agents: {
        analyst: {
          description: "Answers with the notra tools",
          mode: "primary",
          system: SYSTEM,
          permissions: [
            { action: "*", resource: "*", effect: "deny" },
            { action: "notra_*", resource: "*", effect: "allow" },
          ],
        },
      },
    }),
  );
}

function ask(directory, text) {
  return new Promise((done) => {
    const { AI_GATEWAY_API_KEY: _gateway, NOTRA_ORG_API_KEY: _notra, ...env } = process.env;
    const child = spawn(
      "opencode",
      ["run", "--standalone", "--agent", "analyst", "--format", "json", "-m", options.model, text],
      {
        cwd: directory,
        env: options["user-config"] ? env : { ...env, XDG_CONFIG_HOME: directory },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    let output = "";
    let errors = "";
    child.stdout.on("data", (chunk) => (output += chunk));
    child.stderr.on("data", (chunk) => (errors += chunk));
    const timer = setTimeout(() => child.kill(), TIMEOUT_MS);
    child.on("close", () => {
      clearTimeout(timer);
      const events = output
        .split("\n")
        .filter((line) => line.startsWith("{"))
        .map((line) => JSON.parse(line));
      const tokens = events
        .filter(({ type }) => type === "step_finish")
        .map(({ part }) => part.tokens)
        .reduce((sum, { input, output: out, cache }) => sum + input + out + (cache?.read ?? 0), 0);
      const reply = events.filter(({ type }) => type === "text").map(({ part }) => part.text);
      const failure = events.find(({ type }) => type === "error");
      done({
        reply: reply.at(-1) ?? "",
        tokens,
        error: failure
          ? JSON.stringify(failure).slice(0, 300)
          : reply.length
            ? undefined
            : errors.slice(-300) || "no reply",
      });
    });
  });
}

async function attempt({ version, build, habit, question, round }) {
  const directory = mkdtempSync(join(tmpdir(), "notra-eval-"));
  const log = join(directory, "calls.jsonl");
  writeFileSync(log, "");
  try {
    configure(directory, build, habit, log);
    const { reply, tokens, error } = await ask(directory, question.ask);
    const calls = readFileSync(log, "utf8")
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line));
    return {
      model: options.model,
      version,
      habit,
      round,
      question: question.id,
      tool: question.tool,
      correct: grade(reply, question.expect),
      calls: calls.length,
      failedCalls: calls.filter(({ isError }) => isError).length,
      resultBytes: calls.reduce((sum, { bytes }) => sum + bytes, 0),
      seenBytes: calls.reduce((sum, { text }) => sum + Buffer.byteLength(text), 0),
      tokens,
      trace: calls.map(({ name, args }) => [name, args]),
      reply: reply.slice(-400),
      error,
    };
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

async function run(job) {
  for (let attempts = 1; ; attempts++) {
    const result = await attempt(job);
    if (result.calls > 0 || attempts === MAX_ATTEMPTS) return { ...result, attempts };
  }
}

const only = options.only?.split(",");
const jobs = [];
for (let round = 1; round <= Number(options.repeat); round++)
  for (const question of questions.filter(({ id }) => !only || only.some((prefix) => id.startsWith(prefix))))
    for (const habit of options.habits.split(","))
      for (const version of ["before", "after"])
        if (options[version]) jobs.push({ version, build: options[version], habit, question, round });

const results = [];
await Promise.all(
  Array.from({ length: Number(options.parallel) }, async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      const result = await run(job);
      results.push(result);
      appendFileSync(options.out, `${JSON.stringify(result)}\n`);
      console.log(
        `${result.correct ? "ok  " : "MISS"} ${result.version.padEnd(6)} ${result.habit.padEnd(10)} ${result.question.padEnd(26)} calls ${result.calls} tokens ${result.tokens}${result.error ? ` ${result.error}` : ""}`,
      );
    }
  }),
);

const total = (rows, key) => rows.reduce((sum, row) => sum + Number(row[key]), 0);
for (const version of ["before", "after"]) {
  const rows = results.filter((row) => row.version === version);
  if (rows.length)
    console.log(
      `${version}: ${total(rows, "correct")}/${rows.length} correct, ${total(rows, "calls")} calls, ${total(rows, "resultBytes")} result bytes, ${total(rows, "tokens")} tokens`,
    );
}
