"""Chapter Two: Literature Review."""

from dochelp import para, rich, heading, page_break, table, figure, bullet


def key_term_definitions(doc, entries):
    for index, (term, definition) in enumerate(entries, start=1):
        paragraph = rich(
            doc,
            [(f"2.1.{index} {term}. ", True), definition],
            align="left",
        )
        paragraph.paragraph_format.keep_together = True


def build(doc):
    page_break(doc)
    heading(doc, "CHAPTER TWO: LITERATURE REVIEW", 1)
    para(doc, "")

    heading(doc, "2.0 Introduction", 2)
    for text in [
        "This chapter reviews the concepts and the existing approaches on which the project "
        "is built. It begins by defining the key terms that recur throughout the report, so "
        "that a term such as “intelligent tutoring system” or “retrieval-augmented "
        "generation” carries the same meaning in every chapter. It then examines the "
        "existing systems and practices through which students at the School of Computing, "
        "Informatics and Media Studies are currently supported in their learning, identifies "
        "their limitations in relation to the problem stated in Chapter One, and explains "
        "how the proposed AI Study Coach App addresses those limitations.",
        "The review is deliberately confined to sources that were available to the researcher "
        "and that are cited in the references: standard textbooks on database systems, "
        "software engineering and artificial intelligence, the published papers that "
        "introduced retrieval-augmented generation and the transformer architecture, the "
        "documented behaviour of the technologies that the system uses, and the learning "
        "platforms and AI tools that students actually encounter. No survey figures or "
        "usage statistics are quoted, because no primary survey was conducted for this "
        "chapter.",
    ]:
        para(doc, text, align="justify")

    heading(doc, "2.1 Definition of Key Terms", 2)
    para(doc,
         "The following terms are defined in the sense in which they are used in this "
         "project. Each definition is presented separately for ease of reference.",
         align="justify")
    key_term_definitions(doc, [
              ["System",
               "An organised set of people, processes, data and resources that work together "
               "to achieve a defined purpose. In this project, the system is the AI Study "
               "Coach application and the services that support it."],
              ["Information System",
               "An organised combination of people, procedures, data and software that "
               "collects, processes, stores and distributes information to support a "
               "decision or an activity. The AI Study Coach App is an information system "
               "for academic revision."],
              ["Artificial Intelligence (AI)",
               "The branch of computer science concerned with building systems that perform "
               "tasks normally requiring human intelligence, such as understanding language, "
               "reasoning over information and generating text."],
              ["AI Study Coach",
               "In this project, a web-based assistant that reads a student's own course "
               "material, answers questions from it with citations, summarises and improves "
               "it, generates practice quizzes from it, and organises the resulting revision "
               "into a plan."],
              ["Intelligent Tutoring System (ITS)",
               "A computer system that provides individualised instruction by modelling the "
               "subject matter, the learner and the teaching strategy, and adapting its "
               "feedback to the learner's state."],
              ["Personalised Learning",
               "Instruction and practice that are adjusted to the individual learner's "
               "programme, year of study, uploaded material and demonstrated weaknesses, "
               "rather than delivered identically to a whole class."],
              ["Large Language Model (LLM)",
               "A neural network trained on very large text corpora to predict and generate "
               "text. In this system an LLM is used to write explanations, summaries and "
               "quiz questions."],
              ["Retrieval-Augmented Generation (RAG)",
               "An architecture in which relevant passages are first retrieved from a "
               "document collection and then supplied to a language model as context, so "
               "that the generated answer is grounded in those passages and can cite them."],
              ["Embedding",
               "A numeric vector representation of a piece of text such that texts with "
               "similar meaning have vectors that are close together, which allows similarity "
               "search over a document collection."],
              ["Natural Language Processing (NLP)",
               "The field of AI concerned with the interaction between computers and human "
               "language, including text extraction, tokenisation, summarisation and question "
               "answering, all of which occur in this system."],
              ["Machine Learning",
               "The subfield of AI in which a program improves at a task by learning "
               "patterns from data instead of following hand-written rules. This project "
               "consumes machine-learned models through an API rather than training them."],
              ["Optical Character Recognition (OCR)",
               "The conversion of an image of text, such as a photograph of handwritten or "
               "printed notes, into machine-readable characters. The system uses it when a "
               "student uploads an image."],
              ["Database",
               "An organised collection of related data stored so that it can be retrieved, "
               "updated and protected consistently. This system uses a PostgreSQL relational "
               "database with sixteen tables."],
              ["Relational Database Management System",
               "Software that stores data in relations (tables) and enforces primary keys, "
               "foreign keys and integrity constraints, and answers queries written in SQL. "
               "PostgreSQL 17 is the one used here."],
              ["Object-Relational Mapper (ORM)",
               "A library that maps objects in application code to rows in a relational "
               "database. Prisma is used as the ORM in this project."],
              ["Learning Management System (LMS)",
               "A platform that administers courses, distributes learning material, "
               "collects assignments and records grades for an institution. An LMS is "
               "course-centred and administered by staff; the AI Study Coach is "
               "student-centred and driven by material the student uploads."],
              ["Authentication and Authorisation",
               "Authentication establishes who a user is; authorisation decides what that "
               "user may reach. Here a signed session cookie authenticates, and a "
               "role-and-enrolment check authorises."],
              ["Course",
               "A single taught unit of a programme, identified by a code such as BBICT2103, "
               "with a credit value, a year of study and a semester."],
              ["Enrolment",
               "The recorded association between a student and a course, which is the basis "
               "on which the system decides which material, quizzes and conversations that "
               "student may see."],
              ["Chunk",
               "A passage of approximately nine hundred characters produced by splitting an "
               "extracted document; chunks are the unit of retrieval and embedding."],
              ["Citation (source reference)",
               "A numbered reference such as [1] attached to an AI answer, pointing to the "
               "document from which the supporting passage was retrieved."],
              ["Topic mastery",
               "The proportion of questions a student has answered correctly for a given "
               "quiz topic, derived from stored quiz attempts."],
              ["Academic integrity",
               "The principle that submitted work is the student's own. The assistant is "
               "instructed to explain concepts and not to produce work intended for "
               "submission."],
          ])

    heading(doc, "2.2 Existing System vs Proposed System", 2)

    heading(doc, "2.2.1 Existing System", 3)
    for text in [
        "Before the project began, the learning support available to a student of the School "
        "of Computing, Informatics and Media Studies consisted of four elements, which are "
        "examined below.",
    ]:
        para(doc, text, align="justify")

    rich(doc, [("(a) Manual distribution of files and personal revision", True)])
    para(doc,
         "Lecturers distribute notes, slides and tutorial sheets as files, and students "
         "assemble their own private collection of study material. This is the dominant "
         "practice in the School. It has the merit of being simple and requires no "
         "infrastructure, but it places the entire burden of organisation on the student. "
         "The same course may be represented by a word-processor document, a presentation "
         "deck, a photographed page of a notebook and a scanned past paper, and nothing "
         "connects them. Searching that collection for the definition of a concept means "
         "opening files one at a time. Testing oneself means reading the notes again, which "
         "is the least effective form of revision, because recognition is mistaken for "
         "recall.", align="justify")

    rich(doc, [("(b) Institutional learning management systems", True)])
    para(doc,
         "A conventional learning management system administers courses: it holds the "
         "official material, accepts assignment submissions, runs discussion forums and "
         "records grades. It is an administrative instrument, structured around the course "
         "and controlled by the institution. It does not read the student's own notes, it "
         "cannot answer a question about them, and it does not generate practice questions "
         "from them. Its unit of organisation is the class, not the individual learner.",
         align="justify")

    rich(doc, [("(c) General-purpose AI chatbots", True)])
    para(doc,
         "Students increasingly use publicly available conversational AI tools for "
         "explanation. These tools are fluent and fast, but for academic revision they carry "
         "four problems. The answer comes from material outside the course, so it may use a "
         "definition, a notation or a worked method that differs from the lecturer's. The "
         "answer carries no citation to anything the student can open and verify. The tool "
         "has no idea which programme, year or course the student is studying, so it cannot "
         "scope its answer. Finally, nothing prevents it from writing text that the student "
         "then submits as their own work.", align="justify")

    rich(doc, [("(d) Traditional intelligent tutoring systems", True)])
    para(doc,
         "Academic intelligent tutoring systems do model the learner and do adapt instruction, "
         "and their results in well-defined domains such as algebra and physics are well "
         "documented. Their weakness in this context is one of cost and fit. A classical "
         "tutoring system needs a hand-authored domain model, a set of expert rules for "
         "feedback and a bank of exercises, all built by subject specialists for each course. "
         "For a School with dozens of courses whose content changes every semester, that "
         "authoring effort cannot be sustained.", align="justify")

    heading(doc, "2.2.2 Proposed System", 3)
    for text in [
        "The proposed AI Study Coach App keeps what is useful in each of those approaches and "
        "removes their principal weakness. From the manual approach it keeps the student's "
        "own material and makes it the single source of truth. From the learning management "
        "system it keeps authentication, roles and the institutional academic structure of "
        "programmes, courses and enrolments. From the general AI assistant it keeps natural "
        "language explanation but constrains it with retrieval and citation. From the "
        "intelligent tutoring system it keeps adaptation to the learner, but derives the "
        "learner model from the student's own quiz attempts rather than from hand-authored "
        "rules.",
        "Concretely, the proposed system provides the following capabilities, all of which "
        "are implemented and demonstrated in Chapters Five and Six:",
    ]:
        para(doc, text, align="justify")
    for text in [
        "Registration and role-based sign-in. A student registers with a full name, an email "
        "address, a registration number, a programme and a year of study, and is "
        "automatically enrolled in every course of that programme up to that year. "
        "Administrators are created by the institution.",
        "Study material management. A student uploads PDF, DOCX, PPTX, TXT, Markdown, PNG, "
        "JPEG or WebP files up to 15 MB; the server extracts the text (using OCR for images), "
        "splits it into overlapping chunks and indexes it against the chosen course.",
        "A grounded AI study assistant. A question is answered from the retrieved passages of "
        "the courses in which the student is enrolled, with a numbered source list, and with "
        "an explicit refusal when the material does not cover the question.",
        "AI note summarisation and note improvement, producing a structured summary or a "
        "corrected and reorganised version of the student's own notes.",
        "An automatic quiz generator that writes between three and ten multiple-choice "
        "questions from a chosen course or document, hides the correct answers until "
        "submission, marks the answers on the server and explains every question.",
        "A study planner that distributes a requested number of sessions across a date range, "
        "optionally concentrating on the topics the student has failed in quizzes, and "
        "records completion.",
        "Progress tracking and recommendations: score history, per-course performance, topic "
        "mastery, and topic-level recommendations created automatically from incorrect "
        "answers.",
        "An administrative module for accounts, roles, deactivation, password resets, "
        "programmes, courses, enrolments, usage counters, AI service status and an audit "
        "trail of authentication, upload and AI events.",
    ]:
        bullet(doc, text)

    para(doc,
         "Table 2.2 compares the existing approach with the proposed system criterion by "
         "criterion. The comparison is a statement about the design of the two approaches, "
         "not the result of a measured study.", align="justify")
    table(doc, "2.2", "Comparison of the existing approach and the proposed system",
          ["Criterion", "Existing approach (files, LMS and general AI tools)",
           "Proposed AI Study Coach App"],
          [
              ["Source of answers",
               "The open internet, the lecturer's files, or the student's memory",
               "Only the learning material the student has uploaded for a course the student "
               "is enrolled in"],
              ["Verifiability",
               "None for a chatbot answer; manual re-reading for files",
               "Every answer carries numbered citations to the documents used"],
              ["Scope",
               "Not aware of programme, year or enrolment",
               "Programmes, courses and enrolments are first-class data; every query is "
               "scoped to the student's enrolment"],
              ["Material formats",
               "Whichever format the lecturer happened to use",
               "PDF, DOCX, PPTX, TXT, Markdown and images of notes, all extracted and indexed"],
              ["Self-testing",
               "Not supported; the student re-reads notes",
               "Practice quizzes generated from the material, marked on the server, with "
               "explanations and topic diagnostics"],
              ["Diagnosis of weakness",
               "None until a marked assessment is returned",
               "Incorrect answers immediately create topic-level recommendations"],
              ["Planning",
               "Personal, informal and easily abandoned",
               "Study plans that distribute sessions across a date range and track completion "
               "alongside deadlines"],
              ["Continuity without internet",
               "A chatbot stops working",
               "The system falls back to extractive answers from the indexed material and "
               "remains demonstrable"],
              ["Academic integrity",
               "A general chatbot will write submittable text on request",
               "The assistant is instructed to explain concepts and not to produce work for "
               "submission"],
              ["Administration",
               "Outside the student's reach",
               "Account, programme, course, enrolment, monitoring and audit functions in one "
               "administrative module"],
          ],
          widths=[2.4, 5.4, 7.0], font_size=9.5)

    heading(doc, "2.2.3 The Retrieval-Augmented Approach and Its Literature", 3)
    para(doc,
         "The design decision that separates the proposed system from a general chatbot is "
         "the retrieval-augmented pipeline illustrated in Figure 2.1. The approach was "
         "introduced by Lewis and colleagues, who showed that combining a parametric language "
         "model with a non-parametric retriever produces answers that are more specific, more "
         "diverse and easier to attribute to a source than a model that relies on its "
         "training data alone (Lewis et al., 2020). The transformer architecture on which "
         "modern language models are built was introduced by Vaswani and colleagues "
         "(Vaswani et al., 2017), and the broader programme of pre-training a general "
         "language model and then adapting it to a task is described by Brown and colleagues "
         "(Brown et al., 2020).", align="justify")
    figure(doc, "fig-2-1-rag.png", "2.1",
           "Structure of a retrieval-augmented generation pipeline as implemented in the system",
           width_cm=15.0,
           source="Source: adapted from Lewis et al. (2020) and the implementation described "
                  "in Chapter Five.")
    para(doc,
         "Two properties of this architecture matter for the present project. First, "
         "grounding: because the model is asked to answer from numbered passages, an answer "
         "that the passages do not support can be rejected by the student simply by reading "
         "the cited document. Second, scope: because retrieval is performed over a document "
         "collection that the application controls, restricting that collection to the "
         "student's enrolled courses restricts what the assistant can say. Both properties "
         "are implemented in the retrieval layer described in Section 5.4.", align="justify")
    para(doc,
         "On the tutoring side, the system draws on the long tradition of intelligent "
         "tutoring systems described by Wenger (1987) and by Nwana (1990), and on the "
         "argument of VanLehn (2011) that the effectiveness of tutoring depends more on the "
         "quality and frequency of interaction than on the sophistication of the learner "
         "model. The AI Study Coach adopts that argument in a practical way: rather than "
         "attempting to model the student in detail, it interacts frequently (question, "
         "answer, quiz, result, recommendation, plan) and lets the accumulated quiz attempts "
         "stand in for the learner model.", align="justify")

    heading(doc, "2.2.4 Technologies Reviewed", 3)
    para(doc,
         "The technologies chosen for the implementation were reviewed against the "
         "requirements before the design was fixed:", align="justify")
    for text in [
        "Relational databases. Codd's relational model (Codd, 1970) and the treatment of "
        "normalisation in Elmasri and Navathe (2016) and Connolly and Begg (2015) were used "
        "to design the sixteen-table schema in third normal form described in Section 5.3. "
        "PostgreSQL was selected because it enforces primary keys, foreign keys and "
        "uniqueness constraints in the database itself, so that the application cannot "
        "create inconsistent records.",
        "Application frameworks. Next.js with React was selected because it allows the "
        "server-rendered pages and the API endpoints of a three-tier application to be "
        "delivered from one codebase, which suits a project that must be demonstrable on a "
        "single machine. The separation of presentation, application and data logic is "
        "maintained within that codebase, as described in Chapter Five.",
        "Object-relational mapping. Prisma was selected over hand-written SQL because the "
        "schema is declared once in a single file that generates both the typed client and "
        "the database migration, which reduces the risk of the code and the database drifting "
        "apart (Prisma, 2025).",
        "Artificial intelligence. A provider-independent client was written so that the same "
        "application can call a cloud model, a free aggregator or a locally hosted model "
        "without changes to the rest of the code. Google Gemini is the default provider "
        "because it offers both text generation and an embedding endpoint under one free "
        "tier (Google, 2025).",
        "Text extraction. Scanned documents and photographs required optical character "
        "recognition; the Tesseract engine, accessed through its JavaScript port, was used "
        "for that purpose (Smith, 2007).",
    ]:
        bullet(doc, text)

    heading(doc, "2.2.5 Summary of the Review", 3)
    para(doc,
         "The review shows that the individual components of the proposed system are each "
         "well established: relational databases, web application architecture, retrieval-"
         "augmented generation and intelligent tutoring have long literatures. What is not "
         "established, and what this project contributes, is a design that combines them for "
         "a specific institutional context, so that a student's own uploaded material becomes "
         "the knowledge base of a tutor that is scoped to that student's enrolment, that "
         "cites what it says, that tests the student against the same material and that turns "
         "the results of those tests into a revision plan.", align="justify")
