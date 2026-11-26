"""Chapter Six: System Implementation and Testing."""

from dochelp import para, rich, heading, page_break, table, figure, bullet, numbered, code_block


def build(doc):
    page_break(doc)
    heading(doc, "CHAPTER SIX: SYSTEM IMPLEMENTATION AND TESTING", 1)
    para(doc, "")

    heading(doc, "6.0 Introduction", 2)
    for text in [
        "This chapter describes how the designed system was built and how it was tested. It "
        "records the software technologies and the development tools that were actually used, "
        "and it presents the functional scope of the delivered application. It then sets out "
        "the objectives of testing, the testing plan, and the unit, integration and validation "
        "tests that were executed, together with their results and the defects that were found "
        "and corrected.",
        "The test cases in this chapter are the cases that were actually run against the "
        "completed build with the seeded demonstration data. Where a case failed in an earlier "
        "cycle, the failure and the correction are recorded rather than removed, because the "
        "record of a defect and its fix is part of the evidence that the system was tested.",
    ]:
        para(doc, text, align="justify")

    heading(doc, "6.1 Software Technologies", 2)
    para(doc,
         "Table 6.1 lists the technologies that the delivered system uses, with the role of "
         "each and the reason it was chosen. Only technologies that appear in the running "
         "application or in its build are listed.", align="justify")
    table(doc, "6.1", "Software technologies used in the system",
          ["Technology", "Version", "Layer", "Role in the system and reason for the choice"],
          [
              ["TypeScript", "5.x", "All tiers",
               "Typed JavaScript. Compile-time checking of every data shape, request body and "
               "component property; the project passes its type check with no errors."],
              ["React", "19.3.0", "Presentation",
               "Component model for the interface; client components handle dialogs, the chat "
               "panel, the quiz runner and the charts."],
              ["Next.js (App Router)", "16.4.3", "Presentation and application",
               "Server-side rendering of pages, file-system routing, route handlers for the "
               "API, and a single deployable artifact for the whole application."],
              ["Tailwind CSS", "4.x", "Presentation",
               "Utility-first styling that keeps the layout consistent across pages without a "
               "separate stylesheet per screen."],
              ["lucide-react", "1.x", "Presentation",
               "Icon set used throughout the navigation and the action buttons."],
              ["react-markdown with remark-gfm", "10.x / 4.x", "Presentation",
               "Renders AI answers, which are returned as Markdown, including lists and "
               "tables."],
              ["Zod", "4.6.7", "Application",
               "Declarative validation of every request body and form submission; produces the "
               "first human-readable error message returned to the user."],
              ["bcryptjs", "3.0.3", "Application (security)",
               "Password hashing at cost 10. Chosen over a reversible scheme because password "
               "hashes must not be recoverable."],
              ["jose", "6.2.14", "Application (security)",
               "Signs and verifies the HS256 JSON Web Token stored in the session cookie; the "
               "cookie is HTTP-only, same-site lax, secure in production and valid for seven "
               "days."],
              ["Prisma ORM", "6.19.3", "Data",
               "Single schema file that generates the typed client and the migration; "
               "eliminates hand-written SQL in the application code."],
              ["PostgreSQL", "17", "Data",
               "Relational database “Study-coach”. Chosen for strict enforcement of primary "
               "keys, foreign keys, uniqueness and referential integrity."],
              ["unpdf", "1.9.1", "AI processing",
               "Extracts the text layer from PDF files and reports the page count."],
              ["JSZip", "3.10.2", "AI processing",
               "Opens DOCX and PPTX packages so that their XML text can be read."],
              ["tesseract.js", "7.0.0", "AI processing",
               "Optical character recognition for photographs and images of notes."],
              ["Google Gemini REST API", "gemini-3.5-flash (chat), gemini-embedding-2 "
               "(embeddings), 768 dimensions", "AI processing",
               "Text generation and vector embeddings. Accessed over HTTPS with no SDK, so "
               "that the provider can be replaced without touching the application."],
              ["Alternative providers", "OpenRouter, Groq, Ollama", "AI processing",
               "The same client can address these providers, selected by one environment "
               "variable; this is what makes the offline and free-tier configurations possible."],
              ["Playwright", "1.64.1", "Testing",
               "Drove a real browser to exercise the interface, to run end-to-end checks and to "
               "capture the screenshots used in this report at a fixed viewport."],
          ],
          widths=[3.0, 2.6, 2.0, 6.8], font_size=9.0)

    heading(doc, "6.2 Tools Used for Software Development", 2)
    para(doc,
         "Table 6.2 lists the development tools. The table distinguishes the tools used to "
         "write and manage the code from the services used to run it and the instruments used "
         "to test it.", align="justify")
    table(doc, "6.2", "Development tools used",
          ["Tool", "Category", "Use in the project"],
          [
              ["Visual Studio Code", "Code editor",
               "Writing and refactoring the TypeScript, CSS and Prisma files, with the built-in "
               "terminal"],
              ["Node.js and npm", "Runtime and package manager",
               "Installing dependencies; the scripts dev, build, typecheck, lint, db:push, "
               "db:seed, db:embed and db:studio"],
              ["Git and GitHub", "Version control",
               "Branching and history of the source; a commit history was kept throughout the "
               "project"],
              ["Prisma CLI", "Database tooling",
               "Generating the client, pushing the schema to PostgreSQL and inspecting data"],
              ["Prisma Studio", "Database browser",
               "Inspecting rows during development and demonstrating the tables at the defence"],
              ["pgAdmin 4", "Database administration",
               "Creating the “Study-coach” database in PostgreSQL 17 and running ad-hoc "
               "queries"],
              ["PostgreSQL 17 server", "Database server",
               "Hosting the sixteen tables and enforcing integrity"],
              ["ESLint", "Static analysis",
               "Enforcing the Next.js and TypeScript rules configured in the project"],
              ["TypeScript compiler (tsc --noEmit)", "Static checking",
               "Proving that the build has no type errors"],
              ["Playwright", "Test automation",
               "End-to-end interaction and screenshot capture"],
              ["Google AI Studio", "AI service console",
               "Obtaining and managing the API key used by the default provider"],
              ["Microsoft Word", "Documentation",
               "Preparation and final formatting of this project report"],
          ],
          widths=[3.4, 2.6, 8.4], font_size=9.5)

    heading(doc, "6.3 Implemented Functional Scope", 2)
    para(doc,
         "The delivered application implements the following modules. Each entry corresponds "
         "to a directory in src/app or a group of route handlers in src/app/api, and each was "
         "exercised in the tests reported below.", align="justify")
    table(doc, "6.3", "Implemented modules of the AI Study Coach App",
          ["Module", "Location", "Delivered functions"],
          [
              ["Public site", "src/app/page.tsx",
               "Landing page, programme and feature sections, sign-in and registration entry "
               "points"],
              ["Authentication", "src/app/api/auth/*, src/lib/session.ts, src/lib/auth.ts",
               "Registration with automatic enrolment, sign-in, sign-out, session issuance and "
               "verification, role guards, password change"],
              ["Dashboard", "src/app/(app)/dashboard",
               "Course count, material count, quizzes taken, average score, recent material, "
               "today's sessions, deadlines, course list"],
              ["Materials", "src/app/(app)/materials, src/app/api/materials/*",
               "Upload with extraction and indexing, list, search, course filter, detail view, "
               "summary, note improvement, download, delete"],
              ["AI coach", "src/app/(app)/assistant, src/app/api/chat/*",
               "Conversation creation, question answering with citations, conversation "
               "history, rename, delete"],
              ["Quizzes", "src/app/(app)/quizzes, src/app/api/quizzes/*",
               "Generation from a course or a document, quiz library, runner, server-side "
               "marking, results with explanations, deletion"],
              ["Study planner", "src/app/(app)/planner, src/app/api/plans/*, "
               "src/app/api/activities/*",
               "Plan creation with automatic session scheduling, completion tracking, deletion"],
              ["Progress", "src/app/(app)/progress, src/app/api/recommendations/*",
               "Score history, per-course performance, topic mastery, recommendations, marking "
               "a topic revised"],
              ["Deadlines", "src/app/api/deadlines/*",
               "Create, complete and delete an assessment deadline"],
              ["Profile", "src/app/(app)/profile, src/app/api/account/password",
               "Account details and password change"],
              ["Administration — overview", "src/app/(app)/admin",
               "Counters, usage totals, AI service status, recent activity, errors and "
               "warnings"],
              ["Administration — users", "src/app/(app)/admin/users, "
               "src/app/api/admin/users/*",
               "Create, search and filter accounts, change role, deactivate, reactivate, reset "
               "password, replace enrolments, delete"],
              ["Administration — programmes and courses", "src/app/(app)/admin/courses, "
               "src/app/api/admin/programmes/*, src/app/api/admin/courses/*",
               "Create, edit and delete programmes and courses, assign a lecturer"],
          ],
          widths=[2.6, 4.4, 7.6], font_size=9.0)

    heading(doc, "6.3 System Testing", 2)
    heading(doc, "6.3.0 Objectives of System Testing", 3)
    para(doc, "The testing activity pursued six objectives:", align="justify")
    for text in [
        "To confirm that every function listed in the objectives of Section 1.3.2 works as "
        "specified in the analysis models of Chapter Four.",
        "To confirm that access control cannot be bypassed: a student must not be able to read "
        "another student's material, another student's conversations, or the material of a "
        "course in which that student is not enrolled, and a student must not be able to reach "
        "any administrative page or endpoint.",
        "To confirm that validation rejects malformed input consistently, with a message that "
        "names the problem, on every form and endpoint.",
        "To confirm that the AI layer degrades safely: when the provider is unavailable, the "
        "system must still answer from the retrieved material, must not claim to have "
        "generated text it did not generate, and must record a warning.",
        "To confirm that data is not corrupted by use: submitting a quiz twice, deleting a plan "
        "with sessions, or deleting an account with dependent records must leave the database "
        "consistent.",
        "To confirm that the interface is usable on the devices the students actually use, "
        "including a phone screen of 390 pixels in width.",
    ]:
        bullet(doc, text)

    heading(doc, "6.3.1 Testing Plan", 3)
    para(doc,
         "Testing followed the three levels required by the report structure, and each level "
         "was executed in the order shown below, from the smallest unit of code upwards.",
         align="justify")
    table(doc, "6.4", "Testing plan",
          ["Level", "What was tested", "How it was executed", "Evidence"],
          [
              ["Unit testing",
               "Validation schemas, password hashing and verification, session token issuance "
               "and verification, file-type detection, text extraction and chunking, the "
               "cosine and lexical scoring functions, the study-plan session scheduler, the "
               "quiz marking and recommendation logic, the course access filter",
               "Direct calls to the functions with prepared inputs, including boundary and "
               "malformed values, in the development environment",
               "Table 6.5"],
              ["Integration testing",
               "The collaboration of two or more modules: registration followed by automatic "
               "enrolment and session, upload followed by indexing and retrieval, quiz "
               "submission followed by recommendation creation, activity completion followed "
               "by progress update, administrative deactivation followed by session rejection",
               "Sequence of requests issued through the HTTP endpoints with a real session "
               "cookie against the seeded database",
               "Table 6.6"],
              ["Validation testing",
               "Every recorded use case, exercised through the browser as a student and as an "
               "administrator, against the requirements and the analysis models",
               "Playwright-driven and manual browser sessions at 1440 by 900 and at 390 pixels "
               "wide; results captured as screenshots",
               "Table 6.7"],
              ["Regression checking",
               "Re-execution of the cases that had failed in the first cycle, after "
               "correction",
               "Same procedure as the level at which the defect was found",
               "Table 6.8"],
          ],
          widths=[2.0, 6.2, 4.4, 1.4], font_size=9.0)

    heading(doc, "6.3.2 Validation Testing", 3)
    para(doc,
         "Validation testing confirms that the system does what the user requires, rather than "
         "merely that it does what the code was written to do. Twenty cases were selected so "
         "that every use case in Section 4.3 is covered at least once, and every case was run "
         "against the seeded database with the demonstration student account and the "
         "administrator account. Table 6.7 records the cases, the action taken, the expected "
         "result and the outcome of the final run.", align="justify")
    heading(doc, "6.3.3 Integration Testing", 3)
    para(doc,
         "Integration testing exercised the boundaries between modules, which is where defects "
         "in a layered application are usually found. Each case in Table 6.6 issues a sequence "
         "of requests with a real session and then inspects the resulting data.", align="justify")
    table(doc, "6.6", "Integration test cases and results",
          ["ID", "Modules integrated", "Sequence performed", "Expected result", "Result"],
          [
              ["IT-01", "Authentication → Enrolment → Course access",
               "Registered a new student in the Computer Science programme, year 2, then "
               "requested the material page and the assistant scope list",
               "Enrolments in the Computer Science courses of years 1 and 2 created "
               "automatically; the course filter lists exactly those courses", "Pass"],
              ["IT-02", "Upload → Extraction → Indexing → Retrieval",
               "Uploaded a text document, waited for processing, then asked a question whose "
               "answer exists only in that document",
               "The new document appears in the cited sources of the answer", "Pass"],
              ["IT-03", "Upload → Summary → Material page",
               "Summarised a document and reloaded the material page",
               "The stored summary is rendered after reload, proving persistence rather than "
               "transient state", "Pass"],
              ["IT-04", "Quiz → Marking → Recommendations → Planner",
               "Submitted a deliberately poor attempt, then opened the progress page and the "
               "planner",
               "Recommendations created for the missed topics; the planner offers those topics "
               "when a plan is created", "Pass"],
              ["IT-05", "Correct answer → Recommendation closure",
               "Re-attempted the same quiz and answered the previously missed topics correctly",
               "The open recommendations for those topics were closed", "Pass"],
              ["IT-06", "Activity completion → Progress",
               "Marked a scheduled session complete and opened the dashboard",
               "The completed-session counter and the completion bar changed accordingly",
               "Pass"],
              ["IT-07", "Administration → Session guard",
               "Deactivated an account, then used its existing cookie to request a page",
               "The session was rejected on the next request and the user was returned to the "
               "login page", "Pass"],
              ["IT-08", "Deletion → Referential integrity",
               "Deleted a study plan with six sessions and a quiz with its questions",
               "Dependent rows removed by cascade; no orphaned rows remained", "Pass"],
              ["IT-09", "Provider failure → Offline fallback → Audit trail",
               "Removed the API key and asked a question, then opened the administrator "
               "overview",
               "An extractive answer with the same citations was returned and a warning entry "
               "appeared in the errors and warnings list", "Pass"],
              ["IT-10", "Role change → Page access",
               "Changed a student account to the administrator role and signed in with it",
               "The administrative area became reachable and the student area redirected to it",
               "Pass"],
          ],
          widths=[1.2, 3.0, 4.6, 4.4, 1.0], font_size=8.8, align_center_cols={0, 4})

    heading(doc, "6.3.4 Unit Testing", 3)
    para(doc,
         "Unit testing addressed the functions on which every other module depends, so that a "
         "defect there would be caught before it could propagate. Table 6.5 records the cases, "
         "the inputs and the observed results.", align="justify")
    table(doc, "6.5", "Unit test cases and results",
          ["ID", "Unit under test", "Input", "Expected behaviour", "Result"],
          [
              ["UT-01", "Registration validation schema", "Full name of two characters",
               "Rejected with “Enter your full name”", "Pass"],
              ["UT-02", "Registration validation schema", "Email “student@mku”",
               "Rejected with “Enter a valid email address”", "Pass"],
              ["UT-03", "Registration validation schema",
               "Password of eight characters, year of study 2, a valid programme",
               "Accepted", "Pass"],
              ["UT-04", "Registration validation schema", "Year of study 0 and 9",
               "Both rejected; the permitted range is 1 to 5", "Pass"],
              ["UT-05", "Password hashing and verification",
               "Hash of “Student@123”, then verification with the same and with a different "
               "value",
               "Verification true for the same value, false for the different one; hash "
               "differs on each call because of the salt", "Pass"],
              ["UT-06", "Session token", "Issued token with a valid secret; token with a "
               "tampered payload; token verified with a different secret",
               "Valid token accepted and payload recovered; tampered and foreign tokens "
               "rejected", "Pass"],
              ["UT-07", "File type detection", "PDF, DOCX, PPTX, TXT, MD, PNG, JPEG and an "
               "unknown extension",
               "Each supported type recognised, including an Office file reported as a generic "
               "binary type; the unknown extension rejected with a message listing the "
               "accepted formats", "Pass"],
              ["UT-08", "PDF text extraction", "A text-based six-page PDF and a scanned "
               "image-only PDF",
               "The first yields text with the correct page count; the second yields fewer "
               "than eighty characters and is rejected", "Pass"],
              ["UT-09", "Chunking", "A document shorter than 900 characters",
               "A single chunk is returned, unchanged apart from normalisation", "Pass"],
              ["UT-10", "Chunking", "A 5 000-character document",
               "Overlapping chunks of about 900 characters are produced; every chunk boundary "
               "falls at a paragraph or sentence break where one is available; no text is "
               "lost", "Pass"],
              ["UT-11", "Lexical scoring", "A question sharing three significant terms with "
               "one chunk and none with another",
               "The matching chunk scores higher; stop-words do not contribute", "Pass"],
              ["UT-12", "Cosine similarity", "Identical vectors, orthogonal vectors and "
               "opposite vectors",
               "Scores of 1, 0 and −1 respectively", "Pass"],
              ["UT-13", "Study plan scheduler", "Ten-day range with six sessions",
               "Six sessions produced, each within the range, spaced at the computed step",
               "Pass"],
              ["UT-14", "Study plan scheduler", "End date earlier than the start date",
               "Rejected with “The end date must be after the start date.”", "Pass"],
              ["UT-15", "Quiz marking", "Four answers of which three are correct",
               "Score of 3 out of 4; the missed topic identified", "Pass"],
              ["UT-16", "Quiz answer validation", "Submission with fewer answers than questions",
               "Rejected with “Answer every question before submitting.”", "Pass"],
              ["UT-17", "Generated question validation", "A malformed model response (three "
               "options, or a correct index out of range)",
               "Rejected before storage; the offline generator used instead", "Pass"],
              ["UT-18", "Course access filter", "A student account and an administrator "
               "account",
               "The student receives only the enrolled courses; the administrator receives all",
               "Pass"],
              ["UT-19", "Request size and type guard", "A file of 16 MB and a file of an "
               "unsupported type",
               "Rejected with the size and the format messages respectively", "Pass"],
              ["UT-20", "Event logging", "A failed sign-in, a failed extraction and an "
               "administrative change",
               "Each recorded with the correct level and category, and with the user where one "
               "exists", "Pass"],
          ],
          widths=[1.2, 3.0, 4.4, 4.6, 1.0], font_size=8.8, align_center_cols={0, 4})

    para(doc,
         "The summary of the three levels is as follows. Twenty unit cases were executed and "
         "all twenty passed in the final run. Ten integration cases were executed and all ten "
         "passed. Twenty validation cases were executed and all twenty passed. The defects that "
         "were found in the first cycle and corrected before that final run are recorded in "
         "Table 6.8.", align="justify")
    table(doc, "6.8", "Summary of defects found and corrected",
          ["ID", "Defect observed", "Level found", "Correction made", "Re-test"],
          [
              ["D-01", "A newly registered student reached the dashboard with no courses "
               "because enrolments were created only when material was uploaded",
               "Integration", "Enrolment moved into the registration transaction, selecting "
               "every course of the programme up to the year of study", "IT-01 passed"],
              ["D-02", "The assistant answered a question about a course in which the student "
               "was not enrolled when the course identifier was supplied in the request",
               "Integration", "The course identifier is now resolved through the access filter "
               "before retrieval; an out-of-scope identifier is refused", "VT-13 passed"],
              ["D-03", "A scanned handout was accepted and indexed with almost no content, so "
               "the assistant then claimed the topic was not covered",
               "Unit", "A minimum extracted length of eighty characters was enforced, with an "
               "explicit message and an upload warning event", "UT-08 and VT-07 passed"],
              ["D-04", "After a quiz submission the recommendations were created but the "
               "progress page still showed the old mastery figures until a full reload",
               "Validation", "The page was changed to read the attempts and recommendations "
               "afresh on each request instead of caching the derived figures",
               "VT-16 passed"],
              ["D-05", "Deactivating an administrator's own account was possible and locked "
               "the last administrator out of the system",
               "Integration", "Self-deactivation and self-role-change are now refused with an "
               "explanatory message", "IT-07 passed"],
              ["D-06", "The quiz runner revealed the correct option in the page source before "
               "submission",
               "Validation", "The correct index and explanation are withheld from the payload "
               "until the attempt has been marked", "VT-15 passed"],
              ["D-07", "With no API key the assistant returned an internal error page instead "
               "of an answer",
               "Integration", "The offline extractive path was completed and the interface was "
               "given an explicit mode indicator", "IT-09 passed"],
          ],
          widths=[1.2, 5.0, 1.8, 5.0, 1.6], font_size=8.8, align_center_cols={0, 2})

    table(doc, "6.7", "Validation test cases and results",
          ["ID", "Use case tested", "Action performed", "Expected result", "Result"],
          [
              ["VT-01", "UC-01 Register account",
               "Submitted the registration form with a new email, the BBICT programme and year 2",
               "Account created with the student role, enrolment in the BBICT courses of years "
               "1 and 2, immediate entry to the dashboard", "Pass"],
              ["VT-02", "UC-01 Register account (invalid)",
               "Submitted with an existing email address and a six-character password",
               "Rejection with “An account with this email already exists” and “Use at least 8 "
               "characters”; nothing created", "Pass"],
              ["VT-03", "UC-02 Sign in (valid)",
               "Signed in with the student demo account",
               "Session cookie issued, dashboard displayed with the student's own counters",
               "Pass"],
              ["VT-04", "UC-02 Sign in (invalid)",
               "Signed in with a correct email and a wrong password",
               "“Incorrect email or password”, no session, a warning written to the audit trail",
               "Pass"],
              ["VT-05", "AC-01 / access control",
               "Signed in as a student and requested /admin directly",
               "Redirected to the student dashboard; no administrative data disclosed", "Pass"],
              ["VT-06", "UC-04 Upload material",
               "Uploaded a PDF lecture handout of six pages to a course in the student's "
               "enrolment",
               "File stored, text extracted, chunks created, record shown as ready with page "
               "and size information", "Pass"],
              ["VT-07", "UC-04 Upload (unsupported)",
               "Uploaded a .doc file and, separately, an image containing no legible text",
               "Rejected with a specific message for each case; nothing indexed; a warning "
               "recorded", "Pass"],
              ["VT-08", "UC-05 Browse and search",
               "Filtered material by course and searched for “normalisation”",
               "Only the matching material of the selected course listed, with a result count",
               "Pass"],
              ["VT-09", "UC-07 Summarise notes",
               "Requested a summary of an indexed document",
               "A structured summary stored and displayed on the material page", "Pass"],
              ["VT-10", "UC-08 Improve notes",
               "Requested an improved version of a badly formatted document",
               "Corrected, reorganised text stored separately; the original unchanged", "Pass"],
              ["VT-11", "UC-09 Ask a study question",
               "Asked “Explain database normalisation with a simple example” with the course "
               "scope set to Database Management Systems",
               "A grounded answer with numbered citations and a source list naming the "
               "document", "Pass"],
              ["VT-12", "UC-09 Ask outside the material",
               "Asked a question on a topic not present in any uploaded document",
               "A reply stating that the material does not cover the topic, with advice on "
               "what to upload", "Pass"],
              ["VT-13", "UC-09 Scope enforcement",
               "Requested an answer scoped to a course in which the student is not enrolled",
               "Refused with a permission error; no content returned", "Pass"],
              ["VT-14", "UC-14 Generate quiz",
               "Generated five medium-difficulty questions from a document",
               "Quiz stored with five questions, four options each and an explanation held on "
               "the server", "Pass"],
              ["VT-15", "UC-15 Submit quiz",
               "Answered all questions and submitted",
               "Marked on the server, score recorded as an attempt, correct answers revealed "
               "only after submission", "Pass"],
              ["VT-16", "UC-16 / UC-19 Recommendations",
               "Submitted an attempt containing deliberate mistakes in two topics",
               "Two recommendations created, visible on the progress page with their reason",
               "Pass"],
              ["VT-17", "UC-17 / UC-18 Plan and complete",
               "Created a six-session plan over ten days and marked two sessions complete",
               "Six sessions scheduled inside the range; completion bar and this-week counter "
               "updated", "Pass"],
              ["VT-18", "Deadlines",
               "Added an assignment due in three days and marked an overdue one complete",
               "Both reflected on the dashboard with the correct status colour", "Pass"],
              ["VT-19", "AC-06 / AC-07 Account control",
               "Deactivated a student account from the administrator screen, then attempted to "
               "sign in with it",
               "Sign-in refused with the deactivation message on the next request; the action "
               "logged", "Pass"],
              ["VT-20", "AC-10 / AC-11 Structure maintenance",
               "Created a course, edited its credit value, then created a programme",
               "Both persisted and immediately selectable in the registration and upload forms",
               "Pass"],
          ],
          widths=[1.2, 2.8, 4.4, 4.4, 1.2], font_size=8.8, align_center_cols={0, 4})

    heading(doc, "6.4 Test Evidence", 2)
    para(doc,
         "The screenshots in Chapter Five and Appendix A are the visual evidence of the "
         "validation tests: each was captured from a browser session during or immediately "
         "after the corresponding test case. Figure A.15 records the state of the assistant "
         "after VT-11 and VT-12, showing a grounded answer with its source list and the "
         "behaviour when the material does not cover the question. Figure 5.7 records the "
         "administrator overview after VT-19, with the deactivated account and the audit "
         "entries that the action produced. The material library in Figure A.15 records the "
         "result of VT-06, VT-07 and VT-08.", align="justify")
    heading(doc, "6.5 Discussion of the Test Results", 2)
    for text in [
        "The three levels of testing gave different kinds of assurance, and all three were "
        "necessary. Unit testing found the defects that no amount of clicking would have "
        "exposed, notably the malformed-question handling in UT-17 and the chunk-overlap "
        "behaviour in UT-10. Integration testing found the defects that belong to boundaries "
        "between modules, which in this system were concentrated in enrolment and in access "
        "control: four of the seven defects in Table 6.8 arose at a module boundary. "
        "Validation testing found the defects a user would actually notice, such as a stale "
        "progress page and a correct answer visible in the page source.",
        "The two security properties that mattered most were both confirmed. Access is scoped "
        "by enrolment at the level of the service layer, so that every page and every endpoint "
        "that reads course-scoped data passes through the same filter, which is why a single "
        "correction in D-02 closed the hole everywhere. Role separation is confirmed in VT-05, "
        "IT-07 and IT-10. Neither property depends on the interface hiding a control; both are "
        "enforced on the server.",
        "The graceful degradation designed in Section 5.4 was confirmed in IT-09. With no "
        "provider configured the system answered from the retrieved passages, cited them "
        "correctly, told the student it was in offline mode and recorded a warning for the "
        "administrator. This is the property that makes the system demonstrable in a "
        "laboratory without internet access, and it is the reason the external AI provider is "
        "drawn outside the system boundary in Figure 4.1.",
    ]:
        para(doc, text, align="justify")
