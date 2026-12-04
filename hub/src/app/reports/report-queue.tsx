"use client";

import { api } from "@/trpc/react";
import { reportReasonLabels } from "@/util/reasons";

function reasonLabel(id: string): string {
  return reportReasonLabels.find((reason) => reason.id === id)?.label ?? id;
}

export function ReportQueue() {
  const reports = api.moderation.list.useQuery();
  const resolve = api.moderation.resolve.useMutation({
    onSuccess: () => {
      void reports.refetch();
    },
  });

  if (reports.isPending) return <p>Loading reports.</p>;
  if (reports.isError) return <p>{reports.error.message}</p>;
  if (reports.data.length === 0) return <p>No open reports.</p>;

  return (
    <div className="flex flex-col gap-4">
      {reports.data.map((card) => (
        <article key={card.cardId} className="flex flex-col gap-3 rounded bg-tappen-blue-900/40 p-4">
          <p className="text-xl">{card.content}</p>
          <p className="text-sm text-tappen-blue-200">
            {card.authorName}. {card.reports.length} open. {card.moderation}
          </p>
          <ul className="flex flex-col gap-1 text-sm">
            {card.reports.map((report) => (
              <li key={report.id}>
                {reasonLabel(report.reason)}. {report.guest ? "Guest" : "Account"}.{" "}
                {report.createdAt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={resolve.isPending}
              onClick={() => {
                resolve.mutate({ cardId: card.cardId, action: "dismiss" });
              }}
              className="rounded-full bg-tappen-blue-800 px-4 py-2 text-sm font-semibold"
            >
              Dismiss
            </button>
            <button
              type="button"
              disabled={resolve.isPending}
              onClick={() => {
                resolve.mutate({ cardId: card.cardId, action: "remove" });
              }}
              className="rounded-full bg-tappen-sunset-500 px-4 py-2 text-sm font-bold text-tappen-blue-900"
            >
              Remove
            </button>
          </div>
          <p className="text-sm text-tappen-blue-200">
            Dismiss shows the card on Discover again. Remove hides it from public play.
          </p>
        </article>
      ))}
    </div>
  );
}
