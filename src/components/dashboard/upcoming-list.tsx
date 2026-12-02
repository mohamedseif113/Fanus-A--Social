import type { UpcomingPost, UpcomingPostStatus } from "@/lib/dashboard/types";
import { EmptyState } from "./empty-state";

export function UpcomingList({
  items,
  locale,
  emptyTitle,
  emptyDescription,
  statusLabels,
}: {
  items: UpcomingPost[];
  locale: string;
  emptyTitle: string;
  emptyDescription: string;
  statusLabels: Record<UpcomingPostStatus, string>;
}) {
  if (items.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  const format = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  });

  return (
    <ul className="divide-y divide-border">
      {items.map((item) => (
        <li key={item.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
          <div className="flex items-start justify-between gap-3">
            <p className="text-sm text-foreground">{item.excerpt}</p>
            <span className="shrink-0 rounded-md bg-secondary px-2 py-1 text-xs text-secondary-foreground">
              {statusLabels[item.status]}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            <time dateTime={item.scheduledAt}>{format.format(new Date(item.scheduledAt))}</time>
            <span aria-hidden="true"> · </span>
            {item.accountLabel}
          </p>
        </li>
      ))}
    </ul>
  );
}
