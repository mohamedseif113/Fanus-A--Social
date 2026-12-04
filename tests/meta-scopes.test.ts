import assert from "node:assert/strict";
import test from "node:test";
import { metaScopes, metaScopesList, pagesFieldsForScopes } from "../src/lib/meta/scopes.ts";

test("metaScopes requests only the 8 required Facebook Pages permissions", () => {
  assert.deepEqual([...metaScopesList], [
    "pages_show_list",
    "pages_read_engagement",
    "pages_manage_posts",
    "pages_manage_metadata",
    "pages_read_user_content",
    "pages_manage_engagement",
    "read_insights",
    "business_management",
  ]);
  assert.equal(metaScopes.includes("pages_messaging"), false);
  assert.equal(metaScopes.includes("instagram_"), false);

  const authUrl = new URL("https://www.facebook.com/v21.0/dialog/oauth");
  authUrl.searchParams.set("scope", metaScopes);
  const requested = (authUrl.searchParams.get("scope") ?? "").split(",");
  assert.equal(requested.includes("pages_messaging"), false);
  assert.equal(requested.includes("pages_show_list"), true);
  assert.equal(requested.includes("pages_manage_posts"), true);
});

test("pagesFieldsForScopes omits instagram_business_account unless instagram_basic is requested", () => {
  assert.equal(pagesFieldsForScopes(metaScopesList), "id,name,access_token");
  assert.equal(
    pagesFieldsForScopes([...metaScopesList, "instagram_basic"]),
    "id,name,access_token,instagram_business_account{id,username,name}",
  );
});
