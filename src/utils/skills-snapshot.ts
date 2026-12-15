import { readFileSync } from "node:fs";
import type { SkillsSnapshot } from "mcp-use";
import { SKILLS_SNAPSHOT_FILE } from "../constants/build-snapshots.js";

export function readSkillsSnapshot(): SkillsSnapshot | undefined {
  const url = new URL(`../${SKILLS_SNAPSHOT_FILE}`, import.meta.url);
  try {
    return (JSON.parse(readFileSync(url, "utf8")) as SkillsSnapshot | null) ?? undefined;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      throw new Error(`${url.pathname} is missing. Run pnpm run build:server to create it.`);
    }
    throw error;
  }
}
