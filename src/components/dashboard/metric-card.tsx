import type { MetricState } from "@/lib/dashboard/types";

export function MetricCard({
  title,
  description,
  state,
  locale,
  emptyLabel,
  unavailableLabel,
}: {
  title: string;
  description: string;
  state: MetricState;
  locale: string;
  emptyLabel: string;
  unavailableLabel: string;
}) {
  const value =
    state.status === "ready"
      ? new Intl.NumberFormat(locale).format(state.value)
      : state.status === "empty"
        ? emptyLabel
        : unavailableLabel;

  return (
    <article className="rounded-xl border border-border bg-card p-5">
      <h2 className="text-sm font-medium text-muted-foreground">{title}</h2>
      <p
        className={
          state.status === "ready"
            ? "mt-4 text-3xl font-semibold tracking-tight text-foreground"
            : "mt-4 text-lg font-semibold tracking-tight text-foreground"
        }
      >
        {value}
      </p>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">{description}</p>
    </article>
  );
}
