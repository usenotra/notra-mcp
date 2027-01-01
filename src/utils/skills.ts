import { discoverConfiguredSkills } from "@mcp-use/cli/internal/skills-loader";
import type { SkillsSnapshot } from "mcp-use";
import { SKILLS_DIRECTORY } from "../constants/skills.js";

function byteSize(resource: SkillsSnapshot["resources"][number]): number {
  return resource.text === undefined ? Buffer.from(resource.blob, "base64").length : Buffer.byteLength(resource.text);
}

/**
 * Reads `skills/` the way mcp-use's own loader does, with two fixes:
 * a SKILL.md with missing or invalid frontmatter is skipped with a warning
 * instead of stopping the server, and every manifest entry carries the
 * `size` that SEP-2640 requires (mcp-use 2.12 leaves it out, so the
 * official SDK and Inspector reject every skill).
 */
export async function loadSkills(projectRoot: string): Promise<SkillsSnapshot | undefined> {
  const snapshot = await discoverConfiguredSkills(undefined, projectRoot, SKILLS_DIRECTORY, {
    onInvalidSkill: (error) => console.warn(`[skills] Skipping invalid skill: ${error.message}`),
  });
  if (!snapshot) return undefined;
  const sizes = new Map(snapshot.resources.map((resource) => [resource.uri, byteSize(resource)]));
  return {
    ...snapshot,
    skills: snapshot.skills.map((skill) => ({
      ...skill,
      resources: skill.resources.map((resource) => ({ ...resource, size: sizes.get(resource.uri) })),
    })),
  };
}
