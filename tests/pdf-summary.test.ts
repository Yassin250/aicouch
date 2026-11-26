import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { generateSummaryPdf } from "../src/lib/summary-pdf";

describe("Feature 1: Download Summarised Notes as PDF", () => {
  const sampleSummary = `
# Relational Database Management Systems

## Core Concepts
Relational databases organise data into tables called relations. Each relation consists of rows (tuples) and columns (attributes).

### Normal Forms
* **1NF**: Atomic values with no repeating groups.
* **2NF**: In 1NF and no partial dependencies on composite primary key.
* **3NF**: In 2NF and no transitive functional dependencies.

### Step-by-Step Procedure
1. Identify all functional dependencies in the relation.
2. Determine the candidate keys.
3. Eliminate repeating groups for First Normal Form.
4. Separate partial dependencies for Second Normal Form.

> "Normalisation protects data integrity and reduces redundancy at the cost of requiring more table joins."

---

## Conclusion
Understanding database normalization is critical for relational database design and examination success.
`;

  it("should generate a valid PDF with document metadata", () => {
    const doc = generateSummaryPdf({
      documentTitle: "Database Normalisation and SQL",
      courseCode: "BBICT 1102",
      courseTitle: "Database Management Systems",
      programmeName: "Bachelor of Business Information and Communication Technology",
      summaryDate: new Date("2026-11-24"),
      summaryContent: sampleSummary,
      fileName: "lecture_notes_db.pdf",
    });

    assert.ok(doc, "PDF document instance should be created");
    const totalPages = doc.getNumberOfPages();
    assert.ok(totalPages >= 1, "PDF should have at least 1 page");

    // Output raw buffer/string to verify it produces valid PDF structure
    const output = doc.output();
    assert.ok(output.startsWith("%PDF-"), "Generated file should have valid PDF header");
    assert.ok(output.includes("MOUNT KIGALI UNIVERSITY"), "Should include institution name");
  });

  it("should handle long summaries and distribute across multiple pages without error", () => {
    // Generate a long summary with 60 paragraphs to test page breaking and pagination
    const longSections = Array.from({ length: 40 }, (_, idx) => {
      return `
## Topic Section ${idx + 1}
This is paragraph ${idx + 1} explaining advanced concepts in computer science, information systems, and database management at Mount Kigali University.
* Point A: Comprehensive overview of algorithmic design and computational complexity.
* Point B: Memory hierarchy, caching strategies, and performance optimisations.
`;
    }).join("\n\n");

    const doc = generateSummaryPdf({
      documentTitle: "Comprehensive Multi-page Notes on Software Engineering",
      courseCode: "BBICT 2201",
      courseTitle: "Software Engineering Principles",
      summaryContent: longSections,
    });

    const totalPages = doc.getNumberOfPages();
    assert.ok(
      totalPages > 1,
      `Long summary should span multiple pages, got ${totalPages} pages`,
    );

    const output = doc.output();
    assert.ok(output.startsWith("%PDF-"));
    assert.ok(output.includes(`Page ${totalPages} of ${totalPages}`));
  });

  it("should format when optional course or programme details are omitted", () => {
    const doc = generateSummaryPdf({
      documentTitle: "Standalone Study Notes",
      summaryContent: "A short summary without assigned course or programme.",
    });

    assert.ok(doc);
    assert.equal(doc.getNumberOfPages(), 1);
    const output = doc.output();
    assert.ok(output.startsWith("%PDF-"));
  });
});

