import type { z } from "zod";
import type {
  addSiteDomainSchema,
  hostedPostSchema,
  mergePostPullRequestSchema,
  restorePostVersionSchema,
  retryPostScheduleSchema,
} from "../schemas/publishing.js";
import type { Organization } from "./api.js";

type Body<T extends z.ZodType> = Omit<
  z.infer<T>,
  "siteId" | "postId" | "versionId" | "scheduledPublicationId" | "idempotencyKey"
>;
export type HostedPostRequest = Body<typeof hostedPostSchema>;
export type AddDomainRequest = Body<typeof addSiteDomainSchema>;
export type MergePostRequest = Body<typeof mergePostPullRequestSchema>;
export type RestoreVersionRequest = Body<typeof restorePostVersionSchema>;
export type RetryScheduleRequest = Body<typeof retryPostScheduleSchema>;

export interface HostedPostResponse {
  organization: Organization;
  jobId: string;
  deploymentId: string;
}

export interface PublishingDone {
  organization: Organization;
  ok: true;
}

export interface DesignVersionsResponse {
  organization: Organization;
  versions: { id: string; version: number; origin: string; fileCount: number; totalBytes: number; createdAt: string }[];
}

export interface PostReviewResponse {
  organization: Organization;
  headSha: string;
  pullRequestNumber: number;
  commentsKey: string | null;
  merge: { status: string; exceptions?: string[]; reason?: string };
}

export interface PostVersionResponse {
  organization: Organization;
  version: { id: string; revision: number; title: string; markdown: string | null };
}

export interface PostVersionsResponse {
  organization: Organization;
  versions: { id: string; revision: number; title: string }[];
  currentRevision: number;
  nextCursor: number | null;
}
