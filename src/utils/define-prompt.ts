import type { z } from "zod";
import type { NotraPrompt, PromptDefinition } from "../types/prompt.js";

export function definePrompt<S extends z.ZodObject>(definition: PromptDefinition<S>): NotraPrompt {
  return { ...definition, text: (args) => definition.text(definition.schema.parse(args)) };
}
