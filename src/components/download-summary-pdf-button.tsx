"use client";

import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { generateSummaryPdf } from "@/lib/summary-pdf";

type Props = {
  documentTitle: string;
  courseCode?: string | null;
  courseTitle?: string | null;
  programmeName?: string | null;
  summaryDate?: Date | string | null;
  summaryContent: string;
  fileName?: string | null;
  variant?: "primary" | "ghost" | "secondary";
  className?: string;
};

export function DownloadSummaryPdfButton({
  documentTitle,
  courseCode,
  courseTitle,
  programmeName,
  summaryDate,
  summaryContent,
  fileName,
  variant = "ghost",
  className = "",
}: Props) {
  const [busy, setBusy] = useState(false);

  function handleDownload() {
    if (!summaryContent) return;

    setBusy(true);
    try {
      const doc = generateSummaryPdf({
        documentTitle,
        courseCode,
        courseTitle,
        programmeName,
        summaryDate,
        summaryContent,
        fileName,
      });

      const sanitizedTitle = (documentTitle || "Summary")
        .trim()
        .replace(/[^a-zA-Z0-9_\- ]/g, "")
        .replace(/\s+/g, "_");

      doc.save(`${sanitizedTitle}_Summary.pdf`);
    } catch (err) {
      console.error("Failed to generate PDF:", err);
    } finally {
      setBusy(false);
    }
  }

  const baseStyle =
    variant === "primary"
      ? "btn btn-primary"
      : variant === "secondary"
        ? "btn border border-line bg-surface hover:bg-surface-muted text-ink"
        : "btn btn-ghost border border-line bg-surface hover:bg-surface-muted text-ink";

  return (
    <button
      type="button"
      onClick={handleDownload}
      disabled={busy || !summaryContent}
      className={`${baseStyle} ${className}`}
      title="Download formatted academic PDF"
    >
      {busy ? (
        <>
          <Loader2 size={14} className="animate-spin" />
          Preparing PDF…
        </>
      ) : (
        <>
          <Download size={14} />
          Download PDF
        </>
      )}
    </button>
  );
}

