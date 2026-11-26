import { jsPDF } from "jspdf";

export type SummaryPdfOptions = {
  documentTitle: string;
  courseCode?: string | null;
  courseTitle?: string | null;
  programmeName?: string | null;
  summaryDate?: Date | string | null;
  summaryContent: string;
  fileName?: string | null;
};

/**
 * Strips basic inline markdown formatting for plain text measurements
 */
function cleanInlineMarkdown(text: string): string {
  return text
    .replace(/\*\*(.*?)\*\*/g, "$1") // bold
    .replace(/\*(.*?)\*/g, "$1") // italic
    .replace(/__(.*?)__/g, "$1")
    .replace(/_(.*?)_/g, "$1")
    .replace(/`([^`]+)`/g, "$1") // code
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1") // links
    .trim();
}

/**
 * Formats a Date into a clean academic string, e.g. "24 November 2026"
 */
function formatAcademicDate(dateInput?: Date | string | null): string {
  if (!dateInput) {
    return new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(new Date());
  }
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (isNaN(d.getTime())) {
    return new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(new Date());
  }
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(d);
}

/**
 * Generates an academic-grade, publication-quality PDF from summarised notes.
 * Handles headings, bullet points, numbered lists, multi-page layout and pagination.
 */
export function generateSummaryPdf(options: SummaryPdfOptions): jsPDF {
  const {
    documentTitle,
    courseCode,
    courseTitle,
    programmeName,
    summaryDate,
    summaryContent,
    fileName,
  } = options;

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = 210;
  const pageHeight = 297;
  const marginLeft = 20;
  const marginRight = 20;
  const contentWidth = pageWidth - marginLeft - marginRight; // 170 mm
  const marginTop = 22;
  const marginBottom = 22;
  const maxY = pageHeight - marginBottom;

  let currentY = marginTop;

  // Colors
  const brandDark = [35, 83, 71]; // #235347
  const inkDark = [26, 32, 44]; // #1a202c
  const mutedText = [100, 116, 139]; // #64748b
  const slateDark = [51, 65, 85]; // #334155
  const lineRule = [226, 232, 240]; // #e2e8f0
  const boxBg = [248, 250, 252]; // #f8fafc

  function checkPageBreak(requiredHeight: number) {
    if (currentY + requiredHeight > maxY) {
      doc.addPage();
      currentY = marginTop + 8; // extra top margin on subsequent pages
      renderRunningHeader();
    }
  }

  function renderRunningHeader() {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(mutedText[0], mutedText[1], mutedText[2]);

    const headerText = courseCode
      ? `${courseCode} · ${documentTitle}`
      : documentTitle;
    doc.text(headerText, marginLeft, marginTop);

    doc.setDrawColor(lineRule[0], lineRule[1], lineRule[2]);
    doc.setLineWidth(0.3);
    doc.line(marginLeft, marginTop + 2.5, pageWidth - marginRight, marginTop + 2.5);
  }

  // =========================================================================
  // PAGE 1: University Banner & Header
  // =========================================================================

  // Institution title
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(brandDark[0], brandDark[1], brandDark[2]);
  doc.text("MOUNT KIGALI UNIVERSITY", marginLeft, currentY);
  currentY += 4.5;

  // School
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(mutedText[0], mutedText[1], mutedText[2]);
  doc.text("School of Computing, Informatics and Media Studies", marginLeft, currentY);
  currentY += 4;

  // Thick accent line
  doc.setDrawColor(brandDark[0], brandDark[1], brandDark[2]);
  doc.setLineWidth(0.8);
  doc.line(marginLeft, currentY, pageWidth - marginRight, currentY);
  currentY += 6.5;

  // Document Title
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(inkDark[0], inkDark[1], inkDark[2]);
  const splitTitle = doc.splitTextToSize(documentTitle, contentWidth);
  doc.text(splitTitle, marginLeft, currentY);
  currentY += splitTitle.length * 7.5 + 2;

  // Metadata Card / Banner Box
  const metaHeight = courseCode || courseTitle ? 20 : 16;
  doc.setFillColor(boxBg[0], boxBg[1], boxBg[2]);
  doc.setDrawColor(lineRule[0], lineRule[1], lineRule[2]);
  doc.setLineWidth(0.4);
  doc.roundedRect(marginLeft, currentY, contentWidth, metaHeight, 2, 2, "FD");

  // Metadata details inside the box
  const formattedDate = formatAcademicDate(summaryDate);
  doc.setFontSize(8.5);

  let metaY = currentY + 5.5;

  if (courseCode || courseTitle) {
    doc.setFont("helvetica", "bold");
    doc.setTextColor(slateDark[0], slateDark[1], slateDark[2]);
    doc.text("Course:", marginLeft + 4, metaY);

    doc.setFont("helvetica", "normal");
    const courseStr = [courseCode, courseTitle].filter(Boolean).join(" — ");
    doc.text(courseStr, marginLeft + 24, metaY);

    metaY += 5;
  }

  doc.setFont("helvetica", "bold");
  doc.setTextColor(slateDark[0], slateDark[1], slateDark[2]);
  doc.text("Generated:", marginLeft + 4, metaY);

  doc.setFont("helvetica", "normal");
  const docMeta = `${formattedDate}  |  AI Study Coach Summarised Notes${fileName ? ` (${fileName})` : ""}`;
  doc.text(docMeta, marginLeft + 24, metaY);

  if (programmeName) {
    metaY += 5;
    doc.setFont("helvetica", "bold");
    doc.text("Programme:", marginLeft + 4, metaY);
    doc.setFont("helvetica", "normal");
    doc.text(programmeName, marginLeft + 24, metaY);
  }

  currentY += metaHeight + 7;

  // =========================================================================
  // BODY: Parse and Render Markdown
  // =========================================================================

  const rawLines = summaryContent.split("\n");

  let i = 0;
  while (i < rawLines.length) {
    const rawLine = rawLines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      // Paragraph spacing
      currentY += 2.5;
      i++;
      continue;
    }

    // Markdown horizontal rule
    if (/^(\*\*\*|---|___)$/.test(trimmed)) {
      checkPageBreak(5);
      doc.setDrawColor(lineRule[0], lineRule[1], lineRule[2]);
      doc.setLineWidth(0.3);
      doc.line(marginLeft, currentY, pageWidth - marginRight, currentY);
      currentY += 4;
      i++;
      continue;
    }

    // H1 Heading
    if (trimmed.startsWith("# ")) {
      const heading = cleanInlineMarkdown(trimmed.replace(/^#\s+/, ""));
      checkPageBreak(12);
      currentY += 3;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(13.5);
      doc.setTextColor(brandDark[0], brandDark[1], brandDark[2]);
      const lines = doc.splitTextToSize(heading, contentWidth);
      doc.text(lines, marginLeft, currentY);
      currentY += lines.length * 6 + 2;
      i++;
      continue;
    }

    // H2 Heading
    if (trimmed.startsWith("## ")) {
      const heading = cleanInlineMarkdown(trimmed.replace(/^##\s+/, ""));
      checkPageBreak(10);
      currentY += 2.5;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11.5);
      doc.setTextColor(inkDark[0], inkDark[1], inkDark[2]);
      const lines = doc.splitTextToSize(heading, contentWidth);
      doc.text(lines, marginLeft, currentY);
      currentY += lines.length * 5.2 + 2;
      i++;
      continue;
    }

    // H3 / H4 Heading
    if (trimmed.startsWith("### ") || trimmed.startsWith("#### ")) {
      const heading = cleanInlineMarkdown(
        trimmed.replace(/^###+\s+/, ""),
      );
      checkPageBreak(8);
      currentY += 2;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(slateDark[0], slateDark[1], slateDark[2]);
      const lines = doc.splitTextToSize(heading, contentWidth);
      doc.text(lines, marginLeft, currentY);
      currentY += lines.length * 4.8 + 1.5;
      i++;
      continue;
    }

    // Bullet points (- or * or •)
    const bulletMatch = trimmed.match(/^[-*•]\s+(.*)$/);
    if (bulletMatch) {
      const text = cleanInlineMarkdown(bulletMatch[1]);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.5);
      doc.setTextColor(inkDark[0], inkDark[1], inkDark[2]);

      const bulletIndent = 5;
      const textIndent = 9;
      const textWidth = contentWidth - textIndent;
      const lines = doc.splitTextToSize(text, textWidth);

      // Check if first line fits, else break page
      checkPageBreak(lines.length * 4.6 + 1.5);

      // Draw bullet point
      doc.setFillColor(brandDark[0], brandDark[1], brandDark[2]);
      doc.circle(marginLeft + bulletIndent, currentY - 1, 0.8, "F");

      // Print wrapped lines
      for (let l = 0; l < lines.length; l++) {
        if (currentY > maxY) {
          doc.addPage();
          currentY = marginTop + 8;
          renderRunningHeader();
        }
        doc.text(lines[l], marginLeft + textIndent, currentY);
        currentY += 4.5;
      }
      currentY += 1;
      i++;
      continue;
    }

    // Numbered lists (1. or 2.)
    const numMatch = trimmed.match(/^(\d+)\.\s+(.*)$/);
    if (numMatch) {
      const num = numMatch[1];
      const text = cleanInlineMarkdown(numMatch[2]);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.5);
      doc.setTextColor(inkDark[0], inkDark[1], inkDark[2]);

      const textIndent = 8;
      const textWidth = contentWidth - textIndent;
      const lines = doc.splitTextToSize(text, textWidth);

      checkPageBreak(lines.length * 4.6 + 1.5);

      // Print number label
      doc.setFont("helvetica", "bold");
      doc.setTextColor(brandDark[0], brandDark[1], brandDark[2]);
      doc.text(`${num}.`, marginLeft + 1, currentY);

      doc.setFont("helvetica", "normal");
      doc.setTextColor(inkDark[0], inkDark[1], inkDark[2]);
      for (let l = 0; l < lines.length; l++) {
        if (currentY > maxY) {
          doc.addPage();
          currentY = marginTop + 8;
          renderRunningHeader();
        }
        doc.text(lines[l], marginLeft + textIndent, currentY);
        currentY += 4.5;
      }
      currentY += 1;
      i++;
      continue;
    }

    // Blockquote (> text)
    if (trimmed.startsWith("> ")) {
      const quoteText = cleanInlineMarkdown(trimmed.replace(/^>\s+/, ""));
      doc.setFont("helvetica", "italic");
      doc.setFontSize(9.5);
      doc.setTextColor(slateDark[0], slateDark[1], slateDark[2]);

      const quoteIndent = 6;
      const textWidth = contentWidth - quoteIndent;
      const lines = doc.splitTextToSize(quoteText, textWidth);

      checkPageBreak(lines.length * 4.6 + 2);

      // Quote bar
      const barHeight = lines.length * 4.5;
      doc.setDrawColor(brandDark[0], brandDark[1], brandDark[2]);
      doc.setLineWidth(0.8);
      doc.line(marginLeft + 2, currentY - 2.5, marginLeft + 2, currentY - 2.5 + barHeight);

      for (let l = 0; l < lines.length; l++) {
        if (currentY > maxY) {
          doc.addPage();
          currentY = marginTop + 8;
          renderRunningHeader();
        }
        doc.text(lines[l], marginLeft + quoteIndent, currentY);
        currentY += 4.5;
      }
      currentY += 1.5;
      i++;
      continue;
    }

    // Regular paragraph
    const cleanText = cleanInlineMarkdown(trimmed);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(inkDark[0], inkDark[1], inkDark[2]);

    const lines = doc.splitTextToSize(cleanText, contentWidth);
    for (let l = 0; l < lines.length; l++) {
      if (currentY > maxY) {
        doc.addPage();
        currentY = marginTop + 8;
        renderRunningHeader();
      }
      doc.text(lines[l], marginLeft, currentY);
      currentY += 4.6;
    }
    currentY += 1.5;
    i++;
  }

  // =========================================================================
  // FOOTER: Running Page Numbers Across All Pages
  // =========================================================================
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);

    const footerY = pageHeight - 12;

    // Light line above footer
    doc.setDrawColor(lineRule[0], lineRule[1], lineRule[2]);
    doc.setLineWidth(0.3);
    doc.line(marginLeft, footerY - 3, pageWidth - marginRight, footerY - 3);

    // Left note
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(mutedText[0], mutedText[1], mutedText[2]);
    doc.text(
      "Mount Kigali University · AI Study Coach",
      marginLeft,
      footerY,
    );

    // Right page number
    const pageStr = `Page ${p} of ${totalPages}`;
    const strWidth = doc.getTextWidth(pageStr);
    doc.text(pageStr, pageWidth - marginRight - strWidth, footerY);
  }

  return doc;
}

