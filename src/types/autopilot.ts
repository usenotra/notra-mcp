import * as z from "zod";
import type {
  actOnAutopilotItemSchema,
  claimAutopilotFindingSchema,
  editOutreachPitchSchema,
  getAutopilotSettingsSchema,
  listAutopilotFindingsSchema,
  listOutreachPitchesSchema,
  logOutreachContactSchema,
  reportAutopilotFindingShippedSchema,
  runAutopilotSchema,
  runAutopilotWorkflowSchema,
  setupAutopilotSchema,
  updateAutopilotSettingsSchema,
  updateOutreachPitchDetailsSchema,
} from "../schemas/autopilot.js";

export type RunAutopilotRequest = Omit<z.infer<typeof runAutopilotSchema>, "projectId" | "idempotencyKey">;
export type RunAutopilotWorkflowRequest = Omit<
  z.infer<typeof runAutopilotWorkflowSchema>,
  "workflowId" | "projectId" | "idempotencyKey"
>;
export type SetupAutopilotRequest = Omit<z.infer<ReturnType<typeof setupAutopilotSchema>>, "projectId">;
export type UpdateAutopilotSettingsRequest = Omit<z.infer<typeof updateAutopilotSettingsSchema>, "projectId">;
export type GetAutopilotSettingsParams = z.infer<typeof getAutopilotSettingsSchema>;
export type ListAutopilotFindingsParams = z.infer<typeof listAutopilotFindingsSchema>;
export type ClaimAutopilotFindingRequest = Omit<z.infer<typeof claimAutopilotFindingSchema>, "findingId" | "projectId">;
export type ReportAutopilotFindingShippedRequest = Omit<
  z.infer<typeof reportAutopilotFindingShippedSchema>,
  "findingId" | "projectId"
>;
type AutopilotItemInput = z.infer<ReturnType<typeof actOnAutopilotItemSchema>>;
export type ApproveAutopilotItemRequest = Omit<AutopilotItemInput, "itemId" | "projectId" | "decision" | "reason">;
export type DeclineAutopilotItemRequest = Pick<AutopilotItemInput, "action" | "reason">;
export type ListOutreachPitchesParams = z.infer<typeof listOutreachPitchesSchema>;
export type LogOutreachContactRequest = Omit<z.infer<typeof logOutreachContactSchema>, "projectId">;
export type EditOutreachPitchRequest = Omit<z.infer<typeof editOutreachPitchSchema>, "pitchId" | "projectId">;
export type UpdateOutreachPitchDetailsRequest = Omit<
  z.infer<typeof updateOutreachPitchDetailsSchema>,
  "pitchId" | "projectId"
>;

/** A JSON object response; its shape is checked by the tool's generated output schema. */
export type AutopilotApiObject = Record<string, unknown>;

export interface AutopilotStatusResponse {
  projectId?: string;
  canApproveDrafts?: boolean;
  canManageRules?: boolean;
  canManage: boolean;
  directoryCheck?: {
    path: string;
    lastCheck: {
      at: string;
      vendorsChecked: number;
      skipped: { reason: string; count: number; vendors: string[] }[] | null;
    } | null;
    lastSkipped?: { at: string; reason: string };
  };
  settings: {
    enabled: boolean;
    /** Manual runs only when enabled is true. */
    schedulesPaused?: boolean;
    dailyBrief: boolean;
    briefHour: number;
    timezone: string;
    jobs: Record<string, boolean>;
    repository: string | null;
    slackChannelName: string | null;
    reviewers: string[];
    lastRunAt: string | null;
  } | null;
  activeRuns: (
    | {
        runId: string;
        type: "autopilot";
        trigger: "manual" | "cron" | "onboarding" | "github" | "suggestion" | "slack";
        workflowKey: string | null;
        startedAt: string;
      }
    | { runId: string; type: "custom_workflow"; workflowId: string | null; status: "queued" | "running" }
  )[];
  workflows: {
    id: string;
    name: string;
    enabled: boolean;
    lastRunAt: string | null;
  }[];
  openFindings: {
    id: string;
    kind: string;
    title: string;
    status: "suggested" | "open" | "proposed";
    pullRequestUrl: string | null;
  }[];
  rules: { id: string; text: string; canDelete?: boolean }[];
}

export interface StartAutopilotRunResponse {
  runId: string;
  alreadyRunning: boolean;
}

export interface StopAutopilotRunResponse {
  stopped: "autopilot" | "custom_workflow";
}

export interface StartAutopilotWorkflowRunResponse {
  runId: string;
}
