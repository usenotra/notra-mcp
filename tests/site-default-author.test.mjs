import assert from "node:assert/strict";
import { test } from "node:test";

const { apiOutputSchema } = await import("../build/utils/output-schema.js");

const authors = {
  site: { id: "site_acme", name: "Acme blog" },
  authorPage: "inline",
  hasUnpublishedChanges: false,
  authors: [],
};

for (const operationId of [
  "listSiteAuthors",
  "upsertSiteAuthor",
  "deleteSiteAuthor",
  "updateSiteAuthorPage",
  "importSiteAuthors",
]) {
  test(`${operationId} output requires defaultAuthorId and accepts null`, () => {
    const { validate } = apiOutputSchema(operationId)["~standard"];
    const valid = (value) => validate(value).issues === undefined;
    const extra = operationId === "importSiteAuthors" ? { imported: [], avatarsSkipped: [] } : {};
    assert.equal(valid({ ...authors, ...extra, defaultAuthorId: "dominik" }), true);
    assert.equal(valid({ ...authors, ...extra, defaultAuthorId: null }), true);
    assert.equal(valid({ ...authors, ...extra }), false);
  });
}
