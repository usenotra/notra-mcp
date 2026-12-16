import type { NotraClient } from "../notra-client.js";
import type { GeoWindowParams } from "../types/geo-common.js";
import { withDailySeriesDefault } from "./geo-window.js";

export async function visibilityOverview(
  client: NotraClient,
  projectId: string,
  params: GeoWindowParams & { scanId?: string },
) {
  const [overview, settings] = await Promise.all([
    client.getGeoVisibilityOverview(projectId, params.scanId ? params : withDailySeriesDefault(params)),
    client.getGeoSettings(projectId).catch(() => null),
  ]);
  const active = settings?.settings?.engines;
  const engines = overview.engines.map((row) => ({ ...row, active: active?.includes(row.engine) ?? null }));
  engines.sort((a, b) => Number(b.active) - Number(a.active));
  return { ...overview, engines };
}
