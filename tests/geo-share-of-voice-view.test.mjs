import assert from "node:assert/strict";
import { test } from "node:test";
import { shareOfVoiceViewMeta } from "../build/utils/geo-share-of-voice-view.js";

test("share of voice totals include hidden brands and days with only visibility checks", () => {
  const timeseries = [
    { day: "2026-01-03", brand: "Other", mentions: 4 },
    { day: "2026-01-01", brand: "Selected", mentions: 2 },
    { day: "2026-01-01", brand: "Selected", mentions: 3 },
  ];
  const summary = { points: [{ brand: "Selected" }] };
  const visibility = { points: [{ day: "2026-01-02", checks: 7 }] };
  assert.deepEqual(shareOfVoiceViewMeta({ timeseries }, summary, visibility.points)["notra/shareOfVoiceTrend"], {
    days: ["2026-01-01", "2026-01-02", "2026-01-03"],
    brands: [{ brand: "Selected", mentions: [5, 0, 0] }],
    totals: [5, 0, 4],
    checks: [0, 7, 0],
  });
});
