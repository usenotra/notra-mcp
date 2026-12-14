import type { z } from "zod";
import type { Toolset } from "./toolset.js";

export type NotraPrompt = {
  name: string;
  title: string;
  description: string;
  toolsets: readonly Toolset[];
  schema: z.ZodObject<Record<string, z.ZodOptional<z.ZodString>>>;
  text: (args: Partial<Record<string, string>>) => string;
};
