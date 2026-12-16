import type { GeoSearchConsoleResponse } from "../types/geo-search-engines.js";

export function searchConsoleUnavailable({ connected, status, siteUrl, dataEnabled }: GeoSearchConsoleResponse) {
  if (status === "reauth_required") return "reauth_required";
  if (!connected) return "not_connected";
  if (!dataEnabled) return "data_disabled";
  return siteUrl ? null : "no_property";
}
