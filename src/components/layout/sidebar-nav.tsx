"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { NavIcon } from "./nav-icon";
import { navigationGroups, settingsItem } from "./navigation";

function isActive(pathname: string, href: string) {
  if (href === "/") {
    return pathname === "/";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SidebarNav({
  collapsed = false,
  onNavigate,
}: {
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const t = useTranslations("Nav");
  const shell = useTranslations("Shell");

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <nav className="flex flex-1 flex-col gap-6 overflow-y-auto px-3 py-4" aria-label={shell("main")}>
        {navigationGroups.map((group) => (
          <div key={group.key} className="flex flex-col gap-1">
            {collapsed ? null : (
              <p className="px-3 pb-1 text-[11px] font-medium tracking-[0.12em] text-muted-foreground uppercase">
                {t(`groups.${group.key}`)}
              </p>
            )}
            {group.items.map((item) => {
              const active = isActive(pathname, item.href);
              const label = t(item.labelKey);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  title={collapsed ? label : undefined}
                  onClick={onNavigate}
                  className={cn(
                    "flex h-10 items-center gap-3 rounded-lg px-3 text-sm text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    collapsed && "justify-center px-0",
                    active &&
                      "bg-sidebar-accent font-medium text-sidebar-accent-foreground",
                  )}
                >
                  <NavIcon name={item.icon} />
                  {collapsed ? <span className="sr-only">{label}</span> : <span>{label}</span>}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
      <div className="border-t border-sidebar-border p-3">
        <Link
          href={settingsItem.href}
          aria-current={isActive(pathname, settingsItem.href) ? "page" : undefined}
          title={collapsed ? t(settingsItem.labelKey) : undefined}
          onClick={onNavigate}
          className={cn(
            "flex h-10 items-center gap-3 rounded-lg px-3 text-sm text-sidebar-foreground transition-colors hover:bg-sidebar-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            collapsed && "justify-center px-0",
            isActive(pathname, settingsItem.href) &&
              "bg-sidebar-accent font-medium text-sidebar-accent-foreground",
          )}
        >
          <NavIcon name={settingsItem.icon} />
          {collapsed ? (
            <span className="sr-only">{t(settingsItem.labelKey)}</span>
          ) : (
            <span>{t(settingsItem.labelKey)}</span>
          )}
        </Link>
      </div>
    </div>
  );
}
