import type { ReactNode } from "react";

type Props = {
  title: string;
  description?: string;
  children: ReactNode;
};

/** Heading + body for one Settings subsection page. */
export function SettingsSection({ title, description, children }: Props) {
  return (
    <section className="flex min-w-0 flex-col gap-4">
      <div>
        <h2 className="text-base font-bold text-foreground">{title}</h2>
        {description ? (
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {children}
    </section>
  );
}
