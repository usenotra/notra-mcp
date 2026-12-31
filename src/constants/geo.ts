export const GEO_SENTIMENT_LABELS = ["negative", "positive", "neutral"] as const;
export const GEO_COMPETITOR_KIND_VALUES = ["direct", "indirect"] as const;
export const GEO_CONTENT_SUBTYPE_VALUES = ["guide", "comparison", "listicle", "how-to", "faq", "alternatives"] as const;
export const GEO_BRIEF_SOURCE_KIND_VALUES = [
  "manual",
  "gap",
  "prompt",
  "search_console",
  "ai_search",
  "sentiment",
] as const;
export const GEO_CLAIM_SOURCE_KIND_VALUES = ["gap", "prompt", "search_console", "ai_search"] as const;
export const GEO_CLAIM_DEFAULT_TTL_MINUTES = 30;
export const GEO_CLAIM_MAX_TTL_MINUTES = 240;
export const GEO_CLAIM_AGENT_MAX_LENGTH = 80;
export const GEO_CLAIM_REASON_MAX_LENGTH = 1000;
export const GEO_TRAFFIC_VISITOR_TYPE_VALUES = ["crawler", "ai_referral"] as const;
export const GEO_TRAFFIC_CATEGORY_VALUES = ["training-crawler", "search-index", "assistant-browse"] as const;
export const GEO_TRAFFIC_SITES_VALUES = ["exclude"] as const;
export const GEO_ANALYTICS_PATH_MAX_LENGTH = 2048;
/** Server tracker frameworks, as keys of the ingest setup's snippets. */
export const GEO_INGEST_FRAMEWORK_VALUES = [
  "next",
  "nuxt",
  "netlify",
  "tanstack",
  "astro",
  "sveltekit",
  "reactRouter",
] as const;
export const GEO_TRACKING_TOKEN_ENV = "NOTRA_GEO_TOKEN";
/** Domains of the URL the tracking-token elicitation may open. */
export const NOTRA_DASHBOARD_URL = "https://app.usenotra.com";

export const GEO_MAX_COMPETITORS = 2000;
export const GEO_COMPETITOR_MAX_SYNONYMS = 8;
export const GEO_MAX_ENGINES = 64;
export const GEO_SEQUENCE_MAX_TURNS = 5;
export const GEO_PERSONA_FIELD_MAX_LENGTH = 200;
export const GEO_PERSONA_SUMMARY_MAX_LENGTH = 800;
export const GEO_PERSONA_PROFILE_LIST_MAX = 6;
export const GEO_PERSONA_BRIEF_MAX_LENGTH = 2000;
export const GEO_SCAN_INTERVAL_HOURS = [24, 48, 72, 168, 336, 720] as const;
export const GEO_SCAN_HOURS_PER_DAY = 24;
export const GEO_DAILY_SERIES_DEFAULT_DAYS = 30;
export const GEO_DAILY_SERIES_MAX_DAYS = 365;
export const GEO_SCAN_MIN_INTERVAL_HOURS = 24;
export const GEO_SCAN_MAX_INTERVAL_HOURS = 90 * 24;
export const GEO_MAX_ALIASES = 10;
export const GEO_MAX_LANGUAGES = 4;
export const GEO_MAX_DOMAINS = 20;
export const GEO_MAX_CONVERSION_PATHS = 20;
export const GEO_CONVERSION_PATH_MAX_LENGTH = 200;
export const GEO_MAX_AUTO_PROMPT_IDS = 8;
export const GEO_BULK_PROMPT_MAX_IDS = 200;
/** Prompt updates bulk_update_geo_prompts sends at once. */
export const GEO_BULK_PROMPT_CONCURRENCY = 5;
export const GEO_BULK_PROMPT_ACTION_VALUES = ["enable", "disable", "delete"] as const;
export const GEO_PROMPT_OUTCOME_FILTER_VALUES = ["losing", "unclear", "winning", "all"] as const;
/** Rows with an outcome carry reasons and evidence, so a page holds fewer of them. */
export const GEO_PROMPT_OUTCOME_PAGE_SIZE = 10;
export const GEO_CSV_IMPORT_MAX_LENGTH = 1024 * 1024;
export const GEO_LONG_RUNNING_TIMEOUT_MS = 300_000;
export const GEO_SNAPSHOT_OPTIONAL_TIMEOUT_MS = 5_000;
export const GEO_AGENT_READINESS_HIDDEN_CHECK_IDS: ReadonlySet<string> = new Set(["notra-feedback-md"]);
export const GEO_COMPETITOR_SHARE_DEFAULT_LIMIT = 10;
export const GEO_COMPETITOR_SHARE_MAX_LIMIT = 50;

export const GEO_SHARE_OF_VOICE_VIEW_META_KEY = "notra/shareOfVoiceTrend";
export const GEO_SHARE_OF_VOICE_CHECKS_TIMEOUT_MS = 5_000;

export const GEO_CITED_PLATFORMS = [
  "reddit",
  "youtube",
  "wikipedia",
  "linkedin",
  "g2",
  "stack_overflow",
  "github",
  "medium",
] as const;

/** Scored URLs per domain in list_cited_source_scores. urlCount says how many there are. */
export const GEO_CITED_SOURCE_DEFAULT_URLS = 1;
