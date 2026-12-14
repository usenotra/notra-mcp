import * as z from "zod";

export const idempotencyKeySchema = z
  .string()
  .min(1)
  .max(255)
  .regex(/^[!-~]+$/, "Use visible ASCII without spaces")
  .optional()
  .describe(
    "Use a new unique key for each intended write. Reuse it with identical arguments to retry within 24 hours without starting a second write when the API has stored the first result. Omit for no replay protection.",
  );

export const apiErrorSchema = z.object({
  message: z.string().optional().catch(undefined),
  error: z.string().optional().catch(undefined),
  code: z.string().optional().catch(undefined),
  recovery: z.string().optional().catch(undefined),
});

export const queryParameterSchema = z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]);
