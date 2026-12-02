import { EmptyState } from "./empty-state";
import type { ActivityItem } from "@/lib/dashboard/types";

export function ActivityList({
  items,
  locale,
  emptyTitle,
  emptyDescription,
}: {
  items: ActivityItem[];
  locale: string;
  emptyTitle: string;
  emptyDescription: string;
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
        <li key={item.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
          <p className="text-sm text-foreground">{item.summary}</p>
          <time className="text-xs text-muted-foreground" dateTime={item.occurredAt}>
            {format.format(new Date(item.occurredAt))}
          </time>
        </li>
      ))}
    </ul>
  );
}
