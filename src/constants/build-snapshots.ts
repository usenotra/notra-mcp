export const SKILLS_SNAPSHOT_FILE = "skills.json";

export function toolSchemasSnapshotFile(outreachEnabled: boolean): string {
  return outreachEnabled ? "tool-schemas.outreach.json" : "tool-schemas.json";
}
