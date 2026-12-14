import { PROMPTS } from "../constants/prompts.js";
import type { NotraMcpServer } from "../types/server.js";
import type { Toolset } from "../types/toolset.js";

export function registerPrompts(server: NotraMcpServer): ReadonlyMap<string, readonly Toolset[]> {
  const owners = new Map<string, readonly Toolset[]>();
  for (const { name, title, description, toolsets, schema, text } of PROMPTS) {
    owners.set(name, toolsets);
    server.prompt({ name, title, description, schema }, (args) => ({
      description,
      messages: [{ role: "user", content: { type: "text", text: text(args) } }],
    }));
  }
  return owners;
}
