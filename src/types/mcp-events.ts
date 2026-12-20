import type { MCP_EVENTS_ERROR_CODES } from "../constants/mcp-events.js";

export type McpEventsErrorCode = keyof typeof MCP_EVENTS_ERROR_CODES;

interface EventDescriptor {
  name: string;
  title: string;
  description: string;
  delivery: ("poll" | "webhook")[];
  inputSchema: Record<string, unknown>;
  payloadSchema: Record<string, unknown>;
}

export interface EventCatalogResponse {
  events: EventDescriptor[];
}

export interface SubscribeEventsRequest {
  name: string;
  arguments?: Record<string, unknown> | null;
  delivery: { mode: string; url: string; secret: string };
  cursor?: string | null;
  maxAgeMs?: number | null;
  ttlMs?: number | null;
}

export interface UnsubscribeEventsRequest {
  name: string;
  arguments?: Record<string, unknown> | null;
  delivery: { url: string };
}

export interface SubscribeEventsResponse {
  id: string;
  refreshBefore: string;
  cursor: null;
  truncated: boolean;
  deliveryStatus: {
    active: boolean;
    lastDeliveryAt: string | null;
    lastError: string | null;
    failedSince?: string;
  };
}

export interface PollEventsRequest {
  name: string;
  arguments?: Record<string, unknown> | null;
  cursor?: string | null;
  maxAgeMs?: number | null;
  maxEvents?: number | null;
}
