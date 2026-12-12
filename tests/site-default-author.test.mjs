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
    const schema = apiOutputSchema(operationId);
    const extra = operationId === "importSiteAuthors" ? { imported: [], avatarsSkipped: [] } : {};
    assert.equal(schema.safeParse({ ...authors, ...extra, defaultAuthorId: "dominik" }).success, true);
    assert.equal(schema.safeParse({ ...authors, ...extra, defaultAuthorId: null }).success, true);
    assert.equal(schema.safeParse({ ...authors, ...extra }).success, false);
  });
}
