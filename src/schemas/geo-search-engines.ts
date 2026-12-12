import * as z from "zod";
import { projectIdSchema } from "./geo-fields.js";

const positionBoundSchema = z.number().int().min(1).optional();

export const getGeoSearchConsoleSchema = z
  .object({
    projectId: projectIdSchema,
    minPosition: positionBoundSchema.describe(
      "Only return queries whose average position is at least this, such as 5. Omit for no lower bound.",
    ),
    maxPosition: positionBoundSchema.describe(
      "Only return queries whose average position is at most this. Positions are averages, so 20 includes 20.9. Use minPosition 5 and maxPosition 20 for queries close to the top of page one. Omit for no upper bound.",
    ),
  })
  .refine(
    ({ minPosition, maxPosition }) =>
      minPosition === undefined || maxPosition === undefined || minPosition <= maxPosition,
    { message: "maxPosition must be greater than or equal to minPosition", path: ["maxPosition"] },
  );
