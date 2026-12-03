export const navigationGroups = [
  {
    key: "overview",
    items: [{ href: "/", labelKey: "dashboard", icon: "layout" }],
  },
  {
    key: "content",
    items: [
      { href: "/assistant", labelKey: "assistant", icon: "assistant" },
      { href: "/studio", labelKey: "studio", icon: "pen" },
      { href: "/images", labelKey: "images", icon: "image" },
      { href: "/calendar", labelKey: "calendar", icon: "calendar" },
    ],
  },
  {
    key: "distribution",
    items: [
      { href: "/accounts", labelKey: "accounts", icon: "accounts" },
      { href: "/publishing", labelKey: "publishing", icon: "send" },
    ],
  },
  {
    key: "insight",
    items: [
      { href: "/analytics", labelKey: "analytics", icon: "chart" },
      { href: "/inbox", labelKey: "inbox", icon: "inbox" },
      { href: "/automation", labelKey: "automation", icon: "spark" },
    ],
  },
] as const;

export const settingsItem = {
  href: "/settings",
  labelKey: "settings",
  icon: "settings",
} as const;

export type NavIconName =
  | (typeof navigationGroups)[number]["items"][number]["icon"]
  | (typeof settingsItem)["icon"];
