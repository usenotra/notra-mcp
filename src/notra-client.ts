import { GEO_LONG_RUNNING_TIMEOUT_MS, GEO_SENTIMENT_LABELS } from "./constants/geo.js";
import { notificationSettings, type NotificationUpdate } from "./schemas/settings.js";
import {
  ORGANIZATION_ID_HEADER,
  ORGANIZATION_SELECTION_REQUIRED_ERROR,
  WORKSPACE_CHOICES_LOOKUP_TIMEOUT_MS,
} from "./constants/organization.js";
import { POST_IMAGE_UPLOAD_TIMEOUT_MS, POST_PULL_REQUEST_TIMEOUT_MS } from "./constants/post.js";
import { SITE_WRITE_TIMEOUT_MS } from "./constants/site.js";
import type {
  BrandColorDeleteResponse,
  BrandColorListResponse,
  BrandColorResponse,
  BrandIdentityDeleteResponse,
  BrandIdentityGenerationStatusResponse,
  BrandIdentityListResponse,
  BrandIdentityResponse,
  CreateBrandColorRequest,
  CreatePostRequest,
  CreateGithubIntegrationRequest,
  CreateGithubIntegrationResponse,
  CreateSkillRequest,
  DeleteSkillResponse,
  GenerateBrandIdentityRequest,
  GenerateBrandIdentityResponse,
  GeneratePostRequest,
  GeneratePostResponse,
  IntegrationsListResponse,
  AutomationRunListResponse,
  IntegrationDeleteResponse,
  GithubActivityResponse,
  ListGithubActivityParams,
  ListPostsParams,
  ListScheduleRunsParams,
  ListSchedulesParams,
  Organization,
  PostDeleteResponse,
  PostGenerationStatusResponse,
  CreatePostPullRequestRequest,
  CreatePostPullRequestResponse,
  PostListResponse,
  PostResponse,
  PostWithSyncResponse,
  RunScheduleResponse,
  ScheduleDeleteResponse,
  ScheduleListResponse,
  ScheduleResponse,
  ScheduleRunListResponse,
  ListSkillsResponse,
  SkillResponse,
  UpdateScheduleRequest,
  CreateScheduleRequest,
  UpdateBrandColorRequest,
  UpdateBrandIdentityRequest,
  UpdatePostRequest,
  UpdatePostResponse,
  UploadPostImageRequest,
  UploadPostImageResponse,
  UpdateSkillRequest,
} from "./types/api.js";
import type { AuthContext } from "./types/auth.js";
import type {
  ApproveAutopilotItemRequest,
  AutopilotApiObject,
  GetAutopilotSettingsParams,
  DeclineAutopilotItemRequest,
  AutopilotStatusResponse,
  EditOutreachPitchRequest,
  ClaimAutopilotFindingRequest,
  ListAutopilotFindingsParams,
  ReportAutopilotFindingShippedRequest,
  ListOutreachPitchesParams,
  LogOutreachContactRequest,
  RunAutopilotRequest,
  RunAutopilotWorkflowRequest,
  SetupAutopilotRequest,
  UpdateAutopilotSettingsRequest,
  UpdateOutreachPitchDetailsRequest,
  StartAutopilotRunResponse,
  StartAutopilotWorkflowRunResponse,
  StopAutopilotRunResponse,
} from "./types/autopilot.js";
import type {
  ImportSiteAuthorsRequest,
  ImportSiteAuthorsResponse,
  PublishSiteDesignRequest,
  PublishSiteDesignResponse,
  SiteBrandingResponse,
  UpdateSiteBrandingRequest,
  UploadSiteImageRequest,
  UploadSiteImageResponse,
  SetSiteAuthorPageRequest,
  SiteSections,
  UpdateSiteSectionsResponse,
  SiteAuthorsResponse,
  SiteListResponse,
  UpsertSiteAuthorRequest,
} from "./types/site.js";
import type {
  CancelPostScheduleResponse,
  PostScheduleResponse,
  SchedulePostRequest,
  PostScheduleListResponse,
} from "./types/post-schedule.js";
import type {
  RepositoryCatalogResponse,
  RepositoryListResponse,
  RepositoryResponse,
  SelectRepositoriesRequest,
  SelectRepositoriesResponse,
  SocialAccountListResponse,
  UpdateRepositoryRequest,
} from "./types/repository.js";
import type { z } from "zod";
import type { listPostSchedulesSchema } from "./schemas/post-schedule.js";
import type { listAutomationRunsSchema } from "./schemas/schedule.js";
import type {
  AddDomainRequest,
  DesignVersionsResponse,
  HostedPostRequest,
  HostedPostResponse,
  MergePostRequest,
  PostReviewResponse,
  PostVersionResponse,
  PostVersionsResponse,
  PublishingDone,
  RestoreVersionRequest,
  RetryScheduleRequest,
} from "./types/publishing.js";
import type {
  EventTriggerDeleteResponse,
  EventTriggerListResponse,
  EventTriggerRequest,
  EventTriggerResponse,
  ListEventTriggersParams,
} from "./types/event-trigger.js";
import type { EventListResponse, ListEventsParams } from "./types/event.js";
import type {
  EventCatalogResponse,
  SubscribeEventsRequest,
  SubscribeEventsResponse,
  UnsubscribeEventsRequest,
} from "./types/mcp-events.js";
import type {
  CreateWebhookEndpointRequest,
  CreateWebhookEndpointResponse,
  ListWebhookDeliveriesParams,
  WebhookDeliveryListResponse,
  WebhookDeliveryResponse,
  WebhookEndpointListResponse,
  WebhookIdResponse,
} from "./types/webhook.js";
import type {
  FeedbackListResponse,
  FeedbackResponse,
  ListFeedbackParams,
  UpdateFeedbackRequest,
} from "./types/feedback.js";
import type {
  ApproveGeoContentBriefResponse,
  ClaimGeoContentRequest,
  ClaimGeoContentResponse,
  GeoContentClaimTarget,
  ReleaseGeoContentClaimResponse,
  ReportGeoContentAgentFailureRequest,
  GeoContentBriefListResponse,
  GeoContentBriefResponse,
  GeoContentGapsResponse,
  PlanGeoContentBriefRequest,
  PlanGeoContentBriefResponse,
  UpdateGeoContentBriefRequest,
  UpdateGeoContentGapResponse,
} from "./types/geo-brief.js";
import type { GeoAgentReadinessResponse, StartGeoAgentReadinessScanResponse } from "./types/geo-agent-readiness.js";
import type { GeoWindowParams } from "./types/geo-common.js";
import type {
  GeoChangesResponse,
  GeoPromptHistoryResponse,
  GeoSentimentAnalysisResponse,
  GeoSentimentEvidenceResponse,
  GeoSentimentResponse,
} from "./types/geo-diagnostics.js";
import type {
  GeoCompetitorListResponse,
  ImportGeoCompetitorsRequest,
  ImportGeoCompetitorsResponse,
  SuggestGeoCompetitorsResponse,
  UpsertGeoCompetitorRequest,
} from "./types/geo-competitor.js";
import type {
  GeoKeywordAutopilotResponse,
  GeoKeywordClusterResponse,
  GeoKeywordsResponse,
} from "./types/geo-keywords.js";
import type { AddGeoNameCollisionRequest, GeoNameCollisionListResponse } from "./types/geo-name-collision.js";
import type {
  GenerateGeoPersonasRequest,
  GeoPersonaActivityResponse,
  GeoPersonaArchiveResponse,
  GeoPersonaGenerationResponse,
  GeoPersonaListResponse,
  GeoPersonaResponse,
  GeoPersonaResultsResponse,
  RunGeoPersonaResponse,
  UpdateGeoPersonaRequest,
} from "./types/geo-persona.js";
import type {
  DismissGeoPromptSuggestionResponse,
  GeoPromptDeleteResponse,
  GeoPromptListParams,
  GeoPromptListResponse,
  GeoPromptResponse,
  GeoPromptSuggestionListResponse,
  ImportGeoPromptsRequest,
  ImportGeoPromptsResponse,
} from "./types/geo-prompt.js";
import type {
  GeoShoppingBrandsResponse,
  GeoShoppingIssuesResponse,
  GeoShoppingMerchantsResponse,
  GeoShoppingParams,
  GeoShoppingProductsResponse,
} from "./types/geo-shopping.js";
import type {
  CreateGeoScanResponse,
  GeoScanListResponse,
  GeoScanResponse,
  ListGeoScansParams,
} from "./types/geo-scan.js";
import type {
  CreateGeoSequenceRequest,
  GeoSequenceDeleteResponse,
  GeoSequenceListResponse,
  GeoSequenceResponse,
  RunGeoSequenceResponse,
  UpdateGeoSequenceRequest,
} from "./types/geo-sequence.js";
import type { GeoEngineListResponse, GeoSettingsResponse, UpdateGeoSettingsRequest } from "./types/geo-settings.js";
import type {
  GeoIngestSetupResponse,
  GeoMcpAnalyticsResponse,
  GeoTrackedDomainsResponse,
  GeoTrackingStatusResponse,
  GeoMcpToolDetailResponse,
  GeoTrafficJourneyResponse,
  GeoTrafficJourneysResponse,
  GeoTrafficLogParams,
  GeoTrafficLogResponse,
  GeoTrafficOverviewResponse,
  GeoTrafficPagesParams,
  GeoTrafficPagesResponse,
  PostAgentReachResponse,
} from "./types/geo-traffic.js";
import type {
  GeoAnalyticsImportsResponse,
  GeoTrafficFilterParams,
  GeoTrafficJourneyStatsResponse,
  GeoWebAnalyticsBreakdownsResponse,
  GeoWebAnalyticsUtmParams,
  GeoWebAnalyticsUtmResponse,
  GeoWebAnalyticsResponse,
} from "./types/geo-web-analytics.js";
import type {
  GeoBingWebmasterResponse,
  GeoSearchConsoleAiPerformanceResponse,
  GeoSearchConsoleParams,
  GeoSearchConsoleResponse,
} from "./types/geo-search-engines.js";
import type {
  GeoContentCitationsResponse,
  GeoFanoutsResponse,
  GeoPromptFanoutsResponse,
  GeoPromptResultDetailResponse,
  GeoPromptResultSummariesResponse,
  GeoPromptResultSummaryParams,
  GeoVisibilityCompetitorDetailResponse,
  GeoVisibilityCompetitorShareResponse,
  GeoVisibilityLanguageShareResponse,
  GeoVisibilityOverviewResponse,
  GeoVisibilityTimeseriesResponse,
} from "./types/geo-visibility.js";
import type {
  CreateGeoShelfEntryInput,
  GeoCitedPlatformsResponse,
  GeoCitedSourceScoresResponse,
  GeoShelfEntryListResponse,
  GeoShelfEntryResponse,
  GeoShelfListResponse,
  ListGeoShelfInput,
  UpdateGeoShelfEntryInput,
} from "./types/geo-shelf.js";
import type {
  GeoWhatsNextItemRequest,
  GeoWhatsNextItemResponse,
  GeoWhatsNextResponse,
  MarkGeoWhatsNextDoneRequest,
} from "./types/geo-whats-next.js";
import type {
  CreateProjectRequest,
  ProjectDeleteResponse,
  ProjectListResponse,
  ProjectResponse,
  UpdateProjectRequest,
} from "./types/project.js";
import type {
  CommentedPostsResponse,
  PostCommentsResponse,
  ReplyToPostCommentResponse,
  ResolvePostCommentsResponse,
} from "./types/post-comment.js";
import type { RequestOptions, RequestTimeoutOptions } from "./types/request.js";
import type {
  CreateSitePostPreviewRequest,
  GetSiteDeploymentResponse,
  GetSiteResponse,
  ListSiteDeploymentsResponse,
  SitePostPreviewResponse,
  SitePublicationResponse,
  PublishSitePostOptions,
  PublishSitePostRequest,
  StartSiteDeploymentResponse,
} from "./types/site.js";
import type { CreditsResponse, WorkspaceContextResponse } from "./types/workspace.js";
import {
  describeApiError,
  NotraApiError,
  readApiErrorMessage,
  RetryableApiError,
  retryAfterSeconds,
} from "./utils/api-error.js";
import { withoutHiddenReadinessChecks } from "./utils/geo-agent-readiness.js";
import { appendQueryParams } from "./utils/query-params.js";
import { geoExportQuery } from "./utils/geo-export.js";
import type { GeoChecksExportResponse, GeoCitationsExportResponse, GeoExportParams } from "./types/geo-export.js";
import {
  activeWorkspaces,
  describeOrganizationError,
  InvalidWorkspaceSelectionError,
  isInvalidSelectionError,
} from "./utils/organization.js";
import { createRequestSignal, getToolLog } from "./utils/request-scope.js";
import { recordApiResponse } from "./utils/tool-log.js";

/** A failed response as an error, retryable when it names a Retry-After delay. */
function apiError(response: Response, message: string, body: unknown): NotraApiError {
  const retryAfter = retryAfterSeconds(response.headers.get("retry-after"));
  return retryAfter === undefined
    ? new NotraApiError(message, response.status, body)
    : new RetryableApiError(message, response.status, body, retryAfter);
}

function sitePath(siteId: string, suffix: string): string {
  return `/v1/sites/${encodeURIComponent(siteId)}${suffix}`;
}

function postPath(postId: string, suffix: string): string {
  return `/v1/posts/${encodeURIComponent(postId)}${suffix}`;
}

export const NOTRA_API_BASE = (process.env.NOTRA_API_BASE ?? "https://api.usenotra.com").replace(/\/+$/, "");

/**
 * Maps an `AbortSignal.timeout` abort (which can fire during the fetch call or
 * while reading the response body) to a readable error; returns undefined for
 * any other error so callers can fall through to their own handling.
 */
function asTimeoutError(error: unknown, timeoutMs: number, method: string): Error | undefined {
  if (error instanceof Error && error.name === "TimeoutError") {
    const message = `Notra API request timed out after ${timeoutMs / 1000}s`;
    // A write that timed out here may still finish on the API, so a blind
    // retry can do the work twice.
    return new Error(
      method === "GET" ? message : `${message}. The change may still complete; check its result before retrying.`,
    );
  }
  return undefined;
}

/**
 * Maps an abort (MCP client disconnect or caller cancellation) to a readable
 * error, so cancelled calls are not misreported as HTTP or parse failures.
 */
function asCancellationError(error: unknown): Error | undefined {
  if (error instanceof Error && error.name === "AbortError") {
    return new Error("Notra API request was cancelled");
  }
  return undefined;
}

function requestHeaders(auth: AuthContext, accept: string, withoutOrganization = false): Record<string, string> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${auth.token}`,
    Accept: accept,
  };
  // OAuth tokens are bound to their consent workspace; only API keys select one per request.
  if (auth.kind === "apiKey" && auth.organizationId && !withoutOrganization) {
    headers[ORGANIZATION_ID_HEADER] = auth.organizationId;
  }
  return headers;
}

function autopilotFindingPath(findingId: string) {
  return `/v1/autopilot/findings/${encodeURIComponent(findingId)}`;
}

function autopilotApprovalPath(itemId: string) {
  return `/v1/autopilot/approvals/${encodeURIComponent(itemId)}`;
}

function outreachPitchPath(pitchId: string) {
  return `/v1/autopilot/outreach/pitches/${encodeURIComponent(pitchId)}`;
}

/**
 * The workspaces an account API key can pick from, when the API rejected a
 * call because none is selected, so the error can name them. Undefined for
 * every other failure, or when the lookup fails.
 */
async function workspaceChoices(
  client: NotraClient,
  auth: AuthContext,
  data: unknown,
): Promise<Organization[] | undefined> {
  if (auth.kind !== "apiKey" || auth.organizationId) {
    return undefined;
  }
  if (!readApiErrorMessage(data)?.startsWith(ORGANIZATION_SELECTION_REQUIRED_ERROR)) {
    return undefined;
  }
  const context = await client
    .getWorkspaceContext(false, true, WORKSPACE_CHOICES_LOOKUP_TIMEOUT_MS)
    .catch(() => undefined);
  return context ? activeWorkspaces(context) : undefined;
}

function promptTranslationPath(language: string, promptId: string, suffix = "") {
  if (language === "." || language === "..") throw new Error("Provide a tracked language name");
  return `/prompts/translations/${encodeURIComponent(language)}/${encodeURIComponent(promptId)}${suffix}`;
}

export class NotraClient {
  private resolveAuth: () => AuthContext;
  private baseUrl: string;

  constructor(auth: string | AuthContext | (() => AuthContext), baseUrl: string = NOTRA_API_BASE) {
    if (typeof auth === "function") {
      this.resolveAuth = auth;
    } else {
      const fixed: AuthContext = typeof auth === "string" ? { kind: "apiKey", token: auth } : auth;
      this.resolveAuth = () => fixed;
    }
    this.baseUrl = baseUrl;
  }

  private get auth(): AuthContext {
    return this.resolveAuth();
  }

  private async request<T, B = undefined>(method: string, path: string, options?: RequestOptions<B>): Promise<T> {
    const url = new URL(`${this.baseUrl}${path}`);

    if (options?.params) {
      appendQueryParams(url, options.params);
    }

    const headers = requestHeaders(this.auth, "application/json", options?.withoutOrganization);
    const log = getToolLog();
    if (log) headers["X-Request-Id"] = log.requestId;
    if (options?.idempotencyKey) headers["Idempotency-Key"] = options.idempotencyKey;

    const timeoutMs = options?.timeoutMs ?? 30_000;
    const fetchOptions: RequestInit = { method, headers, signal: createRequestSignal(timeoutMs, options?.signal) };
    if (options?.body && (method === "POST" || method === "PATCH" || method === "PUT")) {
      headers["Content-Type"] = "application/json";
      fetchOptions.body = JSON.stringify(options.body);
    }

    let response: Response;
    try {
      response = await fetch(url.toString(), fetchOptions);
    } catch (error) {
      const timeout = asTimeoutError(error, timeoutMs, method);
      const cancelled = asCancellationError(error);
      recordApiResponse(undefined, timeout ? "timeout" : cancelled ? "cancelled" : "network_error");
      throw timeout ?? cancelled ?? error;
    }

    let data: unknown;
    try {
      data = await response.json();
    } catch (error) {
      const timeout = asTimeoutError(error, timeoutMs, method);
      if (timeout) {
        recordApiResponse(response, "timeout");
        throw timeout;
      }
      const cancelled = asCancellationError(error);
      if (cancelled) {
        recordApiResponse(response, "cancelled");
        throw cancelled;
      }
      recordApiResponse(response, response.ok ? "invalid_json" : "api_error");
      if (!response.ok) {
        throw apiError(
          response,
          describeApiError(response, undefined, (message) => message),
          undefined,
        );
      }
      throw new Error("Invalid JSON response from API");
    }

    if (!response.ok) {
      const auth = this.auth;
      const workspaces = await workspaceChoices(this, auth, data);
      recordApiResponse(response, "api_error");
      const message = describeApiError(response, data, (apiMessage) =>
        describeOrganizationError(apiMessage, auth, workspaces),
      );
      const apiMessage = readApiErrorMessage(data);
      if (apiMessage && isInvalidSelectionError(apiMessage, auth)) {
        throw new InvalidWorkspaceSelectionError(message);
      }
      throw apiError(response, message, data);
    }

    recordApiResponse(response);
    return data as T;
  }

  async getAutopilotStatus(projectId?: string): Promise<AutopilotStatusResponse> {
    return this.request<AutopilotStatusResponse>("GET", "/v1/autopilot/status", { params: { projectId } });
  }

  async startAutopilotRun(
    body: RunAutopilotRequest,
    idempotencyKey?: string,
    projectId?: string,
  ): Promise<StartAutopilotRunResponse> {
    return this.request<StartAutopilotRunResponse, RunAutopilotRequest>("POST", "/v1/autopilot/runs", {
      params: { projectId },
      body,
      idempotencyKey,
    });
  }

  async stopAutopilotRun(runId: string, projectId?: string): Promise<StopAutopilotRunResponse> {
    return this.request<StopAutopilotRunResponse>("POST", `/v1/autopilot/runs/${encodeURIComponent(runId)}/stop`, {
      params: { projectId },
    });
  }

  async startAutopilotWorkflowRun(
    workflowId: string,
    body: RunAutopilotWorkflowRequest = {},
    idempotencyKey?: string,
    projectId?: string,
  ): Promise<StartAutopilotWorkflowRunResponse> {
    return this.request<StartAutopilotWorkflowRunResponse, RunAutopilotWorkflowRequest>(
      "POST",
      `/v1/autopilot/workflows/${encodeURIComponent(workflowId)}/run`,
      { params: { projectId }, body: body.input === undefined ? undefined : body, idempotencyKey },
    );
  }

  async getAutopilotSettings(params: GetAutopilotSettingsParams): Promise<AutopilotApiObject> {
    return this.request<AutopilotApiObject>("GET", "/v1/autopilot/settings", { params });
  }

  async setupAutopilot(body: SetupAutopilotRequest, projectId: string): Promise<AutopilotApiObject> {
    return this.request<AutopilotApiObject, SetupAutopilotRequest>("POST", "/v1/autopilot/setup", {
      params: { projectId },
      body,
    });
  }

  async updateAutopilotSettings(body: UpdateAutopilotSettingsRequest, projectId?: string): Promise<AutopilotApiObject> {
    return this.request<AutopilotApiObject, UpdateAutopilotSettingsRequest>("PATCH", "/v1/autopilot/settings", {
      params: { projectId },
      body,
    });
  }

  async listAutopilotFindings(params: ListAutopilotFindingsParams): Promise<AutopilotApiObject> {
    return this.request<AutopilotApiObject>("GET", "/v1/autopilot/findings", { params });
  }

  async getAutopilotFinding(findingId: string, projectId?: string): Promise<AutopilotApiObject> {
    return this.request<AutopilotApiObject>("GET", autopilotFindingPath(findingId), { params: { projectId } });
  }

  async writeAutopilotFinding(findingId: string, projectId?: string, draftOnly?: true): Promise<AutopilotApiObject> {
    return this.request<AutopilotApiObject, { draftOnly: true }>("POST", `${autopilotFindingPath(findingId)}/write`, {
      params: { projectId },
      ...(draftOnly === true ? { body: { draftOnly } } : {}),
    });
  }

  async dismissAutopilotFinding(
    findingId: string,
    body: { reason?: string },
    projectId?: string,
  ): Promise<AutopilotApiObject> {
    return this.request<AutopilotApiObject, { reason?: string }>("POST", `${autopilotFindingPath(findingId)}/dismiss`, {
      params: { projectId },
      body,
    });
  }

  async mergeAutopilotFinding(
    findingId: string,
    body: { method?: "squash" | "merge" | "rebase"; headSha: string },
    projectId?: string,
  ): Promise<AutopilotApiObject> {
    return this.request<AutopilotApiObject, typeof body>("POST", `${autopilotFindingPath(findingId)}/merge`, {
      params: { projectId },
      body,
    });
  }

  async holdAutopilotFinding(findingId: string, projectId?: string): Promise<AutopilotApiObject> {
    return this.request<AutopilotApiObject>("POST", `${autopilotFindingPath(findingId)}/hold`, {
      params: { projectId },
    });
  }

  async requestAutopilotChanges(
    findingId: string,
    body: { instruction: string },
    projectId?: string,
  ): Promise<AutopilotApiObject> {
    return this.request<AutopilotApiObject, { instruction: string }>(
      "POST",
      `${autopilotFindingPath(findingId)}/request-changes`,
      { params: { projectId }, body },
    );
  }

  async claimAutopilotFinding(
    findingId: string,
    body: ClaimAutopilotFindingRequest,
    projectId?: string,
  ): Promise<AutopilotApiObject> {
    return this.request<AutopilotApiObject, ClaimAutopilotFindingRequest>(
      "POST",
      `${autopilotFindingPath(findingId)}/claim`,
      { params: { projectId }, body },
    );
  }

  async releaseAutopilotFinding(findingId: string, projectId?: string): Promise<AutopilotApiObject> {
    return this.request<AutopilotApiObject>("POST", `${autopilotFindingPath(findingId)}/release`, {
      params: { projectId },
    });
  }

  async reportAutopilotFindingShipped(
    findingId: string,
    body: ReportAutopilotFindingShippedRequest,
    projectId?: string,
  ): Promise<AutopilotApiObject> {
    return this.request<AutopilotApiObject, ReportAutopilotFindingShippedRequest>(
      "POST",
      `${autopilotFindingPath(findingId)}/shipped`,
      { params: { projectId }, body },
    );
  }

  async addAutopilotRule(body: { text: string }, projectId?: string): Promise<AutopilotApiObject> {
    return this.request<AutopilotApiObject, { text: string }>("POST", "/v1/autopilot/rules", {
      params: { projectId },
      body,
    });
  }

  async deleteAutopilotRule(ruleId: string, projectId?: string): Promise<AutopilotApiObject> {
    return this.request<AutopilotApiObject>("DELETE", `/v1/autopilot/rules/${encodeURIComponent(ruleId)}`, {
      params: { projectId },
    });
  }

  async setAutopilotWorkflowEnabled(
    workflowId: string,
    enabled: boolean,
    projectId?: string,
  ): Promise<AutopilotApiObject> {
    return this.request<AutopilotApiObject, { enabled: boolean }>(
      "PATCH",
      `/v1/autopilot/workflows/${encodeURIComponent(workflowId)}`,
      { params: { projectId }, body: { enabled } },
    );
  }

  async getAutopilotWorkflow(workflowId: string, projectId?: string): Promise<AutopilotApiObject> {
    return this.request<AutopilotApiObject>("GET", `/v1/autopilot/workflows/${encodeURIComponent(workflowId)}`, {
      params: { projectId },
    });
  }

  async createAutopilotWorkflow(body: AutopilotApiObject, projectId?: string): Promise<AutopilotApiObject> {
    return this.request<AutopilotApiObject, AutopilotApiObject>("POST", "/v1/autopilot/workflows", {
      body,
      params: { projectId },
    });
  }

  async updateAutopilotWorkflow(
    workflowId: string,
    body: AutopilotApiObject,
    projectId?: string,
  ): Promise<AutopilotApiObject> {
    return this.request<AutopilotApiObject, AutopilotApiObject>(
      "PUT",
      `/v1/autopilot/workflows/${encodeURIComponent(workflowId)}`,
      {
        body,
        params: { projectId },
      },
    );
  }

  async deleteAutopilotWorkflow(workflowId: string, projectId?: string): Promise<AutopilotApiObject> {
    return this.request<AutopilotApiObject>("DELETE", `/v1/autopilot/workflows/${encodeURIComponent(workflowId)}`, {
      params: { projectId },
    });
  }

  async listAutopilotRuns(params: { projectId?: string; limit?: number }): Promise<AutopilotApiObject> {
    return this.request<AutopilotApiObject>("GET", "/v1/autopilot/runs", { params });
  }

  async getAutopilotRun(runId: string, projectId?: string): Promise<AutopilotApiObject> {
    return this.request<AutopilotApiObject>("GET", `/v1/autopilot/runs/${encodeURIComponent(runId)}`, {
      params: { projectId },
    });
  }

  async getAutopilotBrief(params: { projectId?: string; date?: string }): Promise<AutopilotApiObject> {
    return this.request<AutopilotApiObject>("GET", "/v1/autopilot/brief", { params });
  }

  async listAutopilotApprovals(params: { projectId?: string; limit?: number }): Promise<AutopilotApiObject> {
    return this.request<AutopilotApiObject>("GET", "/v1/autopilot/approvals", { params });
  }

  async approveAutopilotItem(
    itemId: string,
    body: ApproveAutopilotItemRequest,
    projectId?: string,
  ): Promise<AutopilotApiObject> {
    return this.request<AutopilotApiObject, ApproveAutopilotItemRequest>(
      "POST",
      `${autopilotApprovalPath(itemId)}/approve`,
      { params: { projectId }, body },
    );
  }

  async declineAutopilotItem(
    itemId: string,
    body: DeclineAutopilotItemRequest,
    projectId?: string,
  ): Promise<AutopilotApiObject> {
    return this.request<AutopilotApiObject, DeclineAutopilotItemRequest>(
      "POST",
      `${autopilotApprovalPath(itemId)}/decline`,
      { params: { projectId }, body },
    );
  }

  async listOutreachPitches(params: ListOutreachPitchesParams): Promise<AutopilotApiObject> {
    return this.request<AutopilotApiObject>("GET", "/v1/autopilot/outreach/pitches", { params });
  }

  async logOutreachContact(body: LogOutreachContactRequest, projectId?: string): Promise<AutopilotApiObject> {
    return this.request<AutopilotApiObject, LogOutreachContactRequest>("POST", "/v1/autopilot/outreach/pitches", {
      params: { projectId },
      body,
    });
  }

  async getOutreachPitch(pitchId: string, projectId?: string): Promise<AutopilotApiObject> {
    return this.request<AutopilotApiObject>("GET", outreachPitchPath(pitchId), { params: { projectId } });
  }

  async editOutreachPitch(
    pitchId: string,
    body: EditOutreachPitchRequest,
    projectId?: string,
  ): Promise<AutopilotApiObject> {
    return this.request<AutopilotApiObject, EditOutreachPitchRequest>("PATCH", outreachPitchPath(pitchId), {
      params: { projectId },
      body,
    });
  }

  async sendOutreachPitch(pitchId: string, body: { sendAt?: string }, projectId?: string): Promise<AutopilotApiObject> {
    return this.request<AutopilotApiObject, { sendAt?: string }>("POST", `${outreachPitchPath(pitchId)}/send`, {
      params: { projectId },
      body,
    });
  }

  async cancelOutreachPitch(pitchId: string, projectId?: string): Promise<AutopilotApiObject> {
    return this.request<AutopilotApiObject>("POST", `${outreachPitchPath(pitchId)}/cancel`, { params: { projectId } });
  }

  async markOutreachPitchSent(pitchId: string, projectId?: string): Promise<AutopilotApiObject> {
    return this.request<AutopilotApiObject>("POST", `${outreachPitchPath(pitchId)}/mark-sent`, {
      params: { projectId },
    });
  }

  async markOutreachPitchListed(pitchId: string, projectId?: string): Promise<AutopilotApiObject> {
    return this.request<AutopilotApiObject>("POST", `${outreachPitchPath(pitchId)}/mark-listed`, {
      params: { projectId },
    });
  }

  async laterOutreachPitch(pitchId: string, projectId?: string): Promise<AutopilotApiObject> {
    return this.request<AutopilotApiObject>("POST", `${outreachPitchPath(pitchId)}/later`, { params: { projectId } });
  }

  async undoLaterOutreachPitch(pitchId: string, projectId?: string): Promise<AutopilotApiObject> {
    return this.request<AutopilotApiObject>("DELETE", `${outreachPitchPath(pitchId)}/later`, { params: { projectId } });
  }

  async updateOutreachPitchDetails(
    pitchId: string,
    body: UpdateOutreachPitchDetailsRequest,
    projectId?: string,
  ): Promise<AutopilotApiObject> {
    return this.request<AutopilotApiObject, UpdateOutreachPitchDetailsRequest>(
      "PATCH",
      `${outreachPitchPath(pitchId)}/details`,
      { params: { projectId }, body },
    );
  }

  async deleteOutreachPitch(pitchId: string, projectId?: string): Promise<AutopilotApiObject> {
    return this.request<AutopilotApiObject>("DELETE", outreachPitchPath(pitchId), { params: { projectId } });
  }

  async getOutreachMailbox(projectId?: string): Promise<AutopilotApiObject> {
    return this.request<AutopilotApiObject>("GET", "/v1/autopilot/outreach/mailbox", { params: { projectId } });
  }

  async disconnectOutreachMailbox(projectId?: string): Promise<AutopilotApiObject> {
    return this.request<AutopilotApiObject>("DELETE", "/v1/autopilot/outreach/mailbox", { params: { projectId } });
  }

  async listPosts(params?: ListPostsParams): Promise<PostListResponse> {
    return this.request<PostListResponse>("GET", "/v1/posts", {
      params,
    });
  }

  async listPostAuthors() {
    return this.request<unknown>("GET", "/v1/posts/authors");
  }

  async getPost(postId: string): Promise<PostWithSyncResponse> {
    const data = await this.request<PostWithSyncResponse>("GET", `/v1/posts/${encodeURIComponent(postId)}`);
    if (!data.post) {
      throw new Error(`Post not found: ${postId}`);
    }
    return data;
  }

  async getPostAgentReach(postId: string, params?: GeoWindowParams): Promise<PostAgentReachResponse> {
    return this.request<PostAgentReachResponse>("GET", `/v1/posts/${encodeURIComponent(postId)}/agent-reach`, {
      params,
    });
  }

  async getSite(siteId: string): Promise<GetSiteResponse> {
    return this.request<GetSiteResponse>("GET", sitePath(siteId, ""));
  }

  async listSiteDeployments(siteId: string, params?: { limit?: number }): Promise<ListSiteDeploymentsResponse> {
    return this.request<ListSiteDeploymentsResponse>("GET", sitePath(siteId, "/deployments"), { params });
  }

  async getSiteDeployment(siteId: string, deploymentId: string): Promise<GetSiteDeploymentResponse> {
    return this.request<GetSiteDeploymentResponse>(
      "GET",
      sitePath(siteId, `/deployments/${encodeURIComponent(deploymentId)}`),
    );
  }

  async startSiteDeployment(siteId: string): Promise<StartSiteDeploymentResponse> {
    return this.request<StartSiteDeploymentResponse>("POST", sitePath(siteId, "/deployments"), {
      timeoutMs: SITE_WRITE_TIMEOUT_MS,
    });
  }

  async redeploySiteDeployment(siteId: string, deploymentId: string): Promise<StartSiteDeploymentResponse> {
    return this.request<StartSiteDeploymentResponse>(
      "POST",
      sitePath(siteId, `/deployments/${encodeURIComponent(deploymentId)}/redeploy`),
      { timeoutMs: SITE_WRITE_TIMEOUT_MS },
    );
  }

  async createSitePostPreview(siteId: string, body: CreateSitePostPreviewRequest): Promise<SitePostPreviewResponse> {
    return this.request<SitePostPreviewResponse, CreateSitePostPreviewRequest>(
      "POST",
      sitePath(siteId, "/post-previews"),
      { body, timeoutMs: SITE_WRITE_TIMEOUT_MS },
    );
  }

  async listCommentedPosts(params: { link?: string; page?: number; limit?: number }): Promise<CommentedPostsResponse> {
    return this.request<CommentedPostsResponse>("GET", "/v1/post-comments", { params });
  }

  async listPostComments(postId: string, status?: "open" | "all"): Promise<PostCommentsResponse> {
    return this.request<PostCommentsResponse>("GET", `/v1/posts/${encodeURIComponent(postId)}/comments`, {
      params: status ? { status } : undefined,
    });
  }

  async resolvePostComments(postId: string, threadIds: string[]): Promise<ResolvePostCommentsResponse> {
    return this.request<ResolvePostCommentsResponse, { threadIds: string[] }>(
      "POST",
      `/v1/posts/${encodeURIComponent(postId)}/comments/resolve`,
      { body: { threadIds } },
    );
  }

  async replyToPostComment(postId: string, threadId: string, body: string): Promise<ReplyToPostCommentResponse> {
    return this.request<ReplyToPostCommentResponse, { body: string }>(
      "POST",
      `/v1/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(threadId)}/replies`,
      { body: { body } },
    );
  }

  async getSitePostPreview(siteId: string, postId: string, timeoutMs = 30_000): Promise<SitePostPreviewResponse> {
    return this.request<SitePostPreviewResponse>(
      "GET",
      sitePath(siteId, `/post-previews/${encodeURIComponent(postId)}`),
      { timeoutMs },
    );
  }

  async publishPostToSite(
    siteId: string,
    postId: string,
    options: PublishSitePostOptions = {},
    timeoutMs = 30_000,
  ): Promise<SitePublicationResponse> {
    const { autoMerge, updateExisting } = options;
    return this.request<SitePublicationResponse, PublishSitePostRequest>("POST", sitePath(siteId, "/publications"), {
      body: {
        postId,
        ...(autoMerge !== undefined && { autoMerge }),
        ...(updateExisting !== undefined && { updateExisting }),
      },
      timeoutMs,
    });
  }

  async getSitePublication(siteId: string, postId: string, timeoutMs = 30_000): Promise<SitePublicationResponse> {
    return this.request<SitePublicationResponse>(
      "GET",
      sitePath(siteId, `/publications/${encodeURIComponent(postId)}`),
      { timeoutMs },
    );
  }

  async updatePost(postId: string, body: UpdatePostRequest): Promise<UpdatePostResponse> {
    return this.request<UpdatePostResponse, UpdatePostRequest>("PATCH", `/v1/posts/${encodeURIComponent(postId)}`, {
      body,
    });
  }

  async deletePost(postId: string): Promise<PostDeleteResponse> {
    return this.request<PostDeleteResponse>("DELETE", `/v1/posts/${encodeURIComponent(postId)}`);
  }

  async createPost(body: CreatePostRequest, idempotencyKey?: string): Promise<PostResponse> {
    return this.request<PostResponse, CreatePostRequest>("POST", "/v1/posts", { body, idempotencyKey });
  }

  async generatePost(body: GeneratePostRequest, idempotencyKey?: string): Promise<GeneratePostResponse> {
    return this.request<GeneratePostResponse, GeneratePostRequest>("POST", "/v1/posts/generate", {
      body,
      idempotencyKey,
    });
  }

  async uploadPostImage(body: UploadPostImageRequest): Promise<UploadPostImageResponse> {
    return this.request<UploadPostImageResponse, UploadPostImageRequest>("POST", "/v1/posts/images", {
      body,
      timeoutMs: POST_IMAGE_UPLOAD_TIMEOUT_MS,
    });
  }

  async createPostPullRequest(
    postId: string,
    body: CreatePostPullRequestRequest,
  ): Promise<CreatePostPullRequestResponse> {
    return this.request<CreatePostPullRequestResponse, CreatePostPullRequestRequest>(
      "POST",
      `/v1/posts/${encodeURIComponent(postId)}/pull-request`,
      { body, timeoutMs: POST_PULL_REQUEST_TIMEOUT_MS },
    );
  }

  async getPostGenerationStatus(jobId: string): Promise<PostGenerationStatusResponse> {
    return this.request<PostGenerationStatusResponse>("GET", `/v1/posts/generate/${encodeURIComponent(jobId)}`);
  }

  async getPostSchedule(postId: string): Promise<PostScheduleResponse> {
    return this.request<PostScheduleResponse>("GET", `/v1/posts/${encodeURIComponent(postId)}/schedule`);
  }

  async schedulePost(postId: string, body: SchedulePostRequest): Promise<PostScheduleResponse> {
    return this.request<PostScheduleResponse, SchedulePostRequest>(
      "POST",
      `/v1/posts/${encodeURIComponent(postId)}/schedule`,
      { body },
    );
  }

  async cancelPostSchedule(postId: string, withdraw?: boolean): Promise<CancelPostScheduleResponse> {
    return this.request<CancelPostScheduleResponse>("DELETE", `/v1/posts/${encodeURIComponent(postId)}/schedule`, {
      params: { withdraw },
    });
  }

  async listBrandIdentities(): Promise<BrandIdentityListResponse> {
    return this.request<BrandIdentityListResponse>("GET", "/v1/brand-identities");
  }

  async getBrandIdentity(brandIdentityId: string): Promise<BrandIdentityResponse> {
    const data = await this.request<BrandIdentityResponse>(
      "GET",
      `/v1/brand-identities/${encodeURIComponent(brandIdentityId)}`,
    );
    if (!data.brandIdentity) {
      throw new Error(`Brand identity not found: ${brandIdentityId}`);
    }
    return data;
  }

  async updateBrandIdentity(brandIdentityId: string, body: UpdateBrandIdentityRequest): Promise<BrandIdentityResponse> {
    return this.request<BrandIdentityResponse, UpdateBrandIdentityRequest>(
      "PATCH",
      `/v1/brand-identities/${encodeURIComponent(brandIdentityId)}`,
      { body },
    );
  }

  async deleteBrandIdentity(brandIdentityId: string): Promise<BrandIdentityDeleteResponse> {
    return this.request<BrandIdentityDeleteResponse>(
      "DELETE",
      `/v1/brand-identities/${encodeURIComponent(brandIdentityId)}`,
    );
  }

  async listBrandColors(brandIdentityId: string): Promise<BrandColorListResponse> {
    return this.request<BrandColorListResponse>(
      "GET",
      `/v1/brand-identities/${encodeURIComponent(brandIdentityId)}/colors`,
    );
  }

  async createBrandColor(brandIdentityId: string, body: CreateBrandColorRequest): Promise<BrandColorResponse> {
    return this.request<BrandColorResponse, CreateBrandColorRequest>(
      "POST",
      `/v1/brand-identities/${encodeURIComponent(brandIdentityId)}/colors`,
      { body },
    );
  }

  async updateBrandColor(
    brandIdentityId: string,
    colorId: string,
    body: UpdateBrandColorRequest,
  ): Promise<BrandColorResponse> {
    return this.request<BrandColorResponse, UpdateBrandColorRequest>(
      "PATCH",
      `/v1/brand-identities/${encodeURIComponent(brandIdentityId)}/colors/${encodeURIComponent(colorId)}`,
      { body },
    );
  }

  async deleteBrandColor(brandIdentityId: string, colorId: string): Promise<BrandColorDeleteResponse> {
    return this.request<BrandColorDeleteResponse>(
      "DELETE",
      `/v1/brand-identities/${encodeURIComponent(brandIdentityId)}/colors/${encodeURIComponent(colorId)}`,
    );
  }

  async generateBrandIdentity(body: GenerateBrandIdentityRequest): Promise<GenerateBrandIdentityResponse> {
    return this.request<GenerateBrandIdentityResponse, GenerateBrandIdentityRequest>(
      "POST",
      "/v1/brand-identities/generate",
      { body },
    );
  }

  async getBrandIdentityGenerationStatus(jobId: string): Promise<BrandIdentityGenerationStatusResponse> {
    return this.request<BrandIdentityGenerationStatusResponse>(
      "GET",
      `/v1/brand-identities/generate/${encodeURIComponent(jobId)}`,
    );
  }

  async listIntegrations(): Promise<IntegrationsListResponse> {
    return this.request<IntegrationsListResponse>("GET", "/v1/integrations");
  }

  async listSocialAccounts() {
    return this.request<SocialAccountListResponse>("GET", "/v1/integrations/social-accounts");
  }

  async listGithubRepositoryCatalog() {
    return this.request<RepositoryCatalogResponse>("GET", "/v1/integrations/github/catalog");
  }

  async selectGithubRepositories(body: SelectRepositoriesRequest) {
    return this.request<SelectRepositoriesResponse, SelectRepositoriesRequest>(
      "POST",
      "/v1/integrations/github/selection",
      { body },
    );
  }

  async listRepositorySettings() {
    return this.request<RepositoryListResponse>("GET", "/v1/integrations/github/repositories");
  }

  async updateRepositorySettings(integrationId: string, body: UpdateRepositoryRequest) {
    return this.request<RepositoryResponse, UpdateRepositoryRequest>(
      "PATCH",
      `/v1/integrations/github/${encodeURIComponent(integrationId)}`,
      { body },
    );
  }

  async listPostSchedules(params: Omit<z.infer<typeof listPostSchedulesSchema>, "cursor" | "limit">) {
    return this.request<PostScheduleListResponse>("GET", "/v1/post-schedules", { params });
  }

  async listAutomationRuns(params: z.infer<typeof listAutomationRunsSchema>) {
    return this.request<AutomationRunListResponse>("GET", "/v1/schedules/runs", { params });
  }

  async createGithubIntegration(body: CreateGithubIntegrationRequest): Promise<CreateGithubIntegrationResponse> {
    return this.request<CreateGithubIntegrationResponse, CreateGithubIntegrationRequest>(
      "POST",
      "/v1/integrations/github",
      { body },
    );
  }

  async listGithubActivity(integrationId: string, params?: ListGithubActivityParams): Promise<GithubActivityResponse> {
    return this.request<GithubActivityResponse>(
      "GET",
      `/v1/integrations/github/${encodeURIComponent(integrationId)}/activity`,
      { params },
    );
  }

  async deleteIntegration(integrationId: string): Promise<IntegrationDeleteResponse> {
    return this.request<IntegrationDeleteResponse>("DELETE", `/v1/integrations/${encodeURIComponent(integrationId)}`);
  }

  async listSchedules(params?: ListSchedulesParams): Promise<ScheduleListResponse> {
    return this.request<ScheduleListResponse>("GET", "/v1/schedules", {
      params,
    });
  }

  async createSchedule(body: CreateScheduleRequest): Promise<ScheduleResponse> {
    return this.request<ScheduleResponse, CreateScheduleRequest>("POST", "/v1/schedules", { body });
  }

  async updateSchedule(scheduleId: string, body: UpdateScheduleRequest): Promise<ScheduleResponse> {
    return this.request<ScheduleResponse, UpdateScheduleRequest>(
      "PATCH",
      `/v1/schedules/${encodeURIComponent(scheduleId)}`,
      { body },
    );
  }

  async deleteSchedule(scheduleId: string): Promise<ScheduleDeleteResponse> {
    return this.request<ScheduleDeleteResponse>("DELETE", `/v1/schedules/${encodeURIComponent(scheduleId)}`);
  }

  async runSchedule(scheduleId: string): Promise<RunScheduleResponse> {
    return this.request<RunScheduleResponse>("POST", `/v1/schedules/${encodeURIComponent(scheduleId)}/run`);
  }

  async listScheduleRuns(scheduleId: string, params?: ListScheduleRunsParams): Promise<ScheduleRunListResponse> {
    return this.request<ScheduleRunListResponse>("GET", `/v1/schedules/${encodeURIComponent(scheduleId)}/runs`, {
      params,
    });
  }

  async listSites(): Promise<SiteListResponse> {
    return this.request<SiteListResponse>("GET", "/v1/sites");
  }

  async listSiteAuthors(siteId: string): Promise<SiteAuthorsResponse> {
    return this.request<SiteAuthorsResponse>("GET", `/v1/sites/${encodeURIComponent(siteId)}/authors`);
  }

  async upsertSiteAuthor(
    siteId: string,
    authorId: string,
    body: UpsertSiteAuthorRequest,
  ): Promise<SiteAuthorsResponse> {
    return this.request<SiteAuthorsResponse, UpsertSiteAuthorRequest>(
      "PUT",
      `/v1/sites/${encodeURIComponent(siteId)}/authors/${encodeURIComponent(authorId)}`,
      { body },
    );
  }

  async deleteSiteAuthor(siteId: string, authorId: string, force?: boolean): Promise<SiteAuthorsResponse> {
    return this.request<SiteAuthorsResponse>(
      "DELETE",
      `/v1/sites/${encodeURIComponent(siteId)}/authors/${encodeURIComponent(authorId)}`,
      { params: force ? { force: "true" } : undefined },
    );
  }

  async importSiteAuthors(siteId: string, body: ImportSiteAuthorsRequest): Promise<ImportSiteAuthorsResponse> {
    return this.request<ImportSiteAuthorsResponse, ImportSiteAuthorsRequest>(
      "POST",
      `/v1/sites/${encodeURIComponent(siteId)}/authors/import`,
      { body },
    );
  }

  async setSiteAuthorPage(siteId: string, body: SetSiteAuthorPageRequest): Promise<SiteAuthorsResponse> {
    return this.request<SiteAuthorsResponse, SetSiteAuthorPageRequest>(
      "PATCH",
      `/v1/sites/${encodeURIComponent(siteId)}/author-page`,
      { body },
    );
  }

  async updateSiteSections(siteId: string, body: SiteSections): Promise<UpdateSiteSectionsResponse> {
    return this.request<UpdateSiteSectionsResponse, SiteSections>(
      "PATCH",
      `/v1/sites/${encodeURIComponent(siteId)}/sections`,
      { body },
    );
  }

  async getSiteBranding(siteId: string): Promise<SiteBrandingResponse> {
    return this.request<SiteBrandingResponse>("GET", sitePath(siteId, "/branding"), {
      timeoutMs: SITE_WRITE_TIMEOUT_MS,
    });
  }

  async updateSiteBranding(siteId: string, body: UpdateSiteBrandingRequest): Promise<SiteBrandingResponse> {
    return this.request<SiteBrandingResponse, UpdateSiteBrandingRequest>("PATCH", sitePath(siteId, "/branding"), {
      body,
      timeoutMs: SITE_WRITE_TIMEOUT_MS,
    });
  }

  async uploadSiteImage(siteId: string, body: UploadSiteImageRequest): Promise<UploadSiteImageResponse> {
    return this.request<UploadSiteImageResponse, UploadSiteImageRequest>("POST", sitePath(siteId, "/images"), {
      body,
      timeoutMs: POST_IMAGE_UPLOAD_TIMEOUT_MS,
    });
  }

  async publishSiteDesign(siteId: string, body: PublishSiteDesignRequest): Promise<PublishSiteDesignResponse> {
    return this.request<PublishSiteDesignResponse, PublishSiteDesignRequest>(
      "POST",
      `/v1/sites/${encodeURIComponent(siteId)}/publish`,
      { body, timeoutMs: 120_000 },
    );
  }

  async publishHostedPost(siteId: string, postId: string, body: HostedPostRequest, idempotencyKey?: string) {
    return this.request<HostedPostResponse, HostedPostRequest>(
      "POST",
      sitePath(siteId, `/hosted-posts/${encodeURIComponent(postId)}/publish`),
      { body, idempotencyKey, timeoutMs: SITE_WRITE_TIMEOUT_MS },
    );
  }

  async unpublishHostedPost(siteId: string, postId: string, body: HostedPostRequest, idempotencyKey?: string) {
    return this.request<HostedPostResponse, HostedPostRequest>(
      "POST",
      sitePath(siteId, `/hosted-posts/${encodeURIComponent(postId)}/unpublish`),
      { body, idempotencyKey, timeoutMs: SITE_WRITE_TIMEOUT_MS },
    );
  }

  async addSiteDomain(siteId: string, body: AddDomainRequest, idempotencyKey?: string) {
    return this.request<{ id: string; hostname: string }, AddDomainRequest>("POST", sitePath(siteId, "/domains"), {
      body,
      idempotencyKey,
      timeoutMs: SITE_WRITE_TIMEOUT_MS,
    });
  }

  async connectSiteDomain(siteId: string, domainId: string, idempotencyKey?: string) {
    return this.request<{ status: "ready" | "unsupported" | "unavailable"; applyUrl?: string }, Record<string, never>>(
      "POST",
      sitePath(siteId, `/domains/${encodeURIComponent(domainId)}/connect`),
      {
        body: {},
        idempotencyKey,
        timeoutMs: SITE_WRITE_TIMEOUT_MS,
      },
    );
  }

  async recheckSiteDomain(siteId: string, domainId: string, idempotencyKey?: string) {
    return this.request<{ status: string; rebuilding: boolean }, Record<string, never>>(
      "POST",
      sitePath(siteId, `/domains/${encodeURIComponent(domainId)}/recheck`),
      {
        body: {},
        idempotencyKey,
        timeoutMs: SITE_WRITE_TIMEOUT_MS,
      },
    );
  }

  async removeSiteDomain(siteId: string, domainId: string, idempotencyKey?: string) {
    return this.request<PublishingDone>("DELETE", sitePath(siteId, `/domains/${encodeURIComponent(domainId)}`), {
      idempotencyKey,
      timeoutMs: SITE_WRITE_TIMEOUT_MS,
    });
  }

  async rollbackSiteDeployment(siteId: string, deploymentId: string, idempotencyKey?: string) {
    return this.request<PublishingDone, Record<string, never>>(
      "POST",
      sitePath(siteId, `/deployments/${encodeURIComponent(deploymentId)}/rollback`),
      { body: {}, idempotencyKey, timeoutMs: SITE_WRITE_TIMEOUT_MS },
    );
  }

  async promoteSiteDeployment(siteId: string, idempotencyKey?: string) {
    return this.request<PublishingDone, Record<string, never>>("POST", sitePath(siteId, "/deployments/promote"), {
      body: {},
      idempotencyKey,
      timeoutMs: SITE_WRITE_TIMEOUT_MS,
    });
  }

  async listSiteDesignVersions(siteId: string) {
    return this.request<DesignVersionsResponse>("GET", sitePath(siteId, "/design-versions"));
  }

  async restoreSiteDesignVersion(siteId: string, versionId: string, idempotencyKey?: string) {
    return this.request<PublishingDone, Record<string, never>>(
      "POST",
      sitePath(siteId, `/design-versions/${encodeURIComponent(versionId)}/restore`),
      { body: {}, idempotencyKey, timeoutMs: SITE_WRITE_TIMEOUT_MS },
    );
  }

  async getPostPullRequest(postId: string) {
    return this.request<PostReviewResponse>("GET", postPath(postId, "/pull-request"), {
      timeoutMs: SITE_WRITE_TIMEOUT_MS,
    });
  }

  async mergePostPullRequest(postId: string, body: MergePostRequest, idempotencyKey?: string) {
    return this.request<{ outcome: "merged" | "refused" | "changed" | "waiting" }, MergePostRequest>(
      "POST",
      postPath(postId, "/pull-request/merge"),
      {
        body,
        idempotencyKey,
        timeoutMs: SITE_WRITE_TIMEOUT_MS,
      },
    );
  }

  async publishPostNow(postId: string, idempotencyKey?: string) {
    return this.request<PostScheduleResponse, Record<string, never>>(
      "POST",
      postPath(postId, "/schedule/publish-now"),
      {
        body: {},
        idempotencyKey,
        timeoutMs: SITE_WRITE_TIMEOUT_MS,
      },
    );
  }

  async retryPostSchedule(scheduledPublicationId: string, body: RetryScheduleRequest, idempotencyKey?: string) {
    return this.request<PostScheduleResponse, RetryScheduleRequest>(
      "POST",
      `/v1/post-schedules/${encodeURIComponent(scheduledPublicationId)}/retry`,
      { body, idempotencyKey, timeoutMs: SITE_WRITE_TIMEOUT_MS },
    );
  }

  async listPostVersions(postId: string, params?: { cursor?: number; limit?: number }) {
    return this.request<PostVersionsResponse>("GET", postPath(postId, "/versions"), { params });
  }

  async getPostVersion(postId: string, versionId: string) {
    return this.request<PostVersionResponse>("GET", postPath(postId, `/versions/${encodeURIComponent(versionId)}`));
  }

  async restorePostVersion(postId: string, versionId: string, body: RestoreVersionRequest, idempotencyKey?: string) {
    return this.request<{ postId: string; revision: number }, RestoreVersionRequest>(
      "POST",
      postPath(postId, `/versions/${encodeURIComponent(versionId)}/restore`),
      { body, idempotencyKey, timeoutMs: SITE_WRITE_TIMEOUT_MS },
    );
  }

  async listSkills(): Promise<ListSkillsResponse> {
    return this.request<ListSkillsResponse>("GET", "/v1/skills");
  }

  async createSkill(body: CreateSkillRequest): Promise<SkillResponse> {
    return this.request<SkillResponse, CreateSkillRequest>("POST", "/v1/skills", { body });
  }

  async getSkill(name: string): Promise<SkillResponse> {
    return this.request<SkillResponse>("GET", `/v1/skills/${encodeURIComponent(name)}`);
  }

  async updateSkill(name: string, body: UpdateSkillRequest): Promise<SkillResponse> {
    return this.request<SkillResponse, UpdateSkillRequest>("PATCH", `/v1/skills/${encodeURIComponent(name)}`, { body });
  }

  async deleteSkill(name: string): Promise<DeleteSkillResponse> {
    return this.request<DeleteSkillResponse>("DELETE", `/v1/skills/${encodeURIComponent(name)}`);
  }

  async listEventTriggers(params?: ListEventTriggersParams): Promise<EventTriggerListResponse> {
    return this.request<EventTriggerListResponse>("GET", "/v1/event-triggers", { params });
  }

  async createEventTrigger(body: EventTriggerRequest): Promise<EventTriggerResponse> {
    return this.request<EventTriggerResponse, EventTriggerRequest>("POST", "/v1/event-triggers", { body });
  }

  async getEventTrigger(triggerId: string): Promise<EventTriggerResponse> {
    return this.request<EventTriggerResponse>("GET", `/v1/event-triggers/${encodeURIComponent(triggerId)}`);
  }

  async updateEventTrigger(triggerId: string, body: EventTriggerRequest): Promise<EventTriggerResponse> {
    return this.request<EventTriggerResponse, EventTriggerRequest>(
      "PATCH",
      `/v1/event-triggers/${encodeURIComponent(triggerId)}`,
      { body },
    );
  }

  async deleteEventTrigger(triggerId: string): Promise<EventTriggerDeleteResponse> {
    return this.request<EventTriggerDeleteResponse>("DELETE", `/v1/event-triggers/${encodeURIComponent(triggerId)}`);
  }

  async listWebhookEndpoints(): Promise<WebhookEndpointListResponse> {
    return this.request<WebhookEndpointListResponse>("GET", "/v1/webhooks");
  }

  async createWebhookEndpoint(body: CreateWebhookEndpointRequest): Promise<CreateWebhookEndpointResponse> {
    return this.request<CreateWebhookEndpointResponse, CreateWebhookEndpointRequest>("POST", "/v1/webhooks", { body });
  }

  async deleteWebhookEndpoint(endpointId: string): Promise<WebhookIdResponse> {
    return this.request<WebhookIdResponse>("DELETE", `/v1/webhooks/${encodeURIComponent(endpointId)}`);
  }

  async listWebhookDeliveries(params?: ListWebhookDeliveriesParams): Promise<WebhookDeliveryListResponse> {
    return this.request<WebhookDeliveryListResponse>("GET", "/v1/webhooks/deliveries", { params });
  }

  async getWebhookDelivery(deliveryId: string): Promise<WebhookDeliveryResponse> {
    return this.request<WebhookDeliveryResponse>("GET", `/v1/webhooks/deliveries/${encodeURIComponent(deliveryId)}`);
  }

  async retryWebhookDelivery(deliveryId: string): Promise<WebhookIdResponse> {
    return this.request<WebhookIdResponse>("POST", `/v1/webhooks/deliveries/${encodeURIComponent(deliveryId)}/retry`);
  }

  async listEvents(params?: ListEventsParams): Promise<EventListResponse> {
    return this.request<EventListResponse>("GET", "/v1/events", { params });
  }

  async listEventTypes(): Promise<EventCatalogResponse> {
    return this.request<EventCatalogResponse>("GET", "/v1/events/catalog");
  }

  async subscribeEvents(body: SubscribeEventsRequest): Promise<SubscribeEventsResponse> {
    return this.request<SubscribeEventsResponse, SubscribeEventsRequest>("POST", "/v1/events/subscriptions", {
      body,
      timeoutMs: 15_000,
    });
  }

  async unsubscribeEvents(body: UnsubscribeEventsRequest): Promise<Record<string, never>> {
    return this.request<Record<string, never>, UnsubscribeEventsRequest>(
      "POST",
      "/v1/events/subscriptions/unsubscribe",
      { body },
    );
  }

  async listFeedback(params?: ListFeedbackParams): Promise<FeedbackListResponse> {
    return this.request<FeedbackListResponse>("GET", "/v1/feedback", { params });
  }

  async getFeedback(feedbackId: string): Promise<FeedbackResponse> {
    return this.request<FeedbackResponse>("GET", `/v1/feedback/${encodeURIComponent(feedbackId)}`);
  }

  async updateFeedback(feedbackId: string, body: UpdateFeedbackRequest): Promise<FeedbackResponse> {
    return this.request<FeedbackResponse, UpdateFeedbackRequest>(
      "PATCH",
      `/v1/feedback/${encodeURIComponent(feedbackId)}`,
      { body },
    );
  }

  private geoPath(projectId: string, suffix: string): string {
    return `/v1/projects/${encodeURIComponent(projectId)}/geo${suffix}`;
  }

  async listProjects(): Promise<ProjectListResponse> {
    return this.request<ProjectListResponse>("GET", "/v1/projects");
  }

  async getWorkspaceContext(
    includePending = false,
    withoutOrganization = false,
    timeoutMs?: number,
  ): Promise<WorkspaceContextResponse> {
    return this.request<WorkspaceContextResponse>("GET", "/v1/me/workspaces", {
      params: includePending ? { includePending: true } : undefined,
      withoutOrganization,
      timeoutMs,
    });
  }

  async getNotificationSettings() {
    return notificationSettings.parse(await this.request("GET", "/v1/settings/notifications"));
  }

  async updateNotificationSettings(body: NotificationUpdate) {
    return notificationSettings.parse(await this.request("PATCH", "/v1/settings/notifications", { body }));
  }

  async getCredits(): Promise<CreditsResponse> {
    return this.request<CreditsResponse>("GET", "/v1/me/credits");
  }

  async createProject(body: CreateProjectRequest): Promise<ProjectResponse> {
    return this.request<ProjectResponse, CreateProjectRequest>("POST", "/v1/projects", {
      body,
      timeoutMs: GEO_LONG_RUNNING_TIMEOUT_MS,
    });
  }

  async getProject(projectId: string): Promise<ProjectResponse> {
    return this.request<ProjectResponse>("GET", `/v1/projects/${encodeURIComponent(projectId)}`);
  }

  async updateProject(projectId: string, body: UpdateProjectRequest): Promise<ProjectResponse> {
    return this.request<ProjectResponse, UpdateProjectRequest>(
      "PATCH",
      `/v1/projects/${encodeURIComponent(projectId)}`,
      { body },
    );
  }

  async deleteProject(projectId: string): Promise<ProjectDeleteResponse> {
    return this.request<ProjectDeleteResponse>("DELETE", `/v1/projects/${encodeURIComponent(projectId)}`);
  }

  async getGeoSettings(projectId: string, options?: RequestTimeoutOptions): Promise<GeoSettingsResponse> {
    return this.request<GeoSettingsResponse>("GET", this.geoPath(projectId, "/settings"), options);
  }

  async listGeoEngines(projectId: string): Promise<GeoEngineListResponse> {
    return this.request<GeoEngineListResponse>("GET", this.geoPath(projectId, "/engines"));
  }

  async updateGeoSettings(projectId: string, body: UpdateGeoSettingsRequest): Promise<GeoSettingsResponse> {
    return this.request<GeoSettingsResponse, UpdateGeoSettingsRequest>("PATCH", this.geoPath(projectId, "/settings"), {
      body,
    });
  }

  async listGeoPrompts(projectId: string, params: GeoPromptListParams = {}): Promise<GeoPromptListResponse> {
    return this.request<GeoPromptListResponse>("GET", this.geoPath(projectId, "/prompts"), { params });
  }

  async createGeoPrompt(projectId: string, prompt: string): Promise<GeoPromptResponse> {
    return this.request<GeoPromptResponse, { prompt: string }>("POST", this.geoPath(projectId, "/prompts"), {
      body: { prompt },
    });
  }

  async updateGeoPrompt(projectId: string, promptId: string, enabled: boolean): Promise<GeoPromptResponse> {
    return this.request<GeoPromptResponse, { enabled: boolean }>(
      "PATCH",
      this.geoPath(projectId, `/prompts/${encodeURIComponent(promptId)}`),
      { body: { enabled } },
    );
  }

  async deleteGeoPrompt(projectId: string, promptId: string): Promise<GeoPromptDeleteResponse> {
    return this.request<GeoPromptDeleteResponse>(
      "DELETE",
      this.geoPath(projectId, `/prompts/${encodeURIComponent(promptId)}`),
    );
  }

  async importGeoPrompts(projectId: string, body: ImportGeoPromptsRequest): Promise<ImportGeoPromptsResponse> {
    return this.request<ImportGeoPromptsResponse, ImportGeoPromptsRequest>(
      "POST",
      this.geoPath(projectId, "/prompts/import"),
      { body },
    );
  }

  async listGeoPromptSuggestions(projectId: string): Promise<GeoPromptSuggestionListResponse> {
    return this.request<GeoPromptSuggestionListResponse>("GET", this.geoPath(projectId, "/prompts/suggestions"));
  }

  async acceptGeoPromptSuggestion(projectId: string, suggestionId: string): Promise<GeoPromptResponse> {
    return this.request<GeoPromptResponse>(
      "POST",
      this.geoPath(projectId, `/prompts/suggestions/${encodeURIComponent(suggestionId)}/accept`),
    );
  }

  async dismissGeoPromptSuggestion(
    projectId: string,
    suggestionId: string,
  ): Promise<DismissGeoPromptSuggestionResponse> {
    return this.request<DismissGeoPromptSuggestionResponse>(
      "POST",
      this.geoPath(projectId, `/prompts/suggestions/${encodeURIComponent(suggestionId)}/dismiss`),
    );
  }

  async listGeoSequences(projectId: string): Promise<GeoSequenceListResponse> {
    return this.request<GeoSequenceListResponse>("GET", this.geoPath(projectId, "/sequences"));
  }

  async createGeoSequence(projectId: string, body: CreateGeoSequenceRequest): Promise<GeoSequenceResponse> {
    return this.request<GeoSequenceResponse, CreateGeoSequenceRequest>("POST", this.geoPath(projectId, "/sequences"), {
      body,
    });
  }

  async updateGeoSequence(
    projectId: string,
    sequenceId: string,
    body: UpdateGeoSequenceRequest,
  ): Promise<GeoSequenceResponse> {
    return this.request<GeoSequenceResponse, UpdateGeoSequenceRequest>(
      "PATCH",
      this.geoPath(projectId, `/sequences/${encodeURIComponent(sequenceId)}`),
      { body },
    );
  }

  async deleteGeoSequence(projectId: string, sequenceId: string): Promise<GeoSequenceDeleteResponse> {
    return this.request<GeoSequenceDeleteResponse>(
      "DELETE",
      this.geoPath(projectId, `/sequences/${encodeURIComponent(sequenceId)}`),
    );
  }

  async runGeoSequence(projectId: string, sequenceId: string): Promise<RunGeoSequenceResponse> {
    return this.request<RunGeoSequenceResponse>(
      "POST",
      this.geoPath(projectId, `/sequences/${encodeURIComponent(sequenceId)}/run`),
      { timeoutMs: GEO_LONG_RUNNING_TIMEOUT_MS },
    );
  }

  async listGeoPersonas(projectId: string): Promise<GeoPersonaListResponse> {
    return this.request<GeoPersonaListResponse>("GET", this.geoPath(projectId, "/personas"));
  }

  async updateGeoPersona(
    projectId: string,
    personaId: string,
    body: UpdateGeoPersonaRequest,
  ): Promise<GeoPersonaResponse> {
    return this.request<GeoPersonaResponse, UpdateGeoPersonaRequest>(
      "PATCH",
      this.geoPath(projectId, `/personas/${encodeURIComponent(personaId)}`),
      { body },
    );
  }

  async archiveGeoPersona(projectId: string, personaId: string): Promise<GeoPersonaArchiveResponse> {
    return this.request<GeoPersonaArchiveResponse>(
      "DELETE",
      this.geoPath(projectId, `/personas/${encodeURIComponent(personaId)}`),
    );
  }

  async restoreGeoPersona(projectId: string, personaId: string): Promise<GeoPersonaResponse> {
    return this.request<GeoPersonaResponse>(
      "POST",
      this.geoPath(projectId, `/personas/${encodeURIComponent(personaId)}/restore`),
    );
  }

  async getGeoPersonaResults(
    projectId: string,
    personaId: string,
    scanId?: string,
  ): Promise<GeoPersonaResultsResponse> {
    return this.request<GeoPersonaResultsResponse>(
      "GET",
      this.geoPath(projectId, `/personas/${encodeURIComponent(personaId)}/results`),
      { params: { scanId } },
    );
  }

  async getGeoPersonaActivity(projectId: string, params?: GeoWindowParams): Promise<GeoPersonaActivityResponse> {
    return this.request<GeoPersonaActivityResponse>("GET", this.geoPath(projectId, "/personas/activity"), {
      params,
    });
  }

  async runGeoPersona(projectId: string, personaId: string): Promise<RunGeoPersonaResponse> {
    return this.request<RunGeoPersonaResponse>(
      "POST",
      this.geoPath(projectId, `/personas/${encodeURIComponent(personaId)}/run`),
      { timeoutMs: GEO_LONG_RUNNING_TIMEOUT_MS },
    );
  }

  async generateGeoPersonas(
    projectId: string,
    body: GenerateGeoPersonasRequest,
  ): Promise<GeoPersonaGenerationResponse> {
    return this.request<GeoPersonaGenerationResponse, GenerateGeoPersonasRequest>(
      "POST",
      this.geoPath(projectId, "/personas/generate"),
      { body },
    );
  }

  async getGeoPersonaGeneration(projectId: string): Promise<GeoPersonaGenerationResponse> {
    return this.request<GeoPersonaGenerationResponse>("GET", this.geoPath(projectId, "/personas/generation"));
  }

  async listGeoNameCollisions(projectId: string): Promise<GeoNameCollisionListResponse> {
    return this.request<GeoNameCollisionListResponse>("GET", this.geoPath(projectId, "/name-collisions"));
  }

  async addGeoNameCollision(
    projectId: string,
    body: AddGeoNameCollisionRequest,
  ): Promise<GeoNameCollisionListResponse> {
    return this.request<GeoNameCollisionListResponse, AddGeoNameCollisionRequest>(
      "POST",
      this.geoPath(projectId, "/name-collisions"),
      { body },
    );
  }

  async acceptGeoNameCollision(projectId: string, collisionId: string): Promise<GeoNameCollisionListResponse> {
    return this.request<GeoNameCollisionListResponse>(
      "POST",
      this.geoPath(projectId, `/name-collisions/${encodeURIComponent(collisionId)}/accept`),
    );
  }

  async dismissGeoNameCollision(projectId: string, collisionId: string): Promise<GeoNameCollisionListResponse> {
    return this.request<GeoNameCollisionListResponse>(
      "POST",
      this.geoPath(projectId, `/name-collisions/${encodeURIComponent(collisionId)}/dismiss`),
    );
  }

  async listGeoKeywords(projectId: string): Promise<GeoKeywordsResponse> {
    return this.request<GeoKeywordsResponse>("GET", this.geoPath(projectId, "/keywords"));
  }

  async getGeoKeywordCluster(projectId: string, clusterId: string): Promise<GeoKeywordClusterResponse> {
    return this.request<GeoKeywordClusterResponse>(
      "GET",
      this.geoPath(projectId, `/keywords/${encodeURIComponent(clusterId)}`),
    );
  }

  async refreshGeoKeywords(projectId: string): Promise<GeoKeywordsResponse> {
    return this.request<GeoKeywordsResponse>("POST", this.geoPath(projectId, "/keywords/refresh"), {
      timeoutMs: GEO_LONG_RUNNING_TIMEOUT_MS,
    });
  }

  async queueGeoKeywordAutopilot(projectId: string, clusterId: string): Promise<GeoKeywordAutopilotResponse> {
    return this.request<GeoKeywordAutopilotResponse>(
      "POST",
      this.geoPath(projectId, `/keywords/${encodeURIComponent(clusterId)}/autopilot`),
    );
  }

  async listGeoCompetitors(projectId: string): Promise<GeoCompetitorListResponse> {
    return this.request<GeoCompetitorListResponse>("GET", this.geoPath(projectId, "/competitors"));
  }

  async upsertGeoCompetitor(projectId: string, body: UpsertGeoCompetitorRequest): Promise<GeoCompetitorListResponse> {
    return this.request<GeoCompetitorListResponse, UpsertGeoCompetitorRequest>(
      "PUT",
      this.geoPath(projectId, "/competitors"),
      { body },
    );
  }

  async suggestGeoCompetitors(projectId: string, domain: string): Promise<SuggestGeoCompetitorsResponse> {
    return this.request<SuggestGeoCompetitorsResponse>("GET", this.geoPath(projectId, "/competitors/suggestions"), {
      params: { domain },
      timeoutMs: GEO_LONG_RUNNING_TIMEOUT_MS,
    });
  }

  async deleteGeoCompetitor(projectId: string, name: string): Promise<GeoCompetitorListResponse> {
    return this.request<GeoCompetitorListResponse>(
      "DELETE",
      this.geoPath(projectId, `/competitors/${encodeURIComponent(name)}`),
    );
  }

  async importGeoCompetitors(
    projectId: string,
    body: ImportGeoCompetitorsRequest,
  ): Promise<ImportGeoCompetitorsResponse> {
    return this.request<ImportGeoCompetitorsResponse, ImportGeoCompetitorsRequest>(
      "POST",
      this.geoPath(projectId, "/competitors/import"),
      { body },
    );
  }

  async createGeoScan(
    projectId: string,
    body: { engines?: string[]; oneShot?: boolean; includeSequences?: boolean } = {},
    idempotencyKey?: string,
  ): Promise<CreateGeoScanResponse> {
    return this.request<CreateGeoScanResponse, typeof body>("POST", this.geoPath(projectId, "/scans"), {
      body: Object.keys(body).length ? body : undefined,
      idempotencyKey,
    });
  }

  async rescanGeoPrompt(
    projectId: string,
    promptId: string,
    body: { engines?: string[]; oneShot?: boolean } = {},
    idempotencyKey?: string,
  ): Promise<CreateGeoScanResponse> {
    return this.request<CreateGeoScanResponse, { engines?: string[]; oneShot?: boolean }>(
      "POST",
      this.geoPath(projectId, `/scans/prompts/${encodeURIComponent(promptId)}`),
      { body: body.engines || body.oneShot !== undefined ? body : undefined, idempotencyKey },
    );
  }

  async listGeoScans(projectId: string, params?: ListGeoScansParams): Promise<GeoScanListResponse> {
    return this.request<GeoScanListResponse>("GET", this.geoPath(projectId, "/scans"), {
      params,
    });
  }

  async getGeoScan(projectId: string, scanId: string): Promise<GeoScanResponse> {
    return this.request<GeoScanResponse>("GET", this.geoPath(projectId, `/scans/${encodeURIComponent(scanId)}`));
  }

  async getGeoVisibilityOverview(
    projectId: string,
    params?: GeoWindowParams & { scanId?: string },
  ): Promise<GeoVisibilityOverviewResponse> {
    return this.request<GeoVisibilityOverviewResponse>("GET", this.geoPath(projectId, "/visibility/overview"), {
      params,
    });
  }

  async getGeoVisibilityTimeseries(
    projectId: string,
    params?: GeoWindowParams,
    options?: RequestTimeoutOptions,
  ): Promise<GeoVisibilityTimeseriesResponse> {
    return this.request<GeoVisibilityTimeseriesResponse>("GET", this.geoPath(projectId, "/visibility/timeseries"), {
      params,
      ...options,
    });
  }

  async getGeoContentCitations(projectId: string, params?: GeoWindowParams): Promise<GeoContentCitationsResponse> {
    return this.request<GeoContentCitationsResponse>("GET", this.geoPath(projectId, "/visibility/content-citations"), {
      params,
    });
  }

  async listGeoFanouts(projectId: string, params?: GeoWindowParams): Promise<GeoFanoutsResponse> {
    return this.request<GeoFanoutsResponse>("GET", this.geoPath(projectId, "/visibility/fan-outs"), { params });
  }

  async getGeoPromptFanouts(
    projectId: string,
    promptId: string,
    params?: GeoWindowParams,
  ): Promise<GeoPromptFanoutsResponse> {
    return this.request<GeoPromptFanoutsResponse>(
      "GET",
      this.geoPath(projectId, `/visibility/fan-outs/${encodeURIComponent(promptId)}`),
      { params },
    );
  }

  async listGeoPromptResultSummaries(
    projectId: string,
    params?: GeoPromptResultSummaryParams,
  ): Promise<GeoPromptResultSummariesResponse> {
    return this.request<GeoPromptResultSummariesResponse>(
      "GET",
      this.geoPath(projectId, "/visibility/prompt-results/summaries"),
      { params },
    );
  }

  async exportGeoChecks(projectId: string, params: GeoExportParams): Promise<GeoChecksExportResponse> {
    return this.request<GeoChecksExportResponse>("GET", this.geoPath(projectId, "/checks"), {
      params: geoExportQuery(params),
    });
  }

  async exportGeoCitations(projectId: string, params: GeoExportParams): Promise<GeoCitationsExportResponse> {
    return this.request<GeoCitationsExportResponse>("GET", this.geoPath(projectId, "/citations"), {
      params: geoExportQuery(params),
    });
  }

  async getGeoPromptResultDetail(projectId: string, checkId: string): Promise<GeoPromptResultDetailResponse> {
    return this.request<GeoPromptResultDetailResponse>(
      "GET",
      this.geoPath(projectId, `/visibility/prompt-results/${encodeURIComponent(checkId)}`),
    );
  }

  async getGeoChanges(projectId: string, options?: RequestTimeoutOptions): Promise<GeoChangesResponse> {
    return this.request<GeoChangesResponse>("GET", this.geoPath(projectId, "/changes"), options);
  }

  async getGeoPromptHistory(projectId: string, promptId: string, scanId?: string): Promise<GeoPromptHistoryResponse> {
    return this.request<GeoPromptHistoryResponse>(
      "GET",
      this.geoPath(projectId, `/prompts/${encodeURIComponent(promptId)}/history`),
      { params: { scanId } },
    );
  }

  async getGeoSentiment(
    projectId: string,
    params?: GeoWindowParams,
    options?: RequestTimeoutOptions,
  ): Promise<GeoSentimentResponse> {
    return this.request<GeoSentimentResponse>("GET", this.geoPath(projectId, "/sentiment"), {
      params,
      ...options,
    });
  }

  async getGeoSentimentAnalysis(projectId: string, params?: GeoWindowParams): Promise<GeoSentimentAnalysisResponse> {
    return this.request<GeoSentimentAnalysisResponse>("GET", this.geoPath(projectId, "/sentiment/analysis"), {
      params,
    });
  }

  async listGeoSentimentEvidence(
    projectId: string,
    params?: GeoWindowParams & { cursor?: string; sentiment?: (typeof GEO_SENTIMENT_LABELS)[number] | "all" },
  ): Promise<GeoSentimentEvidenceResponse> {
    const page = await this.request<GeoSentimentEvidenceResponse>(
      "GET",
      this.geoPath(projectId, "/sentiment/evidence"),
      { params },
    );
    const filter = params?.sentiment ?? "negative";
    for (const item of page.items) {
      if (item.sentiment === undefined && filter === "negative") item.sentiment = "negative";
      if (!GEO_SENTIMENT_LABELS.includes(item.sentiment) || (filter !== "all" && item.sentiment !== filter)) {
        throw new Error("The API did not return valid labels for the requested sentiment filter.");
      }
    }
    return page;
  }

  async listGeoShelfSources(
    projectId: string,
    params?: { offset?: number; limit?: number },
    options?: RequestTimeoutOptions,
  ): Promise<GeoShelfListResponse> {
    return this.request<GeoShelfListResponse>("GET", this.geoPath(projectId, "/shelf-sources"), {
      params,
      ...options,
    });
  }

  async listGeoShelf(
    projectId: string,
    params: Omit<ListGeoShelfInput, "projectId" | "view">,
  ): Promise<GeoShelfEntryListResponse> {
    return this.request<GeoShelfEntryListResponse>("GET", this.geoPath(projectId, "/shelf"), { params });
  }

  async listGeoShelfNext(projectId: string, params: { limit?: number }): Promise<GeoShelfEntryListResponse> {
    return this.request<GeoShelfEntryListResponse>("GET", this.geoPath(projectId, "/shelf/next"), { params });
  }

  async getGeoShelfEntry(projectId: string, entryId: string): Promise<GeoShelfEntryResponse> {
    return this.request<GeoShelfEntryResponse>("GET", this.geoPath(projectId, `/shelf/${encodeURIComponent(entryId)}`));
  }

  async updateGeoShelfEntry(
    projectId: string,
    entryId: string,
    body: Omit<UpdateGeoShelfEntryInput, "projectId" | "entryId">,
  ): Promise<GeoShelfEntryResponse> {
    return this.request<GeoShelfEntryResponse, typeof body>(
      "PATCH",
      this.geoPath(projectId, `/shelf/${encodeURIComponent(entryId)}`),
      { body },
    );
  }

  async createGeoShelfEntry(
    projectId: string,
    body: Omit<CreateGeoShelfEntryInput, "projectId">,
  ): Promise<GeoShelfEntryResponse> {
    return this.request<GeoShelfEntryResponse, typeof body>("POST", this.geoPath(projectId, "/shelf"), { body });
  }

  async listCitedSourceScores(
    projectId: string,
    params?: {
      days?: number;
      from?: string;
      to?: string;
      class?: string[];
      opportunity?: string;
      minScore?: number;
      sort?: string;
      limit?: number;
      urlLimit?: number;
    },
    options?: RequestTimeoutOptions,
  ): Promise<GeoCitedSourceScoresResponse> {
    return this.request<GeoCitedSourceScoresResponse>("GET", this.geoPath(projectId, "/shelf-sources/scores"), {
      params,
      ...options,
    });
  }

  async listCitedPlatforms(
    projectId: string,
    params?: {
      days?: number;
      from?: string;
      to?: string;
      platform?: string[];
      group?: string;
      limit?: number;
    },
    options?: RequestTimeoutOptions,
  ): Promise<GeoCitedPlatformsResponse> {
    return this.request<GeoCitedPlatformsResponse>("GET", this.geoPath(projectId, "/shelf-sources/platforms"), {
      params,
      ...options,
    });
  }

  async getGeoVisibilityCompetitorShare(
    projectId: string,
    params?: GeoWindowParams,
    options?: RequestTimeoutOptions,
  ): Promise<GeoVisibilityCompetitorShareResponse> {
    return this.request<GeoVisibilityCompetitorShareResponse>(
      "GET",
      this.geoPath(projectId, "/visibility/competitor-share"),
      { params, ...options },
    );
  }

  async getGeoVisibilityLanguageShare(
    projectId: string,
    params?: GeoWindowParams,
  ): Promise<GeoVisibilityLanguageShareResponse> {
    return this.request<GeoVisibilityLanguageShareResponse>(
      "GET",
      this.geoPath(projectId, "/visibility/language-share"),
      { params },
    );
  }

  async getGeoVisibilityCompetitorDetail(
    projectId: string,
    brand: string,
    params?: GeoWindowParams,
  ): Promise<GeoVisibilityCompetitorDetailResponse> {
    return this.request<GeoVisibilityCompetitorDetailResponse>(
      "GET",
      this.geoPath(projectId, `/visibility/competitors/${encodeURIComponent(brand)}`),
      { params },
    );
  }

  async getGeoShoppingProducts(projectId: string, params?: GeoShoppingParams): Promise<GeoShoppingProductsResponse> {
    return this.request<GeoShoppingProductsResponse>("GET", this.geoPath(projectId, "/shopping/products"), {
      params,
    });
  }

  async getGeoShoppingBrands(projectId: string, params?: GeoShoppingParams): Promise<GeoShoppingBrandsResponse> {
    return this.request<GeoShoppingBrandsResponse>("GET", this.geoPath(projectId, "/shopping/brands"), {
      params,
    });
  }

  async getGeoShoppingMerchants(projectId: string, params?: GeoShoppingParams): Promise<GeoShoppingMerchantsResponse> {
    return this.request<GeoShoppingMerchantsResponse>("GET", this.geoPath(projectId, "/shopping/merchants"), {
      params,
    });
  }

  async getGeoShoppingIssues(projectId: string, params?: GeoShoppingParams): Promise<GeoShoppingIssuesResponse> {
    return this.request<GeoShoppingIssuesResponse>("GET", this.geoPath(projectId, "/shopping/issues"), {
      params,
    });
  }

  async listGeoWhatsNext(projectId: string): Promise<GeoWhatsNextResponse> {
    return this.request<GeoWhatsNextResponse>("GET", this.geoPath(projectId, "/whats-next"));
  }

  async getGeoWhatsNextItem(projectId: string, key: string): Promise<GeoWhatsNextItemResponse> {
    return this.request<GeoWhatsNextItemResponse>("GET", this.geoPath(projectId, "/whats-next/item"), {
      params: { key },
    });
  }

  async markGeoWhatsNextDone(projectId: string, body: MarkGeoWhatsNextDoneRequest): Promise<GeoWhatsNextItemResponse> {
    return this.request<GeoWhatsNextItemResponse, MarkGeoWhatsNextDoneRequest>(
      "POST",
      this.geoPath(projectId, "/whats-next/done"),
      { body },
    );
  }

  async dismissGeoWhatsNextItem(projectId: string, body: GeoWhatsNextItemRequest): Promise<GeoWhatsNextItemResponse> {
    return this.request<GeoWhatsNextItemResponse, GeoWhatsNextItemRequest>(
      "POST",
      this.geoPath(projectId, "/whats-next/dismiss"),
      { body },
    );
  }

  async reopenGeoWhatsNextItem(projectId: string, body: GeoWhatsNextItemRequest): Promise<GeoWhatsNextItemResponse> {
    return this.request<GeoWhatsNextItemResponse, GeoWhatsNextItemRequest>(
      "POST",
      this.geoPath(projectId, "/whats-next/reopen"),
      { body },
    );
  }

  async listGeoContentGaps(projectId: string, options?: RequestTimeoutOptions): Promise<GeoContentGapsResponse> {
    return this.request<GeoContentGapsResponse>("GET", this.geoPath(projectId, "/gaps"), options);
  }

  async updateGeoContentGap(
    projectId: string,
    promptId: string,
    ignored: boolean,
  ): Promise<UpdateGeoContentGapResponse> {
    return this.request<UpdateGeoContentGapResponse, { ignored: boolean }>(
      "PATCH",
      this.geoPath(projectId, `/gaps/${encodeURIComponent(promptId)}`),
      { body: { ignored } },
    );
  }

  async listGeoContentBriefs(projectId: string): Promise<GeoContentBriefListResponse> {
    return this.request<GeoContentBriefListResponse>("GET", this.geoPath(projectId, "/briefs"));
  }

  async planGeoContentBrief(projectId: string, body: PlanGeoContentBriefRequest): Promise<PlanGeoContentBriefResponse> {
    return this.request<PlanGeoContentBriefResponse, PlanGeoContentBriefRequest>(
      "POST",
      this.geoPath(projectId, "/briefs"),
      { body, timeoutMs: GEO_LONG_RUNNING_TIMEOUT_MS },
    );
  }

  async getGeoContentBrief(projectId: string, briefId: string): Promise<GeoContentBriefResponse> {
    return this.request<GeoContentBriefResponse>(
      "GET",
      this.geoPath(projectId, `/briefs/${encodeURIComponent(briefId)}`),
    );
  }

  async updateGeoContentBrief(
    projectId: string,
    briefId: string,
    body: UpdateGeoContentBriefRequest,
  ): Promise<GeoContentBriefResponse> {
    return this.request<GeoContentBriefResponse, UpdateGeoContentBriefRequest>(
      "PATCH",
      this.geoPath(projectId, `/briefs/${encodeURIComponent(briefId)}`),
      { body },
    );
  }

  async approveGeoContentBrief(projectId: string, briefId: string): Promise<ApproveGeoContentBriefResponse> {
    return this.request<ApproveGeoContentBriefResponse>(
      "POST",
      this.geoPath(projectId, `/briefs/${encodeURIComponent(briefId)}/approve`),
    );
  }

  async claimGeoContent(projectId: string, body: ClaimGeoContentRequest): Promise<ClaimGeoContentResponse> {
    return this.request<ClaimGeoContentResponse, ClaimGeoContentRequest>("POST", this.geoPath(projectId, "/claims"), {
      body,
    });
  }

  async releaseGeoContentClaim(
    projectId: string,
    body: GeoContentClaimTarget,
  ): Promise<ReleaseGeoContentClaimResponse> {
    return this.request<ReleaseGeoContentClaimResponse, GeoContentClaimTarget>(
      "POST",
      this.geoPath(projectId, "/claims/release"),
      { body },
    );
  }

  async reportGeoContentAgentFailure(
    projectId: string,
    body: ReportGeoContentAgentFailureRequest,
  ): Promise<ReleaseGeoContentClaimResponse> {
    return this.request<ReleaseGeoContentClaimResponse, ReportGeoContentAgentFailureRequest>(
      "POST",
      this.geoPath(projectId, "/claims/failure"),
      { body },
    );
  }

  async getGeoAgentReadiness(projectId: string, options?: RequestTimeoutOptions): Promise<GeoAgentReadinessResponse> {
    const response = await this.request<GeoAgentReadinessResponse>(
      "GET",
      this.geoPath(projectId, "/agent-readiness"),
      options,
    );
    return withoutHiddenReadinessChecks(response);
  }

  async startGeoAgentReadinessScan(projectId: string): Promise<StartGeoAgentReadinessScanResponse> {
    return this.request<StartGeoAgentReadinessScanResponse>("POST", this.geoPath(projectId, "/agent-readiness/scan"));
  }

  async getGeoTrafficOverview(
    projectId: string,
    params?: GeoTrafficFilterParams,
    options?: RequestTimeoutOptions,
  ): Promise<GeoTrafficOverviewResponse> {
    return this.request<GeoTrafficOverviewResponse>("GET", this.geoPath(projectId, "/traffic/overview"), {
      params,
      ...options,
    });
  }

  async getGeoTrafficLog(projectId: string, params?: GeoTrafficLogParams): Promise<GeoTrafficLogResponse> {
    return this.request<GeoTrafficLogResponse>("GET", this.geoPath(projectId, "/traffic/log"), {
      params,
    });
  }

  async listGeoTrafficJourneys(
    projectId: string,
    params?: GeoWindowParams & { limit?: number },
  ): Promise<GeoTrafficJourneysResponse> {
    return this.request<GeoTrafficJourneysResponse>("GET", this.geoPath(projectId, "/traffic/journeys"), {
      params,
    });
  }

  async getGeoTrafficJourney(
    projectId: string,
    journeyId: string,
    params?: GeoWindowParams,
  ): Promise<GeoTrafficJourneyResponse> {
    return this.request<GeoTrafficJourneyResponse>(
      "GET",
      this.geoPath(projectId, `/traffic/journeys/${encodeURIComponent(journeyId)}`),
      { params },
    );
  }

  async listGeoTrafficPages(projectId: string, params?: GeoTrafficPagesParams): Promise<GeoTrafficPagesResponse> {
    return this.request<GeoTrafficPagesResponse>("GET", this.geoPath(projectId, "/traffic/pages"), {
      params,
    });
  }

  async getGeoMcpAnalytics(projectId: string, params?: GeoWindowParams): Promise<GeoMcpAnalyticsResponse> {
    return this.request<GeoMcpAnalyticsResponse>("GET", this.geoPath(projectId, "/traffic/mcp"), { params });
  }

  async getGeoMcpToolDetail(
    projectId: string,
    toolName: string,
    params?: GeoWindowParams,
  ): Promise<GeoMcpToolDetailResponse> {
    return this.request<GeoMcpToolDetailResponse>(
      "GET",
      this.geoPath(projectId, `/traffic/mcp/tools/${encodeURIComponent(toolName)}`),
      { params },
    );
  }

  async getGeoIngestSetup(params?: { projectId?: string }): Promise<GeoIngestSetupResponse> {
    return this.request<GeoIngestSetupResponse>("GET", "/v1/geo/ingest/setup", { params });
  }

  async getGeoTrackingStatus(params?: { projectId?: string }): Promise<GeoTrackingStatusResponse> {
    return this.request<GeoTrackingStatusResponse>("GET", "/v1/geo/ingest/status", { params });
  }

  async addGeoTrackedDomain(projectId: string, body: { host: string }): Promise<GeoTrackedDomainsResponse> {
    return this.request<GeoTrackedDomainsResponse, { host: string }>(
      "POST",
      this.geoPath(projectId, "/traffic/tracked-domains"),
      { body },
    );
  }

  async getGeoWebAnalytics(projectId: string, params?: GeoTrafficFilterParams): Promise<GeoWebAnalyticsResponse> {
    return this.request<GeoWebAnalyticsResponse>("GET", this.geoPath(projectId, "/traffic/web"), { params });
  }

  async getGeoWebAnalyticsBreakdowns(
    projectId: string,
    params?: GeoTrafficFilterParams,
  ): Promise<GeoWebAnalyticsBreakdownsResponse> {
    return this.request<GeoWebAnalyticsBreakdownsResponse>("GET", this.geoPath(projectId, "/traffic/web/breakdowns"), {
      params,
    });
  }

  async getGeoWebAnalyticsUtm(
    projectId: string,
    params: GeoWebAnalyticsUtmParams,
  ): Promise<GeoWebAnalyticsUtmResponse> {
    return this.request<GeoWebAnalyticsUtmResponse>("GET", this.geoPath(projectId, "/traffic/web/utm"), {
      params,
    });
  }

  async getGeoTrafficJourneyStats(
    projectId: string,
    params?: GeoWindowParams,
  ): Promise<GeoTrafficJourneyStatsResponse> {
    return this.request<GeoTrafficJourneyStatsResponse>("GET", this.geoPath(projectId, "/traffic/journey-stats"), {
      params,
    });
  }

  async listGeoAnalyticsImports(projectId: string): Promise<GeoAnalyticsImportsResponse> {
    return this.request<GeoAnalyticsImportsResponse>("GET", this.geoPath(projectId, "/traffic/imports"));
  }

  async getGeoSearchConsole(projectId: string, params?: GeoSearchConsoleParams): Promise<GeoSearchConsoleResponse> {
    return this.request<GeoSearchConsoleResponse>("GET", this.geoPath(projectId, "/search-console"), { params });
  }

  async queryGeoSearchConsoleAnalytics(projectId: string, params: object) {
    return this.request("GET", this.geoPath(projectId, "/search-console/analytics"), { params });
  }

  async listGeoSearchConsoleDecliningPages(projectId: string, params: object) {
    return this.request("GET", this.geoPath(projectId, "/search-console/declining-pages"), { params });
  }

  async listGeoSearchConsoleOpportunities(projectId: string, params: object) {
    return this.request("GET", this.geoPath(projectId, "/search-console/opportunities"), { params });
  }

  async inspectGeoSearchConsoleUrl(projectId: string, params: { url: string; fresh?: boolean }) {
    return this.request("GET", this.geoPath(projectId, "/search-console/inspect"), { params });
  }

  async getGeoSearchConsoleSitemaps(projectId: string) {
    return this.request("GET", this.geoPath(projectId, "/search-console/sitemaps"));
  }

  async listGeoSearchConsoleSites(projectId: string) {
    return this.request("GET", this.geoPath(projectId, "/search-console/sites"));
  }

  async getGeoSearchConsoleAiPerformance(projectId: string): Promise<GeoSearchConsoleAiPerformanceResponse> {
    return this.request<GeoSearchConsoleAiPerformanceResponse>(
      "GET",
      this.geoPath(projectId, "/search-console/ai-performance"),
    );
  }

  async getGeoBingWebmaster(projectId: string): Promise<GeoBingWebmasterResponse> {
    return this.request<GeoBingWebmasterResponse>("GET", this.geoPath(projectId, "/bing-webmaster"));
  }
  async updateSiteSettings(siteId: string, body: Record<string, unknown>) {
    return this.request<unknown, Record<string, unknown>>("PATCH", `/v1/sites/${encodeURIComponent(siteId)}/settings`, {
      body,
    });
  }

  async listMembers() {
    return this.request("GET", "/v1/members");
  }

  async listInvitations() {
    return this.request("GET", "/v1/invitations");
  }

  async listAlerts() {
    return this.request("GET", "/v1/alerts");
  }

  async listAlertDestinations() {
    return this.request("GET", "/v1/alerts/destinations");
  }

  async createAlert(body: Record<string, unknown>) {
    return this.request<unknown, Record<string, unknown>>("POST", "/v1/alerts", { body });
  }

  async updateAlert(alertId: string, body: Record<string, unknown>) {
    return this.request<unknown, Record<string, unknown>>("PUT", `/v1/alerts/${encodeURIComponent(alertId)}`, { body });
  }

  async deleteAlert(alertId: string) {
    return this.request("DELETE", `/v1/alerts/${encodeURIComponent(alertId)}`);
  }

  async listGeoLanguages(projectId: string) {
    return this.request("GET", this.geoPath(projectId, "/languages"));
  }

  async listGeoProducts(projectId: string) {
    return this.request("GET", this.geoPath(projectId, "/products"));
  }

  async createGeoProduct(projectId: string, body: { name: string; niche?: string }) {
    return this.request<unknown, typeof body>("POST", this.geoPath(projectId, "/products"), { body });
  }

  async updateGeoProduct(projectId: string, productId: string, body: { name?: string; niche?: string | null }) {
    return this.request<unknown, typeof body>(
      "PATCH",
      this.geoPath(projectId, `/products/${encodeURIComponent(productId)}`),
      { body },
    );
  }

  async deleteGeoProduct(projectId: string, productId: string) {
    return this.request("DELETE", this.geoPath(projectId, `/products/${encodeURIComponent(productId)}`));
  }

  async setGeoCompetitorIgnored(projectId: string, body: { name: string; ignored: boolean }) {
    return this.request<unknown, typeof body>("PUT", this.geoPath(projectId, "/competitors/ignored"), { body });
  }

  async listGeoPromptTranslations(projectId: string) {
    return this.request("GET", this.geoPath(projectId, "/prompts/translations"));
  }

  async selectGeoPromptTranslation(projectId: string, language: string, promptId: string, selected: boolean) {
    return this.request<unknown, { selected: boolean }>(
      "PUT",
      this.geoPath(projectId, promptTranslationPath(language, promptId, "/selected")),
      { body: { selected } },
    );
  }

  async updateGeoPromptTranslation(projectId: string, language: string, promptId: string, text: string) {
    return this.request<unknown, { text: string }>(
      "PUT",
      this.geoPath(projectId, promptTranslationPath(language, promptId)),
      {
        body: { text },
      },
    );
  }

  async resetGeoPromptTranslation(projectId: string, language: string, promptId: string) {
    return this.request("DELETE", this.geoPath(projectId, promptTranslationPath(language, promptId)));
  }

  async translateGeoPrompts(projectId: string) {
    return this.request<unknown, { confirm: true }>(
      "POST",
      this.geoPath(projectId, "/prompts/translations/translate"),
      {
        body: { confirm: true },
        timeoutMs: 280_000,
      },
    );
  }

  async selectGeoSearchConsoleProperty(projectId: string, siteUrl: string) {
    return this.request<unknown, { siteUrl: string }>("PUT", this.geoPath(projectId, "/search-console/property"), {
      body: { siteUrl },
      timeoutMs: 90_000,
    });
  }

  async setGeoSearchConsoleData(projectId: string, enabled: boolean) {
    return this.request<unknown, { enabled: boolean }>("PUT", this.geoPath(projectId, "/search-console/data"), {
      body: { enabled },
      timeoutMs: 90_000,
    });
  }

  async syncGeoSearchConsole(projectId: string) {
    return this.request("POST", this.geoPath(projectId, "/search-console/sync"), { timeoutMs: 90_000 });
  }

  async disconnectGeoSearchConsole(projectId: string) {
    return this.request("DELETE", this.geoPath(projectId, "/search-console/connection"));
  }

  async listGeoBingWebmasterSites(projectId: string) {
    return this.request("GET", this.geoPath(projectId, "/bing-webmaster/sites"));
  }

  async selectGeoBingWebmasterSite(projectId: string, siteUrl: string) {
    return this.request<unknown, { siteUrl: string }>("PUT", this.geoPath(projectId, "/bing-webmaster/site"), {
      body: { siteUrl },
      timeoutMs: 90_000,
    });
  }

  async syncGeoBingWebmaster(projectId: string) {
    return this.request("POST", this.geoPath(projectId, "/bing-webmaster/sync"), { timeoutMs: 90_000 });
  }

  async disconnectGeoBingWebmaster(projectId: string) {
    return this.request("DELETE", this.geoPath(projectId, "/bing-webmaster/connection"));
  }
}
