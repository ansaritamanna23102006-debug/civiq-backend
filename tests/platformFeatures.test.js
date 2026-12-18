import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";
import app from "../src/app.js";
import User from "../src/models/User.js";
import ManifestoDocument from "../src/models/ManifestoDocument.js";
import { signAccessToken } from "../src/utils/tokenUtils.js";

const TEST_DB_URI = process.env.MONGODB_TEST_URI || "mongodb://127.0.0.1:27017/civiq_test_platform_features";

describe("CIVIQ Platform Upgrades — Manifesto Library, Bookmarks, Live Macro & i18n", () => {
  let userToken = "";

  before(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    await mongoose.connect(TEST_DB_URI);
    await ManifestoDocument.deleteMany({});
    await User.deleteMany({ email: "bookmark_qa@civiq.test" });

    const user = await User.create({
      fullName: "Bookmark Reader",
      email: "bookmark_qa@civiq.test",
      password: "ReaderPassword123!",
      role: "USER",
    });
    userToken = signAccessToken(user);
  });

  after(async () => {
    await ManifestoDocument.deleteMany({});
    await User.deleteMany({ email: "bookmark_qa@civiq.test" });
    await mongoose.disconnect();
  });

  it("seeds and serves all 28 extracted manifesto PDFs from MongoDB library endpoint", async () => {
    const listRes = await request(app).get("/api/v1/manifestos/library?limit=50");
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.success, true);
    assert.equal(listRes.body.data.storage, "MongoDB");
    assert.equal(listRes.body.data.documents.length, 28);
    assert.ok(listRes.body.data.filters.parties.includes("BJP"));
    assert.ok(listRes.body.data.filters.parties.includes("INC"));

    const filteredRes = await request(app).get("/api/v1/manifestos/library?party=BJP&year=2024");
    assert.equal(filteredRes.status, 200);
    assert.equal(filteredRes.body.data.documents.length, 1);
    assert.equal(filteredRes.body.data.documents[0].slug, "bjp-lok-sabha-2024");

    const detailRes = await request(app).get("/api/v1/manifestos/library/bjp-lok-sabha-2024");
    assert.equal(detailRes.status, 200);
    assert.ok(detailRes.body.data.document.highlights.length > 0);
    assert.ok(detailRes.body.data.document.sections.length > 0);
  });

  it("saves, persists, and clears Constitution reading bookmarks for authenticated users", async () => {
    const unauth = await request(app)
      .patch("/api/v1/users/me/bookmark")
      .send({ entryId: "art-21", pageNumber: 25 });
    assert.equal(unauth.status, 401);

    const saveRes = await request(app)
      .patch("/api/v1/users/me/bookmark")
      .set("Authorization", `Bearer ${userToken}`)
      .send({
        entryId: "art-21",
        articleNumber: "Article 21",
        title: "Protection of life and personal liberty",
        pageNumber: 25,
        totalPages: 500,
      });
    assert.equal(saveRes.status, 200);
    assert.equal(saveRes.body.data.user.constitutionBookmark.entryId, "art-21");
    assert.equal(saveRes.body.data.user.constitutionBookmark.pageNumber, 25);

    const meRes = await request(app)
      .get("/api/v1/users/me")
      .set("Authorization", `Bearer ${userToken}`);
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.data.user.constitutionBookmark.articleNumber, "Article 21");

    const clearRes = await request(app)
      .patch("/api/v1/users/me/bookmark")
      .set("Authorization", `Bearer ${userToken}`)
      .send({ entryId: "" });
    assert.equal(clearRes.status, 200);
    assert.equal(clearRes.body.data.user.constitutionBookmark, null);
  });

  it("serves supported website languages and validates translation requests", async () => {
    const langsRes = await request(app).get("/api/v1/i18n/languages");
    assert.equal(langsRes.status, 200);
    assert.ok(langsRes.body.data.languages.some((l) => l.code === "hi"));
    assert.ok(langsRes.body.data.languages.some((l) => l.code === "ta"));

    const invalidLang = await request(app)
      .post("/api/v1/i18n/translate")
      .send({ text: "Hello India", targetLang: "xx" });
    assert.equal(invalidLang.status, 400);

    const enPass = await request(app)
      .post("/api/v1/i18n/translate")
      .send({ text: "Right to Equality", targetLang: "en" });
    assert.equal(enPass.status, 200);
    assert.equal(enPass.body.data.translatedText, "Right to Equality");
  });

  it("exposes GET /api/v1/dashboard/live-macro with structured response", async () => {
    const macroRes = await request(app).get("/api/v1/dashboard/live-macro");
    assert.equal(macroRes.status, 200);
    assert.equal(macroRes.body.success, true);
    assert.equal(macroRes.body.data.sourceName, "World Bank Open Data API v2");
  });
});
