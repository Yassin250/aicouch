"""Front matter: cover page, declaration, approval, acknowledgement, abstract,
table of contents, lists of tables/figures, abbreviations."""

from dochelp import (
    para, rich, heading, page_break, add_page_number_footer, add_field,
    add_toc_field, add_list_field, BODY_FONT, HEAD_FONT, FIGURES, TABLES,
    _set_run_font,
)
from docx.shared import Pt, Cm
from docx.enum.text import WD_ALIGN_PARAGRAPH

TITLE = "AI STUDY COACH APP"
STUDENT = "BERWA DELA JOIE INES"
REG = "BBICTR/2024/48199"
UNIVERSITY = "MOUNT KIGALI UNIVERSITY"
PROGRAMME = "BACHELOR OF BUSINESS INFORMATION AND COMMUNICATION TECHNOLOGY"
SUPERVISOR = "Mr. Mussa"
SUBMISSION = "27 November 2026"
SCHOOL = "SCHOOL OF COMPUTING, INFORMATICS AND MEDIA STUDIES"


def cover(doc):
    # University line at the top
    para(doc, UNIVERSITY, 17, bold=True, align="center", space_after=2,
         spacing=1.0, font=HEAD_FONT)
    para(doc, SCHOOL, 11, bold=True, align="center", space_after=24,
         spacing=1.0, font=HEAD_FONT)

    # thin rule
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(40)
    p.paragraph_format.line_spacing = 1.0
    pbdr = p._p.get_or_add_pPr()
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn
    borders = OxmlElement("w:pBdr")
    bottom = OxmlElement("w:bottom")
    bottom.set(qn("w:val"), "single")
    bottom.set(qn("w:sz"), "8")
    bottom.set(qn("w:space"), "1")
    bottom.set(qn("w:color"), "000000")
    borders.append(bottom)
    pbdr.append(borders)

    para(doc, "FINAL YEAR PROJECT REPORT", 12, bold=True, align="center",
         space_after=26, spacing=1.0, font=HEAD_FONT)

    para(doc, TITLE, 26, bold=True, align="center", space_after=8,
         spacing=1.0, font=HEAD_FONT)
    para(doc,
         "An AI-Based Learning Assistant for Students of the School of Computing, "
         "Informatics and Media Studies",
         12, italic=True, align="center", space_after=56, spacing=1.15)

    # student details block
    rows = [
        ("Student Name", STUDENT.title()),
        ("Registration Number", REG),
        ("Programme", PROGRAMME.title()),
        ("Supervisor", SUPERVISOR),
    ]
    for label, value in rows:
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_after = Pt(4)
        p.paragraph_format.line_spacing = 1.0
        r1 = p.add_run(f"{label}:  ")
        _set_run_font(r1, BODY_FONT, 12, True)
        r2 = p.add_run(value)
        _set_run_font(r2, BODY_FONT, 12)

    para(doc, "", space_after=0, spacing=1.0)
    para(doc, "A project report submitted to the School of Computing, Informatics and "
              "Media Studies in partial fulfilment of the requirements for the award of the "
              "degree of Bachelor of Business Information and Communication Technology.",
         11, align="center", space_after=44, spacing=1.15)

    para(doc, "November 2026", 12, bold=True, align="center", space_after=0, spacing=1.0)


def declaration(doc):
    heading(doc, "DECLARATION", 1)
    para(doc, "")
    rich(doc, [
        "I, ", ("Berwa Dela Joie Ines", True), ", registration number ", ("BBICTR/2024/48199", True),
        ", hereby declare that this project report entitled ",
        ("“AI Study Coach App”", True),
        " is my own original work and has not been submitted for the award of any degree "
        "or qualification in this or any other institution of higher learning. All sources "
        "of information that were consulted have been acknowledged in the text and listed "
        "in the references. Where the work of others appears, it is indicated and the "
        "extent of the contribution is stated.",
    ], space_after=10)
    rich(doc, [
        "I further declare that the software described in this report was designed and "
        "implemented by me during the academic year 2025/2026, and that the screenshots, "
        "test cases and results presented here were produced from the working system.",
    ], space_after=36)

    for label in ("Signature", "Date"):
        p = doc.add_paragraph()
        p.paragraph_format.space_after = Pt(24)
        p.paragraph_format.line_spacing = 1.0
        r = p.add_run(f"{label}:  ......................................................")
        _set_run_font(r, BODY_FONT, 12)


def approval(doc):
    heading(doc, "APPROVAL", 1)
    para(doc, "")
    rich(doc, [
        "This project report has been submitted for examination with my approval as the "
        "university supervisor. It was carried out by Berwa Dela Joie Ines, registration "
        "number BBICTR/2024/48199, in the School of Computing, Informatics and Media "
        "Studies, Mount Kigali University.",
    ], space_after=24)

    for label, value in (
        ("Supervisor", "Mr. Mussa"),
        ("Department", "School of Computing, Informatics and Media Studies"),
        ("Signature", "......................................................"),
        ("Date", "......................................................"),
    ):
        p = doc.add_paragraph()
        p.paragraph_format.space_after = Pt(18)
        p.paragraph_format.line_spacing = 1.0
        r1 = p.add_run(f"{label}:  ")
        _set_run_font(r1, BODY_FONT, 12, True)
        r2 = p.add_run(value)
        _set_run_font(r2, BODY_FONT, 12)


def acknowledgement(doc):
    heading(doc, "ACKNOWLEDGEMENT", 1)
    para(doc, "")
    body = [
        "First, I thank God for the health, patience and strength that carried me through "
        "the whole of this study.",
        "I am grateful to Mount Kigali University, and in particular to the School of "
        "Computing, Informatics and Media Studies, for providing the environment, the "
        "laboratory access and the academic direction that made this project possible. "
        "The knowledge I gained in the Bachelor of Business Information and Communication "
        "Technology programme is the foundation on which this system was built.",
        "My sincere thanks go to my supervisor, Mr. Mussa, whose guidance, corrections "
        "and insistence on clarity shaped both the system and this report. His comments "
        "on the scope of the project and on the academic quality of the documentation "
        "were of great value throughout the work.",
        "I thank the lecturers of the School of Computing, Informatics and Media Studies "
        "who gave their time to discuss how students actually revise, and the fellow "
        "students of the BBICT and Computer Science programmes who tested the system and "
        "reported what did not work.",
        "I thank my classmates for the discussions, the shared debugging sessions and the "
        "encouragement that made long working hours bearable.",
        "Finally, I thank my family for their patience, prayers and unfailing material and "
        "moral support during the entire period of study. Their confidence in me has been "
        "a steady source of motivation.",
    ]
    for text in body:
        para(doc, text, size=12, align="justify")


def abstract(doc):
    heading(doc, "ABSTRACT", 1)
    para(doc, "")
    body = [
        "Students of the School of Computing, Informatics and Media Studies at Mount Kigali "
        "University follow intellectually demanding programmes such as the Bachelor of "
        "Business Information and Communication Technology (BBICT) and the Bachelor of "
        "Science in Computer Science. Many of them study from a mixture of lecture notes, "
        "handouts, past papers and slide decks, and they report three recurring problems: "
        "fragmented revision material, difficulty in testing their own understanding "
        "before a test, and a lack of structured study planning. Generic AI chatbots are "
        "readily available, but they answer from the open internet rather than from the "
        "student's own course notes, they cite nothing that a student can open and check, "
        "and they are not accountable to the academic structure of the institution.",

        "This project designed and implemented the AI Study Coach App, a web-based learning "
        "assistant that is grounded in the learning material a student uploads. The system "
        "was developed following the Waterfall software development life cycle, with "
        "requirements established from a review of existing learning support approaches, "
        "an inspection of the academic structure of the two programmes, and consultations "
        "with students and lecturing staff. Structurally the system is a three-tier "
        "application: a presentation tier built with React 19 and Next.js, an application "
        "tier of server components, route handlers and a service layer, and a data tier "
        "built on PostgreSQL 17 through the Prisma object-relational mapper. Authenticated "
        "and administrative access is controlled by bcrypt password hashing and a signed, "
        "HTTP-only session cookie.",

        "The distinguishing feature of the system is its retrieval-augmented answering "
        "pipeline. Uploaded files are text-extracted, normalised and split into overlapping "
        "chunks, which are indexed and, where an AI provider is configured, embedded as "
        "numeric vectors. When a student asks a question, only the chunks belonging to "
        "courses in which that student is enrolled are considered; the most relevant "
        "passages are retrieved and supplied to a large language model as context, and the "
        "answer returned cites the documents it used. A deliberate offline mode keeps the "
        "system demonstrable without an internet connection or an API key by quoting the "
        "best-matching sentences from the retrieved passages instead of generating new text. "
        "The same indexed material supports AI note summarisation, note improvement and the "
        "automatic generation of multiple-choice practice quizzes with marking, per-question "
        "explanations and topic-level diagnostics.",

        "The system was tested at unit, integration and validation levels. Unit tests "
        "confirmed the behaviour of validation schemas, text extraction, chunking and the "
        "optimised study-plan scheduling algorithm; integration tests confirmed the "
        "collaboration of the session, course-access and recommendation routines; "
        "validation tests exercised every recorded use case through the browser with both "
        "student and administrator accounts. All twenty validation test cases passed after "
        "defects found in the first cycle were corrected.",

        "The report concludes that grounding an AI assistant in a student's own material, "
        "and scoping it to the student's enrolment, produces answers that are more "
        "trustworthy and more useful for revision than a general-purpose chatbot. It "
        "recommends vector indexing in the database, mobile notification of study sessions, "
        "and integration with the institutional student records system as the next steps.",
    ]
    for text in body:
        para(doc, text, size=12, align="justify")

    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(10)
    p.paragraph_format.line_spacing = 1.4
    r1 = p.add_run("Keywords: ")
    _set_run_font(r1, BODY_FONT, 12, True)
    r2 = p.add_run("artificial intelligence; retrieval-augmented generation; intelligent "
                   "tutoring system; personalised learning; study planning; web application; "
                   "PostgreSQL; Next.js; Mount Kigali University.")
    _set_run_font(r2, BODY_FONT, 12, italic=True)


def toc(doc):
    title = doc.add_paragraph()
    title.paragraph_format.space_before = Pt(18)
    title.paragraph_format.space_after = Pt(10)
    title.paragraph_format.line_spacing = 1.15
    title.paragraph_format.keep_with_next = True
    run = title.add_run("TABLE OF CONTENTS")
    _set_run_font(run, BODY_FONT, 15, True)

    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(0)
    add_toc_field(p)


def list_of_figures(doc):
    heading(doc, "LIST OF FIGURES", 1)
    p = doc.add_paragraph()
    add_list_field(p, "Figure Caption")


def list_of_tables(doc):
    heading(doc, "LIST OF TABLES", 1)
    p = doc.add_paragraph()
    add_list_field(p, "Table Caption")


def abbreviations(doc):
    heading(doc, "LIST OF ABBREVIATIONS AND ACRONYMS", 1)
    para(doc, "")
    entries = [
        ("AI", "Artificial Intelligence"),
        ("API", "Application Programming Interface"),
        ("BBICT", "Bachelor of Business Information and Communication Technology"),
        ("BSC-CS", "Bachelor of Science in Computer Science"),
        ("CSS", "Cascading Style Sheets"),
        ("DFD", "Data Flow Diagram"),
        ("DOM", "Document Object Model"),
        ("ERD", "Entity Relationship Diagram"),
        ("GPA", "Grade Point Average"),
        ("HTTP", "Hypertext Transfer Protocol"),
        ("ITS", "Intelligent Tutoring System"),
        ("JSON", "JavaScript Object Notation"),
        ("JWT", "JSON Web Token"),
        ("LLM", "Large Language Model"),
        ("LMS", "Learning Management System"),
        ("MKU", "Mount Kigali University"),
        ("NLP", "Natural Language Processing"),
        ("OCR", "Optical Character Recognition"),
        ("ORM", "Object-Relational Mapper"),
        ("PDF", "Portable Document Format"),
        ("RAG", "Retrieval-Augmented Generation"),
        ("SQL", "Structured Query Language"),
        ("UI", "User Interface"),
        ("UML", "Unified Modeling Language"),
        ("UX", "User Experience"),
    ]
    t = doc.add_table(rows=0, cols=2)
    t.autofit = False
    for abbr, meaning in entries:
        cells = t.add_row().cells
        p = cells[0].paragraphs[0]
        p.paragraph_format.space_after = Pt(3)
        p.paragraph_format.line_spacing = 1.0
        r = p.add_run(abbr)
        _set_run_font(r, BODY_FONT, 11.5, True)
        p2 = cells[1].paragraphs[0]
        p2.paragraph_format.space_after = Pt(3)
        p2.paragraph_format.line_spacing = 1.0
        r2 = p2.add_run(meaning)
        _set_run_font(r2, BODY_FONT, 11.5)
        cells[0].width = Cm(3.4)
        cells[1].width = Cm(11.3)
