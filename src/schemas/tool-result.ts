import * as z from "zod";

export const writeReceipt = z.object({
  completed: z.literal(true),
  truncated: z.literal(true),
  message: z.string(),
  id: z.string().optional(),
  name: z.string().optional(),
});
