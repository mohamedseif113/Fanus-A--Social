"use client";

import { useLocale, useTranslations } from "next-intl";
import { usePathname } from "@/i18n/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { MenuIcon, PanelIcon } from "@/components/icons";
import { cn } from "@/lib/utils";
import { BrandMark } from "./brand-mark";
import { LanguageSwitcher } from "./language-switcher";
import { SidebarNav } from "./sidebar-nav";
import { ThemeSwitcher } from "./theme-switcher";
import { signOut } from "@/lib/auth/actions";
import { Button } from "@/components/ui/button";

export type ShellAccount = {
  fullName: string;
  organizationName: string;
};

const STORAGE_KEY = "fanus.sidebar.collapsed";

export function AppShell({
  children,
  account = null,
}: {
  children: ReactNode;
  account?: ShellAccount | null;
}) {
  const t = useTranslations("Shell");
  const locale = useLocale();
  const pathname = usePathname();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const dialogTitleId = useId();
  const [collapsed, setCollapsed] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (window.localStorage.getItem(STORAGE_KEY) === "1") {
      setCollapsed(true);
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) {
      return;
    }
    window.localStorage.setItem(STORAGE_KEY, collapsed ? "1" : "0");
  }, [collapsed, ready]);

  useEffect(() => {
    dialogRef.current?.close();
  }, [pathname]);

  function openNavigation() {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
  }

  function closeNavigation() {
    dialogRef.current?.close();
  }

  return (
    <div className="flex min-h-screen bg-background">
      <aside
        className={cn(
          "sticky top-0 hidden h-screen shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-200 lg:flex",
          collapsed ? "w-[4.5rem]" : "w-64",
        )}
      >
        <div className={cn("flex h-16 items-center border-b border-sidebar-border", collapsed ? "justify-center px-2" : "px-4")}>
          <BrandMark compact={collapsed} />
        </div>
        <SidebarNav collapsed={collapsed} />
      </aside>

      <dialog
        ref={dialogRef}
        className="nav-dialog"
        aria-labelledby={dialogTitleId}
      >
        <div className="flex h-full flex-col">
          <div className="flex h-16 items-center justify-between border-b border-sidebar-border px-4">
            <BrandMark />
            <button
              type="button"
              onClick={closeNavigation}
              className="grid size-9 place-items-center rounded-md text-sidebar-foreground hover:bg-sidebar-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="sr-only">{t("closeNavigation")}</span>
              <span aria-hidden="true" className="text-lg leading-none">
                ×
              </span>
            </button>
          </div>
          <p id={dialogTitleId} className="sr-only">
            {t("openNavigation")}
          </p>
          <SidebarNav onNavigate={closeNavigation} />
        </div>
      </dialog>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border bg-background px-4 md:px-6">
          <button
            type="button"
            onClick={openNavigation}
            className="grid size-9 place-items-center rounded-md border border-border text-foreground lg:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <MenuIcon />
            <span className="sr-only">{t("openNavigation")}</span>
          </button>
          <button
            type="button"
            aria-pressed={collapsed}
            onClick={() => setCollapsed((value) => !value)}
            className="hidden size-9 place-items-center rounded-md border border-border text-foreground lg:grid focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <PanelIcon />
            <span className="sr-only">{collapsed ? t("expandSidebar") : t("collapseSidebar")}</span>
          </button>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-foreground">
              {account?.organizationName ?? t("workspace")}
            </p>
            <p className="truncate text-xs text-muted-foreground">{account?.fullName ?? t("signedOut")}</p>
          </div>
          <div className="ml-auto flex items-center gap-2">
            {account ? (
              <form action={signOut}>
                <input type="hidden" name="locale" value={locale} />
                <Button type="submit" variant="ghost" size="sm">
                  {t("signOut")}
                </Button>
              </form>
            ) : null}
            <LanguageSwitcher />
            <ThemeSwitcher />
          </div>
        </header>
        <main id="content" className="flex-1 px-4 py-6 md:px-8 md:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
