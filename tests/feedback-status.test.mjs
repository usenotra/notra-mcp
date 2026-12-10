import assert from "node:assert/strict";
import { test } from "node:test";
import { listFeedbackSchema, updateFeedbackSchema } from "../build/schemas/feedback.js";

test("feedback inbox tools filter by and set the spam status", () => {
  assert.deepEqual(listFeedbackSchema.parse({ status: "spam" }), { status: "spam" });
  assert.deepEqual(updateFeedbackSchema.parse({ feedbackId: "fb_1", status: "spam" }), {
    feedbackId: "fb_1",
    status: "spam",
  });
  assert.throws(() => updateFeedbackSchema.parse({ feedbackId: "fb_1", status: "junk" }));
});
