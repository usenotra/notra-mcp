import type { WEBHOOK_EVENT_VALUES } from "../constants/webhook.js";

export interface ListEventsParams {
  cursor?: string;
  types?: (typeof WEBHOOK_EVENT_VALUES)[number][];
  since?: string;
  limit?: number;
}

interface NotraEvent {
  id: string;
  type: (typeof WEBHOOK_EVENT_VALUES)[number];
  apiVersion: string;
  createdAt: string;
  organizationId: string;
  data: Record<string, unknown>;
}

export interface EventListResponse {
  events: NotraEvent[];
  nextCursor: string;
  hasMore: boolean;
}
