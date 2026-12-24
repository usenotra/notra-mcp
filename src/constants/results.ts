export const TOOL_RESULT_BYTES = 96 * 1024;
export const RESULT_PAGE_SIZE = 10;
/** Item bytes per list page; the text copy of a result repeats them, so two pages stay under TOOL_RESULT_BYTES. */
export const RESULT_PAGE_BYTES = 32 * 1024;
/**
 * Item bytes that still fit TOOL_RESULT_BYTES, for lists whose rows the API pages. Ending a page earlier than needed
 * only costs the agent another call, so clients that get no text copy have twice the room.
 */
export const MAX_ITEM_BYTES = 84 * 1024;
export const MAX_ITEM_BYTES_WITH_TEXT = 42 * 1024;
/** Characters per chunk when get_post or get_skill reads one large record in parts. */
export const RECORD_CHUNK_LENGTH = 6000;
/** Most characters per chunk of one source field. It has no JSON around it, so a long post takes fewer calls. */
export const FIELD_CHUNK_LENGTH = 20_000;
export const LIST_PAGE_SIZE = 50;
