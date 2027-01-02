import type { LANGUAGE_VALUES } from "../constants/brand-identity.js";
import type {
  CONTENT_TYPE_VALUES,
  CREATABLE_CONTENT_TYPE_VALUES,
  GENERATABLE_CONTENT_TYPE_VALUES,
  POST_STATUS_VALUES,
} from "../constants/post.js";

export interface Organization {
  id: string;
  slug: string;
  name: string;
  logo: string | null;
  category?: string | null;
}

interface SourceMetadata {
  triggerId: string;
  lookbackWindow: string;
  triggerSourceType: string;
  repositories: Array<{ owner: string; repo: string }>;
  lookbackRange: { start: string; end: string };
}

export interface Post {
  projectId?: string | null;
  id: string;
  title: string;
  slug: string | null;
  content: string;
  markdown: string;
  recommendations: string | null;
  contentType: ContentType;
  sourceMetadata?: SourceMetadata | null;
  status: "draft" | "published";
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Pagination {
  limit: number;
  currentPage: number;
  nextPage: number | null;
  previousPage: number | null;
  totalPages: number;
  totalItems: number;
}

export interface PostListResponse {
  organization: Organization;
  posts: Post[];
  pagination: Pagination;
}

export interface PostSummary {
  projectId?: string | null;
  id: string;
  title: string;
  slug: string | null;
  excerpt: string | null;
  imageUrl: string | null;
  contentType: ContentType;
  status: "draft" | "published";
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PostSummaryListResponse {
  organization: Organization;
  posts: PostSummary[];
  pagination: Pagination;
}

export interface PostResponse {
  organization: Organization;
  post: Post | null;
}

/** Latest background sync of a post's edits to GitHub. */
interface PostGitHubSync {
  jobId: string;
  status: "queued" | "running" | "succeeded" | "failed";
  error: string | null;
  skipped: boolean;
  pullRequestNumber: number | null;
  pullRequestUrl: string | null;
  nextAttemptAt: string | null;
  updatedAt: string;
}

/** GET and PATCH /v1/posts/{postId}. */
export interface PostWithSyncResponse extends PostResponse {
  githubSync: PostGitHubSync | null;
}

export interface UpdatePostResponse extends PostWithSyncResponse {
  siteRemoval: { pullRequestUrl: string | null } | null;
}

export interface PostDeleteResponse {
  id: string;
  organization: Organization;
}

/** Site metadata of a blog post or changelog. Omitted fields keep their current value on update and their defaults on create. */
interface PostMetadataInput {
  coverImage?: { url: string; alt?: string } | null;
  tags?: string[];
  excerpt?: string | null;
  authorIds?: string[];
  featured?: boolean;
  noindex?: boolean;
  hidden?: boolean;
  displayDate?: string | null;
}

export interface CreatePostRequest {
  projectId?: string | null;
  title: string;
  contentType: CreatableContentType;
  slug?: string | null;
  markdown?: string;
  status?: PostStatus;
  metadata?: PostMetadataInput;
}

type PostStatus = (typeof POST_STATUS_VALUES)[number];
type ContentType = (typeof CONTENT_TYPE_VALUES)[number];
type GeneratableContentType = (typeof GENERATABLE_CONTENT_TYPE_VALUES)[number];
type CreatableContentType = (typeof CREATABLE_CONTENT_TYPE_VALUES)[number];
type LookbackWindow = "current_day" | "yesterday" | "last_7_days" | "last_14_days" | "last_30_days";
type ToneProfile = "Conversational" | "Professional" | "Casual" | "Formal";

type Language = (typeof LANGUAGE_VALUES)[number];

export interface GeneratePostRequest {
  projectId?: string | null;
  contentType: GeneratableContentType;
  lookbackWindow?: LookbackWindow;
  timezone?: string;
  brandVoiceId?: string;
  brandIdentityId?: string | null;
  repositoryIds?: string[];
  linearIntegrationIds?: string[];
  integrations?: {
    github?: string[];
    linear?: string[];
  };
  github?: {
    repositories: Array<{ owner: string; repo: string }>;
  };
  dataPoints?: {
    includePullRequests?: boolean;
    includeCommits?: boolean;
    includeReleases?: boolean;
    includeLinearData?: boolean;
  };
  selectedItems?: {
    commitShas?: string[];
    pullRequestNumbers?: Array<{ repositoryId: string; number: number }>;
    releaseTagNames?: Array<string | { repositoryId: string; tagName: string }>;
    linearIssueIds?: Array<{ integrationId: string; issueId: string }>;
  };
  pullRequest?: { owner: string; repo: string; number: number };
  brief?: string;
}

export interface CreatePostPullRequestRequest {
  integrationId?: string;
  github?: { owner: string; repo: string };
}

export interface CreatePostPullRequestResponse {
  organization: Organization;
  pullRequest: {
    number: number;
    url: string;
    branchName: string;
    path: string;
    operation: "created" | "updated";
  };
}

type JobStatus = "queued" | "running" | "completed" | "failed" | "skipped";

interface PostGenerationJob {
  id: string;
  organizationId: string;
  status: JobStatus;
  contentType: GeneratableContentType;
  lookbackWindow: LookbackWindow;
  repositoryIds: string[];
  brandVoiceId: string | null;
  workflowRunId: string | null;
  postId: string | null;
  error: string | null;
  source: "api" | "dashboard";
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

type PostGenerationEventType =
  | "queued"
  | "workflow_triggered"
  | "running"
  | "fetching_repositories"
  | "generating_content"
  | "post_created"
  | "completed"
  | "failed"
  | "skipped";

interface PostGenerationEvent {
  id: string;
  jobId: string;
  type: PostGenerationEventType;
  message: string;
  createdAt: string;
  metadata: Record<string, string> | null;
}

export interface GeneratePostResponse {
  organization: Organization;
  job: PostGenerationJob;
}

export interface PostGenerationStatusResponse {
  job: PostGenerationJob;
  events: PostGenerationEvent[];
}

interface BrandIdentity {
  id: string;
  name: string;
  isDefault: boolean;
  websiteUrl: string;
  companyName: string | null;
  companyDescription: string | null;
  toneProfile: ToneProfile | null;
  customTone: string | null;
  customInstructions: string | null;
  audience: string | null;
  language: Language | null;
  createdAt: string;
  updatedAt: string;
}

export interface BrandIdentityListResponse {
  organization: Organization;
  brandIdentities: BrandIdentity[];
}

export interface BrandIdentityResponse {
  organization: Organization;
  brandIdentity: BrandIdentity | null;
}

export interface BrandIdentityDeleteResponse {
  id: string;
  organization: Organization;
  disabledSchedules: Array<{ id: string; name: string }>;
  disabledEvents: Array<{ id: string; name: string }>;
}

type BrandColorRole = "primary" | "secondary" | "accent" | "background" | "foreground" | "neutral" | "custom";

interface BrandColor {
  id: string;
  role: BrandColorRole;
  name: string | null;
  lightValue: string;
  darkValue: string | null;
  usage: string | null;
}

export interface BrandColorListResponse {
  organization: Organization;
  colors: BrandColor[];
}

export interface BrandColorResponse {
  organization: Organization;
  color: BrandColor;
}

export interface BrandColorDeleteResponse {
  id: string;
  organization: Organization;
}

export interface CreateBrandColorRequest {
  role?: BrandColorRole;
  name?: string | null;
  lightValue: string;
  darkValue?: string | null;
  usage?: string | null;
}

export type UpdateBrandColorRequest = Partial<CreateBrandColorRequest>;

export interface UpdateBrandIdentityRequest {
  name?: string;
  websiteUrl?: string;
  companyName?: string | null;
  companyDescription?: string | null;
  toneProfile?: ToneProfile | null;
  customTone?: string | null;
  customInstructions?: string | null;
  audience?: string | null;
  language?: Language | null;
  isDefault?: true;
}

export interface GenerateBrandIdentityRequest {
  websiteUrl: string;
  name?: string;
}

type BrandIdentityGenerationStep = "scraping" | "extracting" | "saving";

interface BrandIdentityGenerationJob {
  id: string;
  organizationId: string;
  brandIdentityId: string | null;
  status: JobStatus;
  step: BrandIdentityGenerationStep | null;
  currentStep: number;
  totalSteps: number;
  workflowRunId: string | null;
  error: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface GenerateBrandIdentityResponse {
  organization: Organization;
  job: BrandIdentityGenerationJob;
}

export interface BrandIdentityGenerationStatusResponse {
  organization: Organization;
  job: BrandIdentityGenerationJob;
}

interface GithubIntegration {
  id: string;
  displayName: string;
  owner: string | null;
  repo: string | null;
  defaultBranch: string | null;
}

interface LinearIntegration {
  id: string;
  displayName: string;
  linearOrganizationId: string;
  linearOrganizationName: string | null;
  linearTeamId: string | null;
  linearTeamName: string | null;
}

export interface IntegrationsListResponse {
  github: GithubIntegration[];
  slack: Array<{ id: string; displayName: string }>;
  connections: Array<{ service: string; connected: boolean; url: string }>;
  linear: LinearIntegration[];
  organization: Organization;
}

export interface CreateGithubIntegrationRequest {
  owner: string;
  repo: string;
  branch?: string | null;
}

export interface CreateGithubIntegrationResponse {
  github: GithubIntegration;
  organization: Organization;
}

type GithubActivityType = "pull_requests" | "commits" | "releases";

export interface ListGithubActivityParams {
  type?: GithubActivityType;
  since?: string;
  until?: string;
  page?: number;
  detail?: "full" | "summary";
  search?: string;
}

interface GithubActivityItem {
  ref: string;
  title: string;
  body: string | null;
  labels: string[];
  author: string | null;
  url: string;
  occurredAt: string;
}

export interface GithubActivityResponse {
  integration: GithubIntegration;
  type: GithubActivityType;
  since: string;
  until: string;
  items: GithubActivityItem[];
  pagination: { page: number; nextPage: number | null };
  organization: Organization;
}

export interface UpdatePostRequest {
  title?: string;
  slug?: string | null;
  markdown?: string;
  status?: PostStatus;
  metadata?: PostMetadataInput;
}

export interface ListPostsParams {
  projectId?: string;
  sort?: "asc" | "desc";
  limit?: number;
  page?: number;
  status?: PostStatus[];
  contentType?: ContentType[];
  brandIdentityId?: string[];
}

interface DisabledAutomationRef {
  id: string;
  name: string;
}

export interface IntegrationDeleteResponse {
  id: string;
  organization: Organization;
  disabledSchedules: DisabledAutomationRef[];
  disabledEvents: DisabledAutomationRef[];
}

type ScheduleFrequency = "daily" | "weekly" | "monthly" | "custom";
type AutomationNotify = { slack: boolean; email: boolean; slackFullText?: boolean };
type ScheduleSourceType = "cron";
type PublishDestination = "webflow" | "framer" | "custom";

interface ScheduleCronConfig {
  intervalDays?: number;
  anchorDate?: string;
  frequency: ScheduleFrequency;
  timezone?: string;
  hour: number;
  minute: number;
  dayOfWeek?: number;
  dayOfMonth?: number;
}

interface Schedule {
  projectId: string | null;
  id: string;
  organizationId: string;
  name: string;
  sourceType: ScheduleSourceType;
  sourceConfig: {
    cron: ScheduleCronConfig;
  };
  targets: {
    repositoryIds: string[];
    linearIntegrationIds?: string[];
  };
  outputType: GeneratableContentType;
  outputConfig: {
    instructions?: string;
    notify?: AutomationNotify;
    publishDestination?: PublishDestination;
    brandVoiceId?: string;
    site?: ScheduleSiteTarget;
  } | null;
  enabled: boolean;
  autoPublish: boolean;
  createdAt: string;
  updatedAt: string;
  lookbackWindow: LookbackWindow;
}

export interface ScheduleResponse {
  schedule: Schedule;
  organization: Organization;
}

export interface ScheduleListResponse {
  schedules: Schedule[];
  repositoryMap: Record<string, string>;
  organization: Organization;
}

export interface ScheduleDeleteResponse {
  id: string;
  organization: Organization;
}

/** Site that each generated blog post or changelog opens a pull request on. */
export interface ScheduleSiteTarget {
  siteId: string;
  autoMerge?: boolean;
}

export interface CreateScheduleRequest {
  projectId?: string | null;
  name: string;
  sourceType: ScheduleSourceType;
  sourceConfig: {
    cron: ScheduleCronConfig;
  };
  targets: {
    repositoryIds?: string[];
    linearIntegrationIds?: string[];
  };
  outputType: GeneratableContentType;
  outputConfig?: {
    instructions?: string;
    notify?: AutomationNotify;
    publishDestination?: PublishDestination;
    brandVoiceId?: string;
    site?: ScheduleSiteTarget;
  };
  enabled: boolean;
  autoPublish?: boolean;
  lookbackWindow?: LookbackWindow;
}

/** PATCH body: only the fields that are sent change. */
export interface UpdateScheduleRequest {
  projectId?: string | null;
  sourceType?: ScheduleSourceType;
  name?: string;
  sourceConfig?: {
    cron: ScheduleCronConfig;
  };
  targets?: {
    repositoryIds?: string[];
    linearIntegrationIds?: string[];
  };
  outputType?: GeneratableContentType;
  outputConfig?: {
    instructions?: string | null;
    notify?: AutomationNotify | null;
    publishDestination?: PublishDestination | null;
    brandVoiceId?: string | null;
    site?: ScheduleSiteTarget | null;
  } | null;
  enabled?: boolean;
  autoPublish?: boolean;
  lookbackWindow?: LookbackWindow;
}

export interface ListSchedulesParams {
  repositoryIds?: string[];
}

export interface RunScheduleResponse {
  runId: string;
  organization: Organization;
}

interface ScheduleRun {
  id: string;
  status: "running" | "success" | "failed" | "skipped";
  title: string | null;
  postId: string | null;
  errorMessage: string | null;
  manual: boolean;
  startedAt: string;
  finishedAt: string | null;
}

export interface ScheduleRunListResponse {
  runs: ScheduleRun[];
  organization: Organization;
}

export interface AutomationRunListResponse {
  organization: Organization;
  runs: Array<ScheduleRun & { automationId: string; sourceType: string }>;
  nextCursor: string | null;
}

export interface ListScheduleRunsParams {
  limit?: number;
}

interface SkillSummary {
  id: string;
  name: string;
  description: string;
  isSystem: boolean;
  updatedAt: string;
}

interface Skill extends SkillSummary {
  content: string;
  createdAt: string;
}

export interface ListSkillsResponse {
  skills: SkillSummary[];
}

export interface SkillResponse {
  skill: Skill;
}

export interface CreateSkillRequest {
  name: string;
  description: string;
  content: string;
}

export interface UpdateSkillRequest {
  name?: string;
  description?: string;
  content?: string;
}

export interface DeleteSkillResponse {
  success: true;
}

export interface UploadPostImageRequest {
  url?: string;
  base64?: string;
}

export interface UploadPostImageResponse {
  organization: Organization;
  image: {
    url: string;
    mimeType: "image/avif" | "image/gif" | "image/jpeg" | "image/png" | "image/webp";
    bytes: number;
  };
}
