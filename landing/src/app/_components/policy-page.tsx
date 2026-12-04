import type { ReactNode } from "react";

import { StorefrontShell } from "@/app/_components/storefront-shell";

export function PolicyPage({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <StorefrontShell>
      <article className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-6 pb-24 pt-32 text-left text-lg leading-relaxed">
        <p className="text-xs font-bold uppercase tracking-[0.22em] text-tappen-sunset-300">
          Tappen
        </p>
        <h1 className="font-bang text-5xl uppercase sm:text-6xl">{title}</h1>
        <p className="text-tappen-blue-200">Last updated: 4 December 2026</p>
        {children}
      </article>
    </StorefrontShell>
  );
}

export function PolicySection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3 rounded-3xl bg-tappen-blue-900/70 p-6">
      <h2 className="text-2xl font-bold">{title}</h2>
      <div className="flex flex-col gap-3 text-tappen-blue-100">{children}</div>
    </section>
  );
}
