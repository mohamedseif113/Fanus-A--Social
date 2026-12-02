export function PageHeader({
  title,
  description,
  meta,
}: {
  title: string;
  description: string;
  meta?: string;
}) {
  return (
    <header className="max-w-3xl">
      {meta ? (
        <p className="text-xs font-medium tracking-[0.12em] text-primary uppercase">{meta}</p>
      ) : null}
      <h1 className="text-2xl font-semibold tracking-tight text-foreground md:text-[1.75rem]">
        {title}
      </h1>
      <p className="mt-2 text-sm leading-6 text-muted-foreground md:text-[15px]">{description}</p>
    </header>
  );
}
