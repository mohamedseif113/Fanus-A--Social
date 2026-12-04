"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useTheme } from "@/components/theme-provider";
import { MonitorIcon, MoonIcon, SunIcon } from "@/components/icons";
import { cn } from "@/lib/utils";

const themes = ["light", "dark", "system"] as const;

export function ThemeSwitcher() {
  const t = useTranslations("Shell");
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const labels = {
    light: t("themeLight"),
    dark: t("themeDark"),
    system: t("themeSystem"),
  };

  const icons = {
    light: SunIcon,
    dark: MoonIcon,
    system: MonitorIcon,
  };

  return (
    <div
      role="group"
      aria-label={t("theme")}
      className="flex h-9 items-center rounded-lg border border-border bg-card p-0.5"
    >
      {themes.map((value) => {
        const Icon = icons[value];
        const selected = mounted && theme === value;
        return (
          <button
            key={value}
            type="button"
            aria-pressed={selected}
            title={labels[value]}
            onClick={() => setTheme(value)}
            className={cn(
              "grid size-8 place-items-center rounded-md text-muted-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              selected && "bg-secondary text-foreground",
            )}
          >
            <Icon />
            <span className="sr-only">{labels[value]}</span>
          </button>
        );
      })}
    </div>
  );
}
