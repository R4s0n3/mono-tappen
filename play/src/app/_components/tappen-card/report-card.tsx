"use client";

import { useState } from "react";
import { FlagIcon } from "@heroicons/react/24/outline";
import { XMarkIcon } from "@heroicons/react/24/solid";

import { hideCardOnThisDevice, reportDeviceId } from "@/client/hidden-cards";
import { api } from "@/trpc/react";
import { reportReasonLabels } from "@/util/reasons";

import Modal from "../modal";

export function ReportControl({ cardId }: { cardId: string }) {
  const [message, setMessage] = useState<string | null>(null);
  const report = api.card.reportCard.useMutation({
    onSuccess: () => {
      hideCardOnThisDevice(cardId);
      setMessage("Reported. This card is hidden for you.");
    },
    onError: (error) => {
      setMessage(error.message);
    },
  });

  return (
    <>
      <button
        type="button"
        aria-label="Report"
        disabled={report.isPending}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setMessage("Report this card");
        }}
        className="flex min-h-11 min-w-11 items-center justify-center p-1 disabled:opacity-50"
      >
        <FlagIcon className="size-6 text-tappen-blue-500" />
      </button>
      <Modal selector={cardId} show={message !== null}>
        <span
          className="absolute left-0 top-0 z-50 flex size-full flex-col items-end justify-center gap-2 p-4 pb-16"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => event.stopPropagation()}
        >
          <div className="flex w-full flex-col items-center justify-center gap-2 text-tappen-blue-50">
            <span className="rounded bg-tappen-purple-400 p-2 text-center">{message}</span>
            {message === "Report this card" ? (
              <div className="flex w-full flex-col gap-2 rounded bg-tappen-blue-500/80 p-2">
                {reportReasonLabels.map((reason) => (
                  <button
                    key={reason.id}
                    type="button"
                    disabled={report.isPending}
                    onClick={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      void report.mutateAsync({
                        reason: reason.id,
                        cardId,
                        deviceId: reportDeviceId(),
                      });
                    }}
                    className="rounded bg-tappen-purple-400 p-2 font-sans text-sm disabled:opacity-50"
                  >
                    {reason.label}
                  </button>
                ))}
                <button
                  type="button"
                  aria-label="Close"
                  className="flex w-full items-center justify-center p-2 text-center"
                  onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    setMessage(null);
                  }}
                >
                  <XMarkIcon className="size-8" />
                </button>
              </div>
            ) : null}
          </div>
        </span>
      </Modal>
    </>
  );
}
