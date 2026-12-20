import type { GeoExportParams } from "../types/geo-export.js";

/** The export API takes engine and promptId as comma-separated lists. */
export function geoExportQuery({ engines, promptIds, ...params }: GeoExportParams) {
  return { ...params, engine: engines, promptId: promptIds };
}
