import type { z } from "zod";
import type { Toolset } from "./toolset.js";

export type PromptDefinition<S extends z.ZodObject> = {
  name: string;
  title: string;
  description: string;
  toolsets: readonly Toolset[];
  schema: S;
  text: (args: z.infer<S>) => string;
};

export type NotraPrompt = Omit<PromptDefinition<z.ZodObject>, "text"> & {
  text: (args: Record<string, unknown>) => string;
};
