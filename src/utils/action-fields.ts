import type * as z from "zod";

const toSnakeCase = (key: string) => key.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();

/**
 * Validates a merged tool's flat input per action: refuses fields only another
 * action reads, so nothing is silently dropped, and requires each action's fields.
 */
export function checkActionFields(
  discriminator: string,
  fields: Record<string, readonly string[]>,
  required: Record<string, readonly string[]> = {},
) {
  const actionFields = new Set(Object.values(fields).flat());
  return (value: Record<string, unknown>, ctx: z.RefinementCtx) => {
    const action = String(value[discriminator]);
    const accepted = fields[action] ?? [];
    for (const key of actionFields) {
      if (value[key] !== undefined && !accepted.includes(key)) {
        ctx.addIssue({
          code: "custom",
          path: [key],
          message: `${toSnakeCase(key)} is not used with ${discriminator} ${action}`,
        });
      }
    }
    for (const key of required[action] ?? []) {
      if (value[key] === undefined) {
        ctx.addIssue({
          code: "custom",
          path: [key],
          message: `${discriminator} ${action} requires ${toSnakeCase(key)}`,
        });
      }
    }
  };
}
