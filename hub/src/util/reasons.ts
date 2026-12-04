export const reportReasonLabels = [
  { id: "misleading-health-advice", label: "Misleading advice" },
  { id: "offensive-humor", label: "Offensive humor" },
  { id: "hate-speech", label: "Hate speech" },
  { id: "copyright", label: "Copyright" },
  { id: "fake-news", label: "False claims" },
] as const;

export const reasons = reportReasonLabels.map((reason) => reason.id);
