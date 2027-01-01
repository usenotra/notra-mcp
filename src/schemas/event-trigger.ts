import * as z from "zod";
import {
  EVENT_TRIGGER_EVENT_TYPE_VALUES,
  EVENT_TRIGGER_OUTPUT_TYPE_VALUES,
  EVENT_TRIGGER_PUBLISH_DESTINATION_VALUES,
  EVENT_TRIGGER_SOURCE_TYPE_VALUES,
} from "../constants/event-trigger.js";
import { listPageInput } from "./pagination.js";

const triggerIdSchema = z.string().min(1).describe("ID of the event trigger, from list_event_triggers");

const eventTriggerBodyShape = {
  sourceType: z
    .enum(EVENT_TRIGGER_SOURCE_TYPE_VALUES)
    .describe(
      "Where the events that fire the trigger come from: GitHub webhooks from the repositories in targets.repositoryIds",
    ),
  sourceConfig: z
    .strictObject({
      eventTypes: z
        .array(z.enum(EVENT_TRIGGER_EVENT_TYPE_VALUES))
        .min(1)
        .describe("GitHub events that fire the trigger: release when a release is published, push when commits land"),
      includePreReleases: z
        .boolean()
        .optional()
        .describe("Also fire on pre-releases (release events only, default true)"),
      ignoreCommitPatterns: z
        .array(z.string().min(1))
        .optional()
        .describe("Commit message patterns that do not fire the trigger (push events only)"),
    })
    .describe("Which GitHub events fire the trigger"),
  targets: z
    .strictObject({
      repositoryIds: z
        .array(z.string().min(1))
        .min(1)
        .describe("GitHub integration IDs from list_integrations to listen to"),
    })
    .describe("Repositories the trigger listens to"),
  outputType: z.enum(EVENT_TRIGGER_OUTPUT_TYPE_VALUES).describe("Content type to generate when the trigger fires"),
  outputConfig: z
    .strictObject({
      publishDestination: z
        .enum(EVENT_TRIGGER_PUBLISH_DESTINATION_VALUES)
        .optional()
        .describe("Deprecated and ignored. To publish generated posts to a Notra Site, set outputConfig.site instead."),
      brandVoiceId: z.string().min(1).optional().describe("Brand identity ID from list_brand_identities"),
      notify: z
        .strictObject({
          slack: z.boolean().describe("Post to the workspace's Slack notification channel after a successful run"),
          email: z.boolean().describe("Email workspace owners after a successful run"),
          slackFullText: z
            .boolean()
            .optional()
            .describe("Include the generated text in Slack instead of only a link. Defaults to false."),
        })
        .optional()
        .describe("Where to announce generated content. Send the current settings back on update to keep them."),
      site: z
        .strictObject({
          siteId: z.string().min(1).describe("Notra Site ID, from list_sites"),
          autoMerge: z
            .boolean()
            .optional()
            .describe(
              "Merge each pull request without a person once every check passed, the Site preview built, only the post's files changed and the workspace is under its daily auto-merge limit; otherwise it stays open and the workspace is emailed. Defaults to false. Set true only when the user explicitly asked to publish without review.",
            ),
        })
        .optional()
        .describe(
          "Open a pull request on this Notra Site's GitHub repository for each generated blog post or changelog; other output types are skipped. A person merges it; with autoMerge true, Notra merges it only once every auto-merge guard passes and otherwise leaves it open for a person. Works with or without autoPublish.",
        ),
    })
    .optional()
    .describe("How generated content is styled and published"),
  enabled: z.boolean().describe("Whether the trigger fires"),
  autoPublish: z
    .boolean()
    .optional()
    .describe(
      "Mark generated changelogs and blog posts as published in Notra instead of saving them as drafts; other output types stay drafts. It publishes nothing outside Notra: to open a pull request on a Notra Site's repository, set outputConfig.site, which works with or without autoPublish. Defaults to false.",
    ),
};

export const listEventTriggersSchema = z.strictObject({
  repositoryIds: z
    .array(z.string().min(1))
    .optional()
    .describe(
      "Only return triggers that listen to these GitHub integration IDs, from the github array of list_integrations. Omit to list all triggers.",
    ),
  ...listPageInput,
});

export const getEventTriggerSchema = z.strictObject({ triggerId: triggerIdSchema });
export const createEventTriggerSchema = z.strictObject(eventTriggerBodyShape);
// PATCH replaces the whole trigger and applies defaults to omitted fields, so fields
// with defaults are required here. get_event_trigger returns outputConfig: null for
// triggers without one; accept it so the read result can be sent back unchanged.
export const updateEventTriggerSchema = z.strictObject({
  triggerId: triggerIdSchema,
  ...eventTriggerBodyShape,
  outputConfig: eventTriggerBodyShape.outputConfig
    .unwrap()
    .nullable()
    .optional()
    .describe("How generated content is styled and published; null or omitted means none"),
  autoPublish: z
    .boolean()
    .describe(
      "Mark generated changelogs and blog posts as published in Notra instead of saving them as drafts; other output types stay drafts. It publishes nothing outside Notra: to open a pull request on a Notra Site's repository, set outputConfig.site, which works with or without autoPublish. Send the current value back.",
    ),
});
export const deleteEventTriggerSchema = z.strictObject({ triggerId: triggerIdSchema });
