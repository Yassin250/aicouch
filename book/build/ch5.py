"""Chapter Five: System Design."""

from dochelp import para, rich, heading, page_break, table, figure, bullet, code_block


def build(doc):
    page_break(doc)
    heading(doc, "CHAPTER FIVE: SYSTEM DESIGN", 1)
    para(doc, "")

    heading(doc, "5.0 Introduction", 2)
    for text in [
        "This chapter presents the design of the delivered system. It describes the input "
        "forms through which data enters the application, the output screens through which "
        "information is returned to the student and the administrator, and the database "
        "structure that holds the data. Every screen shown in this chapter is a screenshot of "
        "the running application, captured at a fixed viewport of 1440 by 900 pixels with the "
        "seeded demonstration data, and no mock-up or illustration is presented as if it were "
        "part of the system.",
        "The application is a three-tier design delivered from a single codebase. The "
        "presentation tier is built from React 19 components styled with Tailwind CSS and "
        "rendered by the Next.js App Router. The application tier consists of server "
        "components that read data for a page, route handlers that accept requests under "
        "src/app/api, and a service layer in src/lib that holds authentication, course access "
        "control, text extraction, storage and the AI operations. The data tier is a "
        "PostgreSQL 17 database accessed exclusively through Prisma. The separation is "
        "maintained strictly: no page component contains SQL, and no database call is made "
        "from a client component.",
    ]:
        para(doc, text, align="justify")
    table(doc, "5.1", "Layers of the application architecture",
          ["Tier", "Location in the codebase", "Responsibility"],
          [
              ["Presentation",
               "src/app (pages), src/components",
               "Layout, forms, tables, charts and dialogs. Client components handle "
               "interaction; no database access."],
              ["Application — pages",
               "src/app/(app)/*", "Server components that authenticate the user, fetch the "
               "data the page needs and render it."],
              ["Application — endpoints",
               "src/app/api/*", "Request handlers for registration, sign-in, uploads, chat, "
               "quizzes, plans, activities, deadlines, recommendations, password change and "
               "administration."],
              ["Application — services",
               "src/lib/*", "Authentication and role guards, course access control, session "
               "handling, text extraction, file storage, event logging and validation "
               "schemas."],
              ["AI processing",
               "src/lib/ai/*", "Provider client, chunking and retrieval, prompt templates, "
               "quiz generation, summarisation and the offline fallbacks."],
              ["Data", "prisma/schema.prisma", "Sixteen relations accessed through the "
               "Prisma client; the database enforces keys, uniqueness and referential "
               "integrity."],
          ],
          widths=[2.2, 3.8, 8.4], font_size=9.5)

    heading(doc, "5.1 Input Design", 2)
    para(doc,
         "Input design is concerned with the forms by which a user enters data, the "
         "validation applied to each field, and the feedback given when a value is rejected. "
         "All interface forms post to a route handler that validates the body with a Zod "
         "schema and returns a message naming the first field that failed. Validation errors "
         "are therefore reported consistently whether the input arrives from a browser form "
         "or from a direct request.", align="justify")

    heading(doc, "5.1.1 Login Page", 3)
    para(doc,
         "The login page is the entry point for both students and administrators. It is "
         "divided into a dark information panel and a white form panel. The information panel "
         "states the School, the audience of the system and three assurances: answers come "
         "from the student's own notes, material is built for revision, and access is scoped "
         "to the enrolment. The form collects an email address and a password.", align="justify")
    figure(doc, "fig5-1-login.png", "5.1", "Login page", width_cm=15.6)
    table(doc, "5.2", "Input fields of the login form",
          ["Field", "Control", "Validation", "Failure message"],
          [
              ["Email address", "Text input, type email",
               "Required; trimmed; lower-cased; must match the pattern "
               "name@domain.tld", "“Enter a valid email address”"],
              ["Password", "Password input with reveal toggle",
               "Required; at least one character at this step", "“Enter your password”"],
              ["Submit", "Button", "—",
               "On invalid credentials: “Incorrect email or password.” On a deactivated "
               "account: “This account has been deactivated. Contact the administrator.”"],
          ],
          widths=[2.2, 3.2, 4.6, 4.4], font_size=9.5)
    para(doc,
         "Two security decisions are visible in the design of this form. The same message is "
         "returned for an unknown email address and for a wrong password, so that the form "
         "cannot be used to discover which accounts exist; and every failed attempt is "
         "written to the audit trail with the email address used, so that repeated attempts "
         "are visible to the administrator.", align="justify")

    heading(doc, "5.1.2 Registration Page", 3)
    para(doc,
         "Registration is open to students of the two programmes. The form is deliberately "
         "short: six fields, of which one is optional. The programme is selected from the "
         "programmes stored in the database rather than typed, which prevents inconsistent "
         "names, and the year of study is a select list of years one to five.", align="justify")
    figure(doc, "fig5-3-register.png", "5.2", "Registration (create account) page",
           width_cm=15.6)
    table(doc, "5.3", "Input fields of the registration form",
          ["Field", "Control", "Validation", "Effect on submission"],
          [
              ["Full name", "Text input", "Required; 3 to 80 characters after trimming",
               "Stored on the account"],
              ["Email address", "Text input", "Required; valid pattern; unique in the "
               "database", "Used as the sign-in identifier"],
              ["Registration number", "Text input", "Optional; up to 30 characters; unique "
               "when supplied", "Stored for identification and display"],
              ["Year of study", "Select list, years 1 to 5", "Required; integer 1 to 5",
               "Determines which courses the student is enrolled in"],
              ["Programme", "Select list from the Programme table", "Required; must exist",
               "Determines the programme and therefore the course set"],
              ["Password", "Password input with reveal toggle",
               "Required; 8 to 72 characters", "Hashed with bcrypt at cost 10; the plain "
               "value is never stored"],
          ],
          widths=[2.2, 3.0, 5.0, 4.2], font_size=9.5)
    para(doc,
         "On successful submission the account is created with the student role, the student "
         "is enrolled in every course of the chosen programme whose year of study is less "
         "than or equal to the year supplied, a session is issued, and the student is taken "
         "to the dashboard. The automatic enrolment is deliberate: it guarantees that a new "
         "student sees material immediately, including material from earlier years that "
         "remains relevant for revision.", align="justify")

    heading(doc, "5.1.3 Other Input Forms", 3)
    para(doc,
         "Three further forms carry most of the system's data entry, and each is designed on "
         "the same pattern: a modal dialog opened from the page on which its result will "
         "appear, a course selector that lists only the student's courses, inline validation, "
         "and a confirmation message. Figure 5.5 shows the upload dialog. It accepts a single "
         "file, a course, an optional title and an optional description, and it states the "
         "accepted formats (PDF, DOCX, PPTX, TXT, MD, PNG, JPG, JPEG and WEBP) and the maximum "
         "size of 15 MB before the file is chosen.", align="justify")
    figure(doc, "fig5-9-assistant.png", "5.3",
           "AI study assistant: empty conversation state", width_cm=15.0)
    figure(doc, "fig5-6-upload-dialog.png", "5.5", "Upload material dialog", width_cm=14.6)

    para(doc,
         "The quiz generation dialog (Figure A.6) collects the course, or a single document "
         "within it, the number of questions (three to ten) and the difficulty. The study plan "
         "dialog (Figure A.10) collects a title, a course, a goal, a start date, an end date, "
         "the number of sessions and the length of each session. The deadline dialog collects "
         "a title, a type (assignment, test, examination or other), a course, a due date and "
         "optional notes.", align="justify")

    heading(doc, "5.2 Output Design", 2)
    para(doc,
         "Output design is concerned with what the system shows, in what order, and with what "
         "typographic and layout cues. The interface uses a single accent colour for primary "
         "actions, a muted palette for supporting information, and a card layout in which each "
         "block of information is a separate bounded surface. Numbers that a student needs to "
         "act on, such as the count of courses, the average score and the topics to revisit, "
         "are presented as large figures in a summary row at the top of the dashboard, and "
         "lists that can be long, such as materials and conversations, are scrolled rather "
         "than allowed to push the page.", align="justify")

    heading(doc, "5.2.1 Homepage / Landing Page", 3)
    para(doc,
         "The landing page is the only page reachable without a session. Its purpose is to "
         "explain the system in one screen and to offer two actions, “Start studying” and "
         "“Sign in to your account”. The hero section names the School and shows a "
         "representative answer with its citation chip, which is the distinctive feature of "
         "the system. Below it, the page lists the system features in a grid, explains the "
         "three steps of use, and names the two supported programmes. The navigation bar "
         "carries the institutional lock-up, anchors to the feature and programme sections, "
         "and the sign-in action.", align="justify")
    figure(doc, "fig5-2-landing.png", "5.4", "Public landing page", width_cm=15.8)

    heading(doc, "5.2.2 Student Dashboard", 3)
    para(doc,
         "The dashboard is the landing screen after sign-in. It answers three questions in "
         "one view: what am I studying, what should I do next, and how am I doing. The "
         "summary row reports the number of enrolled courses, the number of study materials "
         "and how many of them have been summarised, the number of quizzes taken and the "
         "average score across all attempts. Below the summary the page is divided into a wide "
         "column and a narrow column. The wide column holds the list of material to continue "
         "studying and the courses of the programme, each with its code, year and semester. "
         "The narrow column holds the day's scheduled study tasks, a shortcut to plan the "
         "week, and the list of upcoming and overdue assessment deadlines with their status.",
         align="justify")
    figure(doc, "fig5-4-student-dashboard.png", "5.6", "Student dashboard", width_cm=15.8)
    para(doc,
         "The left-hand navigation is split into two groups. “Learning hub” holds the "
         "dashboard, the materials library, the AI coach and the profile; “Revision and "
         "practice” holds quizzes, the study planner and progress. The order is deliberate: "
         "the student moves down the list in the same order in which revision proceeds, from "
         "material to explanation to practice to planning to measurement. The header carries "
         "the AI status indicator, the primary “Ask the coach” action and the account menu.",
         align="justify")

    heading(doc, "5.2.3 Administrator Dashboard", 3)
    para(doc,
         "The administrator overview is the equivalent screen for the administrative role. It "
         "presents four counters (accounts, students, courses and materials), a system usage "
         "panel that reports the totals of every principal entity, an AI service panel that "
         "names the active provider, its connection state, the chat model, the embedding model "
         "and the vector size, a reverse-chronological activity feed drawn from the audit "
         "trail, and a list of the current errors and warnings.", align="justify")
    figure(doc, "fig5-8-admin-dashboard.png", "5.7",
           "Administrator system overview dashboard", width_cm=15.8)
    para(doc,
         "The administrative navigation is shorter and flatter than the student navigation: "
         "overview, student accounts, programmes and courses, and profile. The overview is "
         "designed to be read in ten seconds, which is why the counters are large, the usage "
         "figures are arranged in a three-column grid, and the warning list is placed "
         "immediately below the AI panel, where an administrator would look after a report "
         "that the assistant had stopped answering.", align="justify")

    heading(doc, "5.2.4 Materials, Assistant, Quizzes, Planner and Progress Screens", 3)
    for text in [
        "Materials. The material library (Figure A.15) lists the documents the student has "
        "uploaded, with a course filter row, a search box and, for each item, its title, "
        "course code, description, page count, size, processing status and age. The status "
        "chip distinguishes material that is indexed and ready, material that has been "
        "summarised, and material whose extraction failed.",
        "Assistant. The AI coach (Figure 5.9 in this chapter and Figure A.15 in the appendix) is a three-column layout: the conversation "
        "history on the left of the card, the conversation itself in the centre with the "
        "course scope selector at its head, and a help panel on the right that explains how "
        "answers are produced. An empty conversation offers four suggested questions drawn "
        "from the student's courses.",
        "Quiz library. The quiz page lists the quizzes available to the student with the "
        "course, the number of questions, the difficulty and the best previous score, and "
        "carries the action that opens the generation dialog.",
        "Study planner. The planner (Figure A.9) groups sessions by plan, shows the "
        "completion bar for each plan, the number of sessions completed this week, and the "
        "topics recommended for revision, so that a plan can be created around them.",
        "Progress. The progress page (Figure A.11) presents a score history chart, a "
        "per-course performance breakdown, a topic mastery list and the open recommendations, "
        "each with the action that marks it as revised once the student has re-studied the "
        "topic.",
        "Deadlines. Deadlines appear on the dashboard and are managed through a dialog. Overdue "
        "items are marked in red, items due today in amber, and each item carries its course "
        "code and due date.",
    ]:
        bullet(doc, text)

    figure(doc, "fig5-7-material-summary.png", "5.8",
           "Material detail with an AI-generated summary", width_cm=11.6,
           max_height_cm=20.5)

    heading(doc, "5.3 Database Design", 2)
    para(doc,
         "The database is a PostgreSQL 17 database named “Study-coach”, defined by a single "
         "Prisma schema and accessed through the generated client. It contains sixteen "
         "relations. The design followed the entity relationship model in Figure 4.6 and the "
         "normalisation rules in Elmasri and Navathe (2016): each fact is stored once, "
         "partial and transitive dependencies were removed, and referential integrity is "
         "enforced by the database itself rather than by the application.", align="justify")

    heading(doc, "5.3.1 Database Structure", 3)
    para(doc,
         "Table 5.4 lists each table with its purpose and its principal columns. The primary "
         "key of every table is a text column holding a cuid, a collision-resistant identifier "
         "generated by the application, rather than an auto-incrementing integer. This choice "
         "means that identifiers can be generated before a record is inserted, that "
         "identifiers do not reveal how many records exist, and that records can be merged "
         "between environments without renumbering.", align="justify")
    table(doc, "5.4", "Database tables, purpose and principal columns",
          ["Table", "Purpose", "Principal columns"],
          [
              ["User", "One account for a student or an administrator",
               "id, fullName, email (unique), passwordHash, role, regNumber (unique, "
               "nullable), yearOfStudy, programmeId, lecturerId, isActive, lastLoginAt, "
               "createdAt, updatedAt"],
              ["Programme", "An academic programme of the School",
               "id, code (unique), name, description, durationYears"],
              ["Course", "A taught course belonging to a programme",
               "id, code (unique), title, description, credits, yearOfStudy, semester, "
               "programmeId, lecturerId, createdAt"],
              ["Enrollment", "The association of a student with a course",
               "id, studentId, courseId, createdAt; unique on (studentId, courseId)"],
              ["Document", "An uploaded set of study material and its extracted text",
               "id, title, description, courseId, uploadedById, fileName, fileType, fileSize, "
               "pageCount, charCount, status, errorMessage, summary, improvedNotes, "
               "embeddingStatus, createdAt, updatedAt"],
              ["DocumentChunk", "A retrievable passage of a document",
               "id, documentId, chunkIndex, content, pageNumber, embedding"],
              ["ChatSession", "One conversation with the AI coach",
               "id, studentId, courseId, title, createdAt, updatedAt"],
              ["ChatMessage", "One message in a conversation",
               "id, sessionId, role, content, sources, createdAt"],
              ["Quiz", "A generated practice quiz",
               "id, courseId, documentId, createdById, title, description, difficulty, "
               "status, createdAt"],
              ["Question", "One multiple-choice question",
               "id, quizId, prompt, options, correctIndex, explanation, topic, order"],
              ["QuizAttempt", "One submission of a quiz by a student",
               "id, quizId, studentId, score, total, answers, startedAt, completedAt"],
              ["StudyPlan", "A named revision plan over a date range",
               "id, studentId, courseId, title, goal, startDate, endDate, createdAt"],
              ["StudyActivity", "One scheduled study session",
               "id, planId, courseId, title, scheduledFor, durationMinutes, status, "
               "completedAt"],
              ["Recommendation", "A topic the student should revise", "id, studentId, "
               "courseId, topic, reason, priority, status, createdAt"],
              ["Deadline", "An assessment date the student is working towards",
               "id, studentId, courseId, title, type, dueDate, notes, status, createdAt"],
              ["SystemEvent", "An audit or diagnostic entry",
               "id, level, category, message, detail, userId, createdAt"],
          ],
          widths=[2.2, 4.0, 8.2], font_size=9.5)

    para(doc,
         "Table 5.5 records the conventions applied to columns throughout the schema, so that "
         "the same design decision is not made differently in different tables.", align="justify")
    table(doc, "5.5", "Conventions applied in the schema",
          ["Convention", "Application in the database", "Reason"],
          [
              ["Identifiers", "Text cuid primary key on every table",
               "Generated in the application before insertion; does not disclose record counts"],
              ["Capitalised enumerations", "role: STUDENT or ADMIN; status values in capitals "
               "such as PENDING, DONE, OPEN, NEW, REVISED, PROCESSING, READY, FAILED",
               "A stored string is readable in the database, and the set of permitted values "
               "is enforced by the validation layer and the administrative interface"],
              ["Timestamps", "createdAt with a default of now(); updatedAt maintained "
               "automatically where records change", "Every record can be placed in time "
               "for audit and for the activity feeds"],
              ["Nullability", "Optional relationships are nullable; for example courseId on "
               "ChatSession and Deadline, and userId on SystemEvent",
               "A conversation, a deadline or an audit entry can legitimately exist without "
               "a course or a user attached"],
              ["Personal data", "Password hashes only, produced by bcrypt at cost 10",
               "The plain password is never stored, logged or transmitted back to the browser"],
              ["Indexes", "On every foreign key and on the columns used for filtering, namely "
               "role, courseId, documentId, studentId, quizId and (level, createdAt)",
               "The dashboard, the material list and the audit feed remain fast as data grows"],
              ["Deletion", "Cascading deletion from parent to dependent child; SystemEvent.userId "
               "is set to null when a user is removed",
               "Prevents orphaned records while preserving the audit trail after an account "
               "is deleted"],
          ],
          widths=[2.6, 6.6, 5.2], font_size=9.5)

    heading(doc, "5.4 Application and AI Design", 2)
    para(doc,
         "The technical heart of the system is the retrieval pipeline introduced in Figure 2.1. "
         "Its design is recorded here because it determines the structure of two tables, the "
         "behaviour of the assistant and the quality of every AI output in the system.",
         align="justify")
    for text in [
        "Extraction. The file type is detected from the MIME type with the file extension as a "
        "fallback, because browsers occasionally report Office files generically. PDF files are "
        "read with unpdf, DOCX and PPTX packages are unzipped with JSZip and their text "
        "extracted from the document parts, plain text and Markdown are read directly, and "
        "images are passed through Tesseract optical character recognition. Extracted text is "
        "normalised: control characters removed, line endings unified, runs of spaces and "
        "blank lines collapsed. A file that yields fewer than eighty characters is rejected "
        "with an explanation and an error event is logged, which is how a scanned handout "
        "without a text layer is handled.",
        "Chunking. Normalised text is split into chunks of approximately nine hundred "
        "characters with an overlap of one hundred and sixty. The split point is moved "
        "backwards to the nearest paragraph break or sentence end when one occurs past "
        "forty-five per cent of the window, so that a chunk rarely begins or ends in the "
        "middle of a sentence. Overlap ensures that a definition that straddles a boundary "
        "appears whole in at least one chunk. A single document is limited to two hundred and "
        "fifty chunks.",
        "Indexing. Each chunk is stored with its index, its text and, where an embedding model "
        "is available, a vector. The vector is stored as a JSON array of floats in a text "
        "column; similarity is computed in the application layer by cosine distance. Moving "
        "the column to the pgvector extension is the documented path to scaling, and it is "
        "listed as a recommendation in Chapter Seven.",
        "Retrieval. At query time the scope of the search is first restricted to the courses "
        "in which the student is enrolled, and further restricted to one course if the "
        "student selected one. Within that scope, the query is compared against each chunk by "
        "cosine similarity when vectors exist, and otherwise by a lexical score based on the "
        "overlap of significant terms, with a standard stop-word list and a compensation for "
        "chunk length. The highest-scoring chunks are selected.",
        "Augmentation and generation. The selected chunks are numbered and inserted into a "
        "prompt that instructs the model to answer only from the numbered passages, to cite "
        "them as [1] and [2], to explain rather than to write submittable work, and to say "
        "plainly when the passages do not contain the answer. The model is called with a "
        "bounded temperature, retried on transient failure and, if it still fails, the offline "
        "fallback produces an extractive answer from the same passages.",
    ]:
        bullet(doc, text)
    para(doc,
         "The result of this design is that the answer a student receives is traceable. The "
         "source list returned beside the answer names the document from which each citation "
         "was taken, and Figure 5.9 shows a real answer with its cited material in the "
         "running system.", align="justify")
    figure(doc, "fig5-9-assistant.png", "5.9",
           "AI study assistant with a cited answer", width_cm=15.0)
