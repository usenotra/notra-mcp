import * as z from "zod";
import { listPageInput, recordCursor } from "./pagination.js";

const skillNameSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9][a-z0-9-]*[a-z0-9]$|^[a-z0-9]$/)
  .describe("Name that identifies the skill, such as release-notes-style. list_skills shows existing names");

export const skillPayloadSchema = z.strictObject({
  name: skillNameSchema.describe(
    "Name for the new skill, such as release-notes-style; get_skill, update_skill and delete_skill look it up by this name",
  ),
  description: z.string().min(1).max(1000).describe("Short description of when the skill should be used"),
  content: z
    .string()
    .min(1)
    .max(200000)
    .describe("The full instructions the skill carries, usually Markdown, such as style rules and examples to follow"),
});

export const listSkillsSchema = z.strictObject(listPageInput);

export const getSkillSchema = z.strictObject({
  field: z
    .enum(["content", "json"])
    .optional()
    .describe("Read instructions or the complete skill as JSON in chunks. Large skills default to JSON chunks."),
  cursor: recordCursor,
  name: skillNameSchema.describe("Name of the skill to read, from list_skills"),
});

const updateSkillInput = z.strictObject({
  currentName: skillNameSchema.optional().describe("Existing skill name. Required when renaming."),
  name: skillNameSchema
    .optional()
    .describe(
      "Skill to update, or the new name when currentName is supplied. Built-in system skills cannot be renamed.",
    ),
  description: z
    .string()
    .min(1)
    .max(1000)
    .optional()
    .describe("Replacement summary of when the skill should be used. Omit to keep the current description."),
  content: z
    .string()
    .min(1)
    .max(200000)
    .optional()
    .describe(
      "Replacement for the skill's full instructions; it overwrites the whole text. Omit to keep the current content.",
    ),
});

export const updateSkillSchema = updateSkillInput
  .refine(({ currentName, name }) => currentName !== undefined || name !== undefined, "Provide name or current_name")
  .refine(
    ({ currentName, name, description, content }) =>
      (currentName !== undefined && name !== undefined) || description !== undefined || content !== undefined,
    { message: "Provide at least one field to update" },
  );

export const deleteSkillSchema = z.strictObject({
  name: skillNameSchema.describe("Name of the skill to delete, from list_skills"),
});
