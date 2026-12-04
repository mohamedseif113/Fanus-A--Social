export const metaScopesList = [
  "pages_show_list",
  "pages_read_engagement",
  "pages_manage_posts",
  "pages_manage_metadata",
  "pages_read_user_content",
  "pages_manage_engagement",
  "read_insights",
  "business_management",
] as const;

export const metaScopes = metaScopesList.join(",");

export function pagesFieldsForScopes(scopes: readonly string[]): string {
  const base = "id,name,access_token";
  return scopes.includes("instagram_basic")
    ? `${base},instagram_business_account{id,username,name}`
    : base;
}
