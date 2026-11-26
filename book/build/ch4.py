"""Chapter Four: System Analysis and Requirement Modelling."""

from dochelp import para, rich, heading, page_break, table, figure, bullet


def build(doc):
    page_break(doc)
    heading(doc, "CHAPTER FOUR: SYSTEM ANALYSIS AND REQUIREMENT MODELLING", 1)
    para(doc, "")

    heading(doc, "4.0 Introduction", 2)
    for text in [
        "This chapter presents the analysis models from which the system was designed. The "
        "models are not illustrations added after the fact: they were produced during the "
        "analysis phase and they governed the structure of the database, the layout of the "
        "interfaces and the order of operations in the application code. Every entity, "
        "process and actor shown in this chapter exists in the delivered system, and every "
        "function shown in the use case diagrams was exercised in the validation tests "
        "recorded in Chapter Six.",
        "Five models are presented. The context diagram fixes the boundary of the system and "
        "the external entities with which it exchanges data. The level 0 data flow diagram "
        "decomposes the system into its numbered processes and data stores. The two use case "
        "diagrams describe what a student and an administrator can each do. The activity "
        "diagram traces the most important and most complex workflow, asking the AI study "
        "coach a question. The entity relationship diagram describes the data that the "
        "processes read and write.",
    ]:
        para(doc, text, align="justify")

    heading(doc, "4.1 Context Diagram", 2)
    para(doc,
         "A context diagram is the highest-level data flow diagram. It shows the system as a "
         "single process, names the external entities that supply data to it or receive data "
         "from it, and labels the flows that cross the system boundary (Sommerville, 2016). "
         "Figure 4.1 is the context diagram of the AI Study Coach App.", align="justify")
    figure(doc, "fig-4-1-context.png", "4.1",
           "System context diagram of the AI Study Coach App", width_cm=15.6)
    para(doc,
         "The boundary encloses five internal components: the student learning portal, the AI "
         "study coach engine, the administration module, the document processing service and "
         "the Study-Coach database. Three external entities exchange data with the system "
         "across that boundary, and Table 4.1 lists each one together with the data that "
         "flows in each direction.", align="justify")
    table(doc, "4.1", "External entities and their data flows",
          ["External entity", "Input to the system", "Output from the system"],
          [
              ["Student (BBICT or Computer Science)",
               "Registration details, credentials, uploaded material files, questions for the "
               "coach, quiz answers, study plans, deadlines",
               "Cited answers, summaries, improved notes, generated quizzes with marking, "
               "progress and topic mastery, recommendations, study schedule, downloadable "
               "original files"],
              ["Administrator (academic or ICT staff)",
               "Sign-in credentials, new account details, role and status changes, password "
               "resets, programme and course records, enrolment changes, monitoring requests",
               "Confirmation of each administrative action, usage statistics, audit trail, "
               "error and warning reports, AI service status"],
              ["AI language model (external service or local server)",
               "Nothing in the sense of an inbound record; the provider receives the "
               "constructed prompt and the retrieved passages",
               "Generated explanations, summaries, question sets and vector embeddings"],
              ["File storage", "Nothing; it stores the original upload",
               "The original uploaded file when a student downloads it"],
          ],
          widths=[3.0, 6.0, 5.4], font_size=9.5)
    para(doc,
         "Two observations follow from the diagram. First, the AI provider is drawn as an "
         "external entity rather than as part of the system, because the system must remain "
         "functional if that entity is unavailable; this is exactly what the offline mode "
         "achieves. Second, the database is drawn inside the boundary, because it is owned "
         "and controlled by the system, whereas the uploaded files are shown crossing the "
         "boundary to storage so that the report makes clear that originals are preserved "
         "separately from their extracted text.", align="justify")

    heading(doc, "4.2 Data Flow Diagram", 2)
    para(doc,
         "The level 0 diagram in Figure 4.2 decomposes the single process of the context "
         "diagram into seven numbered processes and nine data stores. The processes are "
         "numbered so that each can be traced to a use case in Section 4.3 and to a module in "
         "the implementation described in Chapter Five.", align="justify")
    figure(doc, "fig-4-2-dfd.png", "4.2",
           "Level 0 data flow diagram of the AI Study Coach App", width_cm=15.8)

    para(doc, "Table 4.2 describes each process, and Table 4.3 lists the data stores.",
         align="justify")
    table(doc, "4.2", "Process descriptions of the level 0 data flow diagram",
          ["No.", "Process", "Description", "Data stores used"],
          [
              ["1.0", "Manage accounts",
               "Validates registration details, hashes the password, creates the account, "
               "enrols the student in the courses of the programme up to the year of study, "
               "verifies credentials at sign-in, issues and destroys the signed session "
               "cookie, records failed attempts.",
               "D1, D9"],
              ["2.0", "Process study material",
               "Detects the file type, extracts text (PDF, DOCX, PPTX, TXT or OCR for images), "
               "rejects files with too little text, splits the text into overlapping chunks, "
               "requests embeddings, stores the chunks, and can summarise or improve the "
               "notes on request.",
               "D2"],
              ["3.0", "Answer study question",
               "Confirms that the student is enrolled in the chosen course, resolves or "
               "creates the conversation, retrieves the most relevant chunks, builds a "
               "prompt with numbered passages, calls the model, attaches the source list and "
               "stores the exchange.",
               "D2, D3"],
              ["4.0", "Generate and mark quiz",
               "Generates three to ten multiple-choice questions from a course or document, "
               "stores them with the correct index and an explanation withheld from the "
               "browser, marks a submitted attempt on the server, and creates or clears "
               "topic recommendations.",
               "D4, D6"],
              ["5.0", "Plan study and track",
               "Creates a study plan, distributes the requested number of sessions across the "
               "date range, records completion of each session, manages assessment deadlines "
               "and derives the progress figures shown on the dashboard and the progress "
               "page.",
               "D5, D7, D4, D6"],
              ["6.0", "Administer academic structure",
               "Creates and maintains programmes and courses, assigns a lecturer to a course, "
               "creates and amends accounts, changes roles, deactivates accounts, resets "
               "passwords and replaces a student's set of enrolments.",
               "D1, D9"],
              ["7.0", "Monitor and audit",
               "Aggregates usage counters for the administrator overview, reads the audit "
               "trail by level and category, reports the AI service status, and records every "
               "authentication, upload, AI and administrative event.",
               "D8"],
          ],
          widths=[0.8, 2.4, 7.6, 2.0], font_size=9.5, align_center_cols={0})
    table(doc, "4.3", "Data stores of the level 0 data flow diagram",
          ["Store", "Contents", "Corresponding database table(s)"],
          [
              ["D1", "Accounts, credentials, roles, status, programme and year",
               "User"],
              ["D2", "Uploaded documents and their indexed passages",
               "Document, DocumentChunk"],
              ["D3", "Conversations and their messages with sources",
               "ChatSession, ChatMessage"],
              ["D4", "Quizzes, their questions and the attempts made on them",
               "Quiz, Question, QuizAttempt"],
              ["D5", "Study plans and their sessions", "StudyPlan, StudyActivity"],
              ["D6", "Topic-level revision recommendations", "Recommendation"],
              ["D7", "Assessment deadlines and their status", "Deadline"],
              ["D8", "Audit and diagnostic trail", "SystemEvent"],
              ["D9", "Programmes, courses and enrolments",
               "Programme, Course, Enrollment"],
          ],
          widths=[1.2, 6.4, 6.8], font_size=9.5, align_center_cols={0})

    heading(doc, "4.3 Use Case Diagram", 2)
    para(doc,
         "A use case diagram shows the actors of a system and the goals that each actor "
         "pursues with it. The AI Study Coach App has two human actors, the student and the "
         "administrator, distinguished by the role stored on the account. The AI language "
         "model is not an actor in the use case sense, because it does not initiate use cases; "
         "it is invoked by process 3.0 and appears in the activity diagram in Section 4.4 "
         "instead.", align="justify")

    heading(doc, "4.3.1 Student Use Case", 3)
    para(doc,
         "Figure 4.3 groups the student use cases by area. Nineteen use cases are shown, and "
         "each was implemented and tested. The «include» relationships mark steps that the "
         "system always performs as part of the larger use case; the «extend» relationships "
         "mark behaviour that occurs only under a stated condition.", align="justify")
    figure(doc, "fig-4-3-student-usecase.png", "4.3",
           "Student use case diagram", width_cm=13.4)
    table(doc, "4.4", "Student use case descriptions",
          ["ID", "Use case", "Description and outcome", "Related process"],
          [
              ["UC-01", "Register account",
               "A new student supplies a full name, email address, password, registration "
               "number, programme and year of study. The account is created with the student "
               "role and the student is automatically enrolled in the courses of that "
               "programme up to that year.", "1.0"],
              ["UC-02", "Sign in",
               "The student supplies an email address and password. The credentials are "
               "verified, the session cookie is issued and the last sign-in time is recorded.",
               "1.0"],
              ["UC-03", "Change own password",
               "The signed-in student supplies the current password and a new password; the "
               "old hash is replaced.", "1.0"],
              ["UC-04", "Upload study material",
               "The student chooses a course, attaches a supported file and optionally "
               "supplies a title and description. The file is extracted, chunked and indexed.",
               "2.0"],
              ["UC-05", "Browse and search materials",
               "The student filters material by course and searches by title or description.",
               "2.0"],
              ["UC-06", "Open material detail",
               "The student sees the extracted text, the metadata (pages, characters, status) "
               "and the actions available on that material.", "2.0"],
              ["UC-07", "Summarise notes",
               "The student requests an AI summary of a document; the summary is stored and "
               "displayed with the document.", "2.0"],
              ["UC-08", "Improve notes",
               "The student requests a corrected, reorganised version of the notes; the "
               "result is stored separately from the original text.", "2.0"],
              ["UC-09", "Ask a study question",
               "The student types a question, optionally scoped to one course, and receives a "
               "grounded answer.", "3.0"],
              ["UC-10", "Open cited source",
               "The student opens one of the documents cited in an answer to verify the "
               "statement.", "3.0"],
              ["UC-11", "Manage conversations",
               "The student renames or deletes a conversation from the history panel.", "3.0"],
              ["UC-12", "Download material",
               "The student downloads the original uploaded file.", "2.0"],
              ["UC-13", "Ask the coach about a material",
               "From a material detail page the student starts a conversation that is already "
               "scoped to that document's course.", "3.0"],
              ["UC-14", "Generate practice quiz",
               "The student chooses a course or a single document, a number of questions "
               "between three and ten and a difficulty, and receives a stored quiz.", "4.0"],
              ["UC-15", "Attempt and submit quiz",
               "The student answers every question and submits. Marking is performed on the "
               "server and the attempt is stored.", "4.0"],
              ["UC-16", "Review answers and explanations",
               "The student sees the score, which option was correct for each question and "
               "the explanation for it.", "4.0"],
              ["UC-17", "Create study plan",
               "The student names a plan, optionally attaches a course and goals, chooses a "
               "date range, a number of sessions and a session length, and the system "
               "schedules the sessions.", "5.0"],
              ["UC-18", "Complete study session",
               "The student ticks a scheduled session as done; the completion time is stored "
               "and the progress figures update.", "5.0"],
              ["UC-19", "View progress and recommendations",
               "The student sees score history, per-course performance, topic mastery and the "
               "list of topics recommended for revision.", "5.0"],
          ],
          widths=[1.1, 3.2, 8.4, 1.5], font_size=9.5, align_center_cols={0, 3})
    para(doc,
         "Two further capabilities are shown on the diagram and described here for "
         "completeness: the management of assessment deadlines (create, complete and delete, "
         "with an optional course and a due date) and the marking of a recommendation as "
         "revised once the student has re-studied the topic. Both are performed by the "
         "student and are exposed on the dashboard, the planner and the progress page.",
         align="justify")

    heading(doc, "4.3.2 Admin Use Case", 3)
    para(doc,
         "Figure 4.4 shows the twenty administrative use cases. The administrator is not "
         "enrolled in courses and does not sit quizzes; the administrative actor maintains "
         "the academic structure that makes the student experience possible and observes the "
         "health of the system.", align="justify")
    figure(doc, "fig-4-4-admin-usecase.png", "4.4",
           "Administrator use case diagram", width_cm=13.2)
    table(doc, "4.5", "Administrator use case descriptions",
          ["ID", "Use case", "Description and outcome", "Related process"],
          [
              ["AC-01", "Sign in as administrator",
               "The administrator signs in with an administrative account; any attempt to "
               "reach an administrative page with a student account is redirected to the "
               "student dashboard.", "1.0"],
              ["AC-02", "View system overview",
               "The administrator sees counters for accounts, students, courses and "
               "materials, a usage panel, the AI service state, the recent activity feed and "
               "the current errors and warnings.", "7.0"],
              ["AC-03", "Sign out", "The session cookie is destroyed.", "1.0"],
              ["AC-04", "Create user account",
               "The administrator creates an account with any role and optional programme "
               "and year.", "6.0"],
              ["AC-05", "Search and filter accounts",
               "The administrator filters the account list by role, status and search term.",
               "6.0"],
              ["AC-06", "Change role",
               "The administrator promotes a student to administrator or returns an "
               "administrator to the student role. The administrator cannot change their own "
               "role.", "6.0"],
              ["AC-07", "Deactivate or reactivate account",
               "Deactivation takes effect on the very next request because the session check "
               "rejects an inactive account. The administrator cannot deactivate their own "
               "account.", "6.0"],
              ["AC-08", "Reset password",
               "The administrator sets a new password for an account; the new hash replaces "
               "the old one and the action is logged.", "6.0"],
              ["AC-09", "Delete account",
               "The administrator removes an account, with its dependent enrolments, "
               "conversations, attempts, plans and deadlines removed by cascading rules.",
               "6.0"],
              ["AC-10", "Manage programmes",
               "The administrator creates, edits and deletes programmes, each with a code, a "
               "name, a description and a duration.", "6.0"],
              ["AC-11", "Manage courses",
               "The administrator creates, edits and deletes courses with a code, title, "
               "credits, year of study, semester and programme.", "6.0"],
              ["AC-12", "Assign lecturer to course",
               "A lecturer account can be associated with a course as its lecturer.",
               "6.0"],
              ["AC-13", "Manage student enrolments",
               "The administrator replaces a student's set of enrolled courses, which governs "
               "everything the student can see.", "6.0"],
              ["AC-14", "Review all uploaded materials",
               "The administrator can see material across all courses, with its extraction "
               "status.", "2.0"],
              ["AC-15", "Delete material",
               "The administrator can remove material that is unsuitable or corrupt, with its "
               "chunks removed by cascade.", "2.0"],
              ["AC-16", "View usage statistics",
               "Counts of programmes, courses, materials, indexed sections, conversations, "
               "messages, quizzes, attempts, plans, sessions and deadlines.", "7.0"],
              ["AC-17", "Review audit trail",
               "A reverse-chronological feed of authentication, upload, AI and administrative "
               "events with their level and category.", "7.0"],
              ["AC-18", "Review errors and warnings",
               "The administrator concentrates on error and warning entries, for example a "
               "failed extraction or a failed sign-in attempt.", "7.0"],
              ["AC-19", "Check AI service status",
               "The administrator sees which provider is active, whether it is configured, "
               "the chat model, the embedding model and the vector size, and is reminded that "
               "the system falls back to offline answers when the service fails.", "7.0"],
              ["AC-20", "Review a sign-in failure",
               "Failed authentication attempts are recorded with the email used and the time, "
               "so that the administrator can recognise an attempted intrusion.", "7.0"],
          ],
          widths=[1.1, 3.2, 8.4, 1.5], font_size=9.5, align_center_cols={0, 3})

    heading(doc, "4.4 Activity Diagram", 2)
    para(doc,
         "The activity diagram in Figure 4.5 models the workflow that carries the greatest "
         "technical risk in the system: answering a student's question through the AI study "
         "coach. It is drawn with three swimlanes, one each for the student, the server-side "
         "application logic and the external language model, so that responsibility for each "
         "step is unambiguous.", align="justify")
    figure(doc, "fig-4-5-activity.png", "4.5",
           "Activity diagram: asking the AI study coach a question", width_cm=12.6)
    para(doc,
         "The workflow begins when the student opens the assistant and submits a question. "
         "The server validates the request body, confirms that a session exists, and checks "
         "that every course in the requested scope is one in which the student is enrolled; "
         "an out-of-scope course ends the workflow with a refusal rather than with a partial "
         "answer. The retrieval step then searches only the chunks belonging to the student's "
         "courses. If no relevant passage is found, the assistant replies that the topic is "
         "not in the uploaded material and suggests what the student might upload or how the "
         "question might be phrased, instead of answering from general knowledge. If passages "
         "are found, they are numbered and placed in a prompt together with the tutor "
         "instructions and the academic-integrity rules, and the model is called. A failed "
         "model call does not surface as an error: the offline fallback quotes the "
         "best-matching sentences of the retrieved passages, attaches the same citations and "
         "records a warning event for the administrator. Finally the question, the answer and "
         "the source list are stored as messages in the conversation, and the answer is "
         "returned to the student together with an indicator of whether it was generated "
         "live or in offline mode.", align="justify")
    para(doc,
         "The same structure, with different decision points, governs the other AI "
         "operations. Summarisation and note improvement retrieve the document's chunks, "
         "build a different prompt and store the result on the document; quiz generation "
         "builds a prompt that requests a JSON array of questions, validates the shape of "
         "that array before anything is stored, and falls back to a deterministic generator "
         "that constructs questions from sentences of the form “X is a …” when the model is "
         "unavailable.", align="justify")

    heading(doc, "4.5 Entity Relationship Diagram (ERD)", 2)
    para(doc,
         "Figure 4.6 is the entity relationship diagram of the Study-Coach database. Sixteen "
         "relations are shown. Every relation corresponds to a table that exists in the "
         "PostgreSQL database; the diagram was produced from the schema file that the "
         "application is generated from, not from a separate sketch, so the model and the "
         "implementation cannot disagree.", align="justify")
    figure(doc, "fig-4-6-erd.png", "4.6",
           "Entity relationship diagram of the Study-Coach database", width_cm=16.2)
    para(doc,
         "Table 4.6 lists each entity with its primary key, its foreign keys and the "
         "relationships in which it participates. Cardinalities are written as 1 : N at the "
         "parent end (one) and the child end (many).", align="justify")
    table(doc, "4.6", "Entities, primary keys and relationships",
          ["Entity", "Primary key", "Foreign keys", "Relationships"],
          [
              ["Programme", "id", "—", "One programme offers many courses; one programme "
               "enrols many users"],
              ["Course", "id", "programmeId → Programme; lecturerId → User",
               "One course has many enrolments, documents, quizzes, chat sessions, study "
               "plans, activities, recommendations and deadlines"],
              ["Enrollment", "id", "studentId → User; courseId → Course",
               "Associates one student with one course; unique on the pair"],
              ["User", "id", "programmeId → Programme; lecturerId → User (self)",
               "One user has many enrolments, uploaded documents, chat sessions, created "
               "quizzes, attempts, plans, recommendations, deadlines and events"],
              ["Document", "id", "courseId → Course; uploadedById → User",
               "One document has many chunks and many quizzes"],
              ["DocumentChunk", "id", "documentId → Document",
               "Many chunks belong to one document; the unit of retrieval"],
              ["ChatSession", "id", "studentId → User; courseId → Course",
               "One session has many messages"],
              ["ChatMessage", "id", "sessionId → ChatSession",
               "Many messages belong to one session"],
              ["Quiz", "id", "courseId → Course; documentId → Document; createdById → User",
               "One quiz has many questions and many attempts"],
              ["Question", "id", "quizId → Quiz", "Many questions belong to one quiz"],
              ["QuizAttempt", "id", "quizId → Quiz; studentId → User",
               "Many attempts belong to one quiz and to one student"],
              ["StudyPlan", "id", "studentId → User; courseId → Course",
               "One plan has many activities"],
              ["StudyActivity", "id", "planId → StudyPlan; courseId → Course",
               "Many sessions belong to one plan"],
              ["Recommendation", "id", "studentId → User; courseId → Course",
               "Many recommendations belong to one student"],
              ["Deadline", "id", "studentId → User; courseId → Course",
               "Many deadlines belong to one student"],
              ["SystemEvent", "id", "userId → User (nullable)",
               "Many events may be recorded for one user; an event may have no user"],
          ],
          widths=[2.3, 1.4, 4.6, 6.1], font_size=9.5)
    para(doc,
         "The model is in third normal form. Every non-key attribute depends on the key of "
         "its own relation and on nothing else: the title of a course is stored once in "
         "Course and not repeated in every Document, and the name of a programme is stored "
         "once in Programme and referenced from User and Course. Two design decisions deserve "
         "comment. First, JSON arrays are stored as text columns in three places, namely the "
         "options of a question, the answers of an attempt, the citations of a message and "
         "the embedding of a chunk. This is a deliberate, limited departure from first normal "
         "form: these values are always read and written as a whole and are never queried by "
         "their individual elements, so decomposing them into further tables would add joins "
         "without adding integrity. Second, cascading deletion is used throughout: removing a "
         "student removes that student's enrolments, sessions, attempts, plans and deadlines, "
         "which prevents orphaned records in a system where a student account can legitimately "
         "be deleted by an administrator.", align="justify")
