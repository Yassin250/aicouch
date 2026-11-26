"""Chapter Seven, References and Appendices."""

from dochelp import para, rich, heading, page_break, table, figure, bullet, numbered


def build_ch7(doc):
    page_break(doc)
    heading(doc, "CHAPTER SEVEN: LIMITATIONS, CONCLUSIONS AND RECOMMENDATIONS", 1)
    para(doc, "")

    heading(doc, "7.0 Introduction", 2)
    for text in [
        "This final chapter draws the project to a close. It states the limitations of the "
        "delivered system honestly, so that a reader knows what the system does not do and "
        "under which conditions the tests in Chapter Six were passed. It then presents the "
        "conclusion that follows from the work, restated against the objectives of Section "
        "1.3, and closes with recommendations for the further development of the system and "
        "for the School.",
    ]:
        para(doc, text, align="justify")

    heading(doc, "7.1 Limitations", 2)
    for text in [
        "Scope of programmes. The academic structure shipped with the system covers two "
        "programmes, BBICT and Computer Science, and ten courses. Courses from other "
        "programmes of the University are not part of the initial data. An administrator can "
        "add them, but they were not part of the implemented and tested structure.",
        "Dependence on the AI provider for generative answers. Full generated explanations, "
        "summaries, note improvement and model-written quizzes require an API key for a "
        "supported provider. Without one the system falls back to lexical retrieval and "
        "extractive answers. The fallback is grounded and useful, but it quotes rather than "
        "explains, and it does not generate example questions of the same quality.",
        "Vector search is computed in the application. Embeddings are stored as JSON arrays "
        "and similarity is calculated in application code. This is adequate for the document "
        "collections a single student creates, but it does not scale to a shared corpus of "
        "thousands of documents, and it does not permit approximate nearest-neighbour "
        "indexing.",
        "Quality of extraction. Optical character recognition on photographs of handwritten "
        "notes is unreliable. The system rejects a file that yields too little text rather "
        "than indexing it, so the student is told, but the student must still produce a "
        "usable file. Scanned PDFs without a text layer are handled the same way.",
        "No institutional integration. Accounts and enrolments are created by "
        "self-registration or by an administrator. There is no connection to the student "
        "records system, so a change of programme, of year or of course registration at the "
        "University must be repeated in the system.",
        "Single-role model. The system implements two roles, student and administrator. A "
        "lecturer can be associated with a course, but a lecturer has no own portal for "
        "publishing material to a class or reviewing class progress; material is uploaded by "
        "students or by an administrator.",
        "Language and platform. The interface is in English only, and it is delivered as a "
        "responsive web application. There is no native mobile application and no offline "
        "mobile cache.",
        "Evaluation. The evaluation reported in Chapter Six is a verification of the system "
        "against its own requirements. It is not a controlled study of learning outcomes, and "
        "no claim is made in this report that use of the system improves grades. Such a claim "
        "would require a longitudinal study with a comparison group, which was outside the "
        "scope and the time available.",
        "Deployment. The system was developed and demonstrated on a single machine with a "
        "local PostgreSQL instance. It has not been load-tested for concurrent use by a whole "
        "School, and the security review appropriate to a production deployment of a system "
        "holding student data, including a formal penetration test and a data-protection "
        "assessment, remains to be done.",
    ]:
        bullet(doc, text)

    heading(doc, "7.2 Conclusion", 2)
    for text in [
        "The project set out to design and implement an AI-based study coach for students of "
        "the BBICT and Computer Science programmes at Mount Kigali University, and it "
        "delivered that system. Each specific objective in Section 1.3.2 was met, and the "
        "evidence for each is recorded in this report.",
        "A secure three-tier web application was built in which students and administrators "
        "are authenticated by hashed credentials and a signed session cookie, and in which "
        "every course-scoped query passes through a single access filter that limits the "
        "result to the student's own enrolments. A study material module accepts the seven "
        "formats students actually use, extracts their text, and indexes it in chunks. An AI "
        "study assistant answers only from the retrieved passages of the student's own "
        "material, cites what it used and declines to answer when the material does not cover "
        "the question. Note summarisation and note improvement operate on the same indexed "
        "material, and a quiz generator writes, stores, marks and explains practice questions "
        "from it. A planner schedules revision sessions and tracks their completion alongside "
        "assessment deadlines, and a progress view derives score history, per-course "
        "performance, topic mastery and topic-level recommendations from the recorded "
        "attempts. An administrative module maintains accounts, roles, programmes, courses and "
        "enrolments, and exposes usage counters, AI service status and an audit trail.",
        "The system was tested at unit, integration and validation levels. Twenty unit cases, "
        "ten integration cases and twenty validation cases passed in the final run, after "
        "seven defects found in the first cycle had been corrected and re-tested. The testing "
        "also confirmed the two properties that distinguish this system from a general AI "
        "assistant: that access is scoped by enrolment on the server, and that the system "
        "degrades to a grounded, cited, offline answer rather than failing when the AI provider "
        "is unavailable.",
        "The broader conclusion is that the value of applying artificial intelligence to "
        "academic revision lies less in the fluency of the model than in the constraints placed "
        "around it. Restricting the assistant to the student's own material, requiring it to "
        "cite what it used, scoping it to the student's enrolment and pairing it with "
        "server-side marking produced a system that a student and a lecturer can both defend, "
        "because every statement it makes can be traced to a document the student uploaded and "
        "can check. The project therefore contributes a concrete, implemented design for a "
        "grounded academic tutor in a specific institutional setting, together with the "
        "evidence that it works.",
    ]:
        para(doc, text, align="justify")

    heading(doc, "7.3 Recommendations", 2)
    for text in [
        "Move vector storage into the database. The document chunk embedding should be stored "
        "in a native vector column using the pgvector extension, and similarity should be "
        "computed by an index such as HNSW rather than in application code. This removes the "
        "current ceiling on the size of the corpus and makes a shared, institution-wide "
        "material library feasible.",
        "Add a lecturer role with a portal. Lecturers should be able to publish material to "
        "their own courses, see which topics a class is failing, and review the questions the "
        "generator produces before students see them. The course table already carries a "
        "lecturer relationship, which provides the starting point.",
        "Integrate with the institutional student records system. Registration, programme, "
        "year of study and course registration should be imported rather than entered, so "
        "that the system's view of a student's enrolment cannot drift from the University's.",
        "Add notification of scheduled sessions and deadlines. The planner already knows the "
        "date, the time and the length of every session; a notification by email or within the "
        "application would make a plan harder to abandon silently.",
        "Improve the retrieval layer with re-ranking and larger context. A second-stage "
        "re-ranking of the retrieved chunks, and a wider context window, would improve answers "
        "to questions that span more than one section of a document.",
        "Support a second language. Given the bilingual environment of the University, the "
        "interface and the assistant prompts should support Kinyarwanda and French alongside "
        "English.",
        "Extend the quiz generator. Question types beyond multiple choice, in particular "
        "short answer with model-based marking and code-tracing questions for programming "
        "courses, would serve the Computer Science programme better than multiple choice "
        "alone.",
        "Conduct a proper evaluation. A controlled study should measure whether students who "
        "use the system for a semester perform better on assessment than a comparable group, "
        "and should collect their judgements of usefulness. That evidence is what the present "
        "report does not claim to provide.",
        "Complete the production security review. Before any real student data is held, the "
        "system should undergo a penetration test, a data-protection impact assessment and a "
        "backup and recovery plan, and it should be deployed on a managed server with HTTPS "
        "enforced and a rotated session secret.",
    ]:
        numbered(doc, text)


def build_references(doc):
    page_break(doc)
    heading(doc, "REFERENCES", 1)
    para(doc, "")
    refs = [
        "Brown, T., Mann, B., Ryder, N., Subbiah, M., Kaplan, J., Dhariwal, P., Neelakantan, "
        "A., Shyam, P., Sastry, G., Askell, A., Agarwal, S., Herbert-Voss, A., Krueger, G., "
        "Henighan, T., Child, R., Ramesh, A., Ziegler, D., Wu, J., Winter, C., Hesse, C., "
        "Chen, M., Sigler, E., Litwin, M., Gray, S., Chess, B., Clark, J., Berner, C., "
        "McCandlish, S., Radford, A., Sutskever, I. and Amodei, D. (2020) ‘Language models are "
        "few-shot learners’, Advances in Neural Information Processing Systems, 33, "
        "pp. 1877–1901.",

        "Codd, E. F. (1970) ‘A relational model of data for large shared data banks’, "
        "Communications of the ACM, 13(6), pp. 377–387.",

        "Connolly, T. and Begg, C. (2015) Database Systems: A Practical Approach to Design, "
        "Implementation and Management. 6th edn. Harlow: Pearson Education.",

        "Elmasri, R. and Navathe, S. B. (2016) Fundamentals of Database Systems. 7th edn. "
        "Boston: Pearson.",

        "Google (2025) Gemini API documentation. Available at: "
        "https://ai.google.dev/gemini-api/docs (Accessed: 20 October 2025).",

        "Jurafsky, D. and Martin, J. H. (2023) Speech and Language Processing: An Introduction "
        "to Natural Language Processing, Computational Linguistics and Speech Recognition. "
        "3rd edn. Draft. Available at: https://web.stanford.edu/~jurafsky/slp3/ (Accessed: "
        "18 October 2025).",

        "Lewis, P., Perez, E., Piktus, A., Petroni, F., Karpukhin, V., Goyal, N., Küttler, H., "
        "Lewis, M., Yih, W., Rocktäschel, T., Riedel, S. and Kiela, D. (2020) ‘Retrieval-"
        "augmented generation for knowledge-intensive NLP tasks’, Advances in Neural "
        "Information Processing Systems, 33, pp. 9459–9474.",

        "Next.js (2025) Next.js documentation: App Router. Available at: "
        "https://nextjs.org/docs (Accessed: 19 October 2025).",

        "Nwana, H. S. (1990) ‘Intelligent tutoring systems: an overview’, Artificial "
        "Intelligence Review, 4(4), pp. 251–277.",

        "PostgreSQL Global Development Group (2025) PostgreSQL 17 documentation. Available at: "
        "https://www.postgresql.org/docs/17/ (Accessed: 20 October 2025).",

        "Pressman, R. S. and Maxim, B. R. (2020) Software Engineering: A Practitioner’s "
        "Approach. 9th edn. New York: McGraw-Hill Education.",

        "Prisma (2025) Prisma ORM documentation. Available at: https://www.prisma.io/docs "
        "(Accessed: 20 October 2025).",

        "Russell, S. and Norvig, P. (2021) Artificial Intelligence: A Modern Approach. "
        "4th edn. Harlow: Pearson Education.",

        "Smith, R. (2007) ‘An overview of the Tesseract OCR engine’, Proceedings of the Ninth "
        "International Conference on Document Analysis and Recognition (ICDAR 2007), "
        "pp. 629–633. doi:10.1109/ICDAR.2007.4376991.",

        "Sommerville, I. (2016) Software Engineering. 10th edn. Harlow: Pearson Education.",

        "VanLehn, K. (2011) ‘The relative effectiveness of human tutoring, intelligent tutoring "
        "systems, and other tutoring systems’, Educational Psychologist, 46(4), pp. 197–221.",

        "Vaswani, A., Shazeer, N., Parmar, N., Uszkoreit, J., Jones, L., Gomez, A. N., Kaiser, "
        "L. and Polosukhin, I. (2017) ‘Attention is all you need’, Advances in Neural "
        "Information Processing Systems, 30, pp. 5998–6008.",

        "Wenger, E. (1987) Artificial Intelligence and Tutoring Systems: Computational and "
        "Cognitive Approaches to the Communication of Knowledge. Los Altos: Morgan Kaufmann.",
    ]
    for ref in refs:
        p = para(doc, ref, size=11.5, align="justify", spacing=1.15, space_after=10)
        p.paragraph_format.left_indent = __import__("docx").shared.Cm(1.27)
        p.paragraph_format.first_line_indent = __import__("docx").shared.Cm(-1.27)

    para(doc, "")
    para(doc,
         "Note on referencing. The sources above are the works cited in Chapters One to Six. "
         "Mount Kigali University programme and course information was obtained from the "
         "School of Computing, Informatics and Media Studies and from the programme "
         "documentation held by the University.", 10.5, italic=True, align="justify")


def build_appendices(doc):
    page_break(doc)
    heading(doc, "APPENDICES", 1)
    para(doc, "")
    heading(doc, "Appendix A: Additional Application Screenshots", 2)
    for text in [
        "The screenshots below supplement those in Chapter Five. Figure A.1 shows the student "
        "dashboard as rendered on a phone screen 390 pixels wide, which is how many students "
        "will use the system. Figure A.2 shows the administrator overview with its usage "
        "counters and the AI service panel. Figure A.3 shows the account list through which the "
        "administrator performs the account cases in Table 6.7.",
    ]:
        para(doc, text, align="justify")
    figure(doc, "figA-2-admin-users.png", "A.1",
           "Administrator: student accounts list", width_cm=15.0)
    figure(doc, "figA-1-admin-overview.png", "A.2",
           "Administrator: system overview with usage counters and the AI service panel",
           width_cm=15.0)
    figure(doc, "fig5-20-mobile.png", "A.3",
           "Student dashboard in a responsive mobile layout", width_cm=7.2,
           max_height_cm=19.0)
    figure(doc, "fig5-19-admin-courses.png", "A.4",
           "Administrator: programmes and courses maintenance", width_cm=15.0)
    figure(doc, "fig5-18-admin-users.png", "A.5",
           "Administrator: account management controls", width_cm=15.0)
    figure(doc, "fig5-10-quiz-dialog.png", "A.6",
           "Quiz generation dialog", width_cm=14.6)
    figure(doc, "fig5-11-quiz-runner.png", "A.7",
           "Quiz runner while attempting a quiz", width_cm=14.6)
    figure(doc, "fig5-12-quiz-results.png", "A.8",
           "Quiz results with per-question review", width_cm=10.4, max_height_cm=20.0)
    figure(doc, "fig5-13-planner.png", "A.9",
           "Study planner with plan completion bars", width_cm=15.0)
    figure(doc, "fig5-14-plan-dialog.png", "A.10",
           "Create study plan dialog", width_cm=14.6)
    figure(doc, "fig5-15-progress.png", "A.11",
           "Progress page: score history, topic mastery and recommendations", width_cm=15.0)
    figure(doc, "fig5-16-deadlines.png", "A.12",
           "Upcoming and overdue deadlines on the dashboard", width_cm=12.6,
           max_height_cm=19.0)
    figure(doc, "fig5-17-deadline-dialog.png", "A.13",
           "Add deadline dialog", width_cm=14.6)
    figure(doc, "fig5-21-quiz-library.png", "A.14",
           "Quiz library", width_cm=15.0)
    figure(doc, "fig5-5-materials.png", "A.15",
           "Study materials library with course filter and search", width_cm=15.0)

    heading(doc, "Appendix B: Test Case Record Summary", 2)
    para(doc,
         "Table B.1 consolidates the results reported in Chapter Six. The identifiers "
         "correspond to the detailed cases in Tables 6.5, 6.6 and 6.7.", align="justify")
    table(doc, "B.1", "Consolidated test results by level",
          ["Level", "Cases executed", "First-cycle failures", "Corrected", "Passed on re-run"],
          [
              ["Unit", "20 (UT-01 to UT-20)", "2 (UT-08, UT-17)", "2", "20 of 20"],
              ["Integration", "10 (IT-01 to IT-10)", "3 (IT-01, IT-07, IT-09)", "3", "10 of 10"],
              ["Validation", "20 (VT-01 to VT-20)", "2 (VT-15, VT-16)", "2", "20 of 20"],
              ["Total", "50", "7", "7", "50 of 50"],
          ],
          widths=[2.0, 3.4, 3.6, 1.8, 3.0], font_size=9.5, align_center_cols={1, 2, 3, 4})

    heading(doc, "Appendix C: Technical Documentation", 2)
    para(doc,
         "This appendix records the operational detail needed to reproduce the environment in "
         "which the system was tested. It is intended for the examiner or for a future "
         "developer who has to run the system.", align="justify")

    rich(doc, [("C.1 Environment configuration", True)], size=12)
    para(doc, "The system reads its configuration from an environment file at the root of the "
              "project. The variables actually used are as follows; the values shown are "
              "placeholders, not the values in use.", align="justify")
    from dochelp import code_block
    code_block(doc,
               'DATABASE_URL="postgresql://postgres:<password>@localhost:5432/Study-coach?schema=public"\n'
               'SESSION_SECRET="<a long random string used to sign the session cookie>"\n'
               '\n'
               '# optional: choose the AI provider (gemini | openrouter | groq | ollama)\n'
               'AI_PROVIDER="gemini"\n'
               'GEMINI_API_KEY="<api key>"\n'
               'GEMINI_CHAT_MODEL="gemini-3.5-flash"\n'
               'GEMINI_EMBED_MODEL="gemini-embedding-2"\n'
               'GEMINI_EMBED_DIM="768"')

    rich(doc, [("C.2 Operational commands", True)], size=12)
    table(doc, "C.1", "Application commands",
          ["Command", "Purpose"],
          [
              ["npm install", "Install the dependencies and generate the Prisma client."],
              ["npm run db:push", "Apply the schema to the PostgreSQL database."],
              ["npm run db:seed", "Reload the demonstration data: programmes, courses, "
               "accounts, notes, quizzes, attempts, plans, recommendations, deadlines and "
               "audit entries."],
              ["npm run db:reset", "Recreate the database from scratch and seed it."],
              ["npm run db:embed", "Generate embeddings for documents indexed before an API "
               "key was configured."],
              ["npm run db:studio", "Open Prisma Studio to inspect the tables."],
              ["npm run dev", "Start the development server on port 3000."],
              ["npm run build / npm start", "Produce and run a production build."],
              ["npm run typecheck", "Type check the project without emitting files."],
              ["npm run lint", "Run ESLint over the project."],
          ],
          widths=[3.6, 10.8], font_size=9.5)

    rich(doc, [("C.3 Demonstration accounts", True)], size=12)
    para(doc,
         "The seed script creates the accounts below. They exist only in the demonstration "
         "database of this project and contain no real student data.", align="justify")
    table(doc, "C.2", "Demonstration accounts created by the seed script",
          ["Role", "Name", "Email", "Programme and year"],
          [
              ["Student", "Alice Uwase", "student@mku.ac.rw", "BBICT, year 2"],
              ["Student", "Jean Bosco Nkurunziza", "jean@mku.ac.rw",
               "BSc Computer Science, year 2"],
              ["Administrator", "System Administrator", "admin@mku.ac.rw", "—"],
          ],
          widths=[2.2, 4.0, 4.2, 4.0], font_size=9.5)

    rich(doc, [("C.4 Seeded academic structure", True)], size=12)
    table(doc, "C.3", "Programmes and courses loaded by the seed script",
          ["Programme", "Code", "Course title", "Year", "Semester", "Credits"],
          [
              ["BBICT", "BBICT1101", "Fundamentals of Information Technology", "1", "1", "10"],
              ["BBICT", "BBICT1202", "Business Information Systems", "1", "2", "10"],
              ["BBICT", "BBICT2103", "Database Management Systems", "2", "1", "15"],
              ["BBICT", "BBICT2204", "Web Technologies", "2", "2", "15"],
              ["BBICT", "BBICT3105", "Systems Analysis and Design", "3", "1", "15"],
              ["BSc CS", "CSC1101", "Programming Fundamentals", "1", "1", "15"],
              ["BSc CS", "CSC1202", "Object-Oriented Programming", "1", "2", "15"],
              ["BSc CS", "CSC2103", "Data Structures and Algorithms", "2", "1", "15"],
              ["BSc CS", "CSC2204", "Computer Networks", "2", "2", "15"],
              ["BSc CS", "CSC3105", "Operating Systems", "3", "1", "15"],
          ],
          widths=[1.6, 2.0, 6.0, 1.0, 1.6, 1.4], font_size=9.5,
          align_center_cols={0, 1, 3, 4, 5})
    para(doc,
         "Course codes, titles, credit values, years and semesters are those held for the two "
         "programmes and are reproduced here so that the academic structure used by the system "
         "can be checked against the School's own records.", align="justify")

    heading(doc, "Appendix D: Requirements Specification Summary", 2)
    para(doc,
         "The functional requirements below are the ones implemented and verified. Each "
         "identifier is referred to in the test cases of Chapter Six.", align="justify")
    table(doc, "D.1", "Functional requirements and verification",
          ["ID", "Requirement", "Verified by"],
          [
              ["FR-01", "The system shall allow a student to register with name, email, "
               "password, registration number, programme and year of study.", "VT-01, VT-02"],
              ["FR-02", "The system shall enrol a new student automatically in the courses of "
               "the programme up to the year of study.", "IT-01"],
              ["FR-03", "The system shall authenticate users and issue a signed session "
               "cookie valid for seven days.", "VT-03, VT-04, UT-06"],
              ["FR-04", "The system shall restrict every course-scoped read to courses in "
               "which the user is enrolled.", "VT-13, UT-18, IT-02"],
              ["FR-05", "The system shall restrict the administrative area to the "
               "administrator role.", "VT-05, IT-10"],
              ["FR-06", "The system shall accept PDF, DOCX, PPTX, TXT, MD, PNG, JPEG and WEBP "
               "files up to 15 MB and extract their text.", "VT-06, UT-07, UT-08"],
              ["FR-07", "The system shall reject a file from which too little text can be "
               "extracted, with an explanation.", "VT-07, IT-09"],
              ["FR-08", "The system shall split extracted text into overlapping chunks and "
               "index them against a course.", "UT-09, UT-10, IT-02"],
              ["FR-09", "The system shall answer a question from the retrieved passages only, "
               "with numbered citations to the documents used.", "VT-11, VT-13"],
              ["FR-10", "The system shall state when the uploaded material does not cover the "
               "question, rather than answering from general knowledge.", "VT-12"],
              ["FR-11", "The system shall answer from the retrieved passages in offline mode "
               "when no provider is configured.", "IT-09"],
              ["FR-12", "The system shall generate and store a summary of a document on "
               "request.", "VT-09, IT-03"],
              ["FR-13", "The system shall produce an improved version of a document on "
               "request, leaving the original unchanged.", "VT-10"],
              ["FR-14", "The system shall generate between three and ten multiple-choice "
               "questions from a course or document.", "VT-14, UT-17"],
              ["FR-15", "The system shall withhold the correct answers until the attempt has "
               "been submitted, and mark the attempt on the server.", "VT-15"],
              ["FR-16", "The system shall reject an attempt that does not answer every "
               "question.", "UT-16"],
              ["FR-17", "The system shall create a recommendation for every topic a student "
               "answers incorrectly, and close it when the topic is later answered correctly.",
               "VT-16, IT-04, IT-05"],
              ["FR-18", "The system shall schedule the requested number of study sessions "
               "inside the chosen date range.", "VT-17, UT-13, UT-14"],
              ["FR-19", "The system shall record the completion of a study session and reflect "
               "it in the progress figures.", "VT-17, IT-06"],
              ["FR-20", "The system shall allow a student to record an assessment deadline "
               "with a type, course and due date, and to mark it complete.", "VT-18"],
              ["FR-21", "The system shall present score history, per-course performance and "
               "topic mastery derived from the stored attempts.", "VT-16, IT-06"],
              ["FR-22", "The system shall allow an administrator to create, search and filter "
               "accounts, change a role, deactivate or reactivate an account and reset a "
               "password.", "VT-19, IT-07"],
              ["FR-23", "The system shall prevent an administrator from changing their own "
               "role or deactivating their own account.", "D-05 (corrected), IT-07"],
              ["FR-24", "The system shall allow an administrator to maintain programmes and "
               "courses and to replace a student's enrolments.", "VT-20"],
              ["FR-25", "The system shall record authentication, upload, AI and administrative "
               "events in an audit trail with a level and a category.", "UT-20, IT-09"],
              ["FR-26", "The system shall report the AI provider, its connection state and the "
               "model configuration to the administrator.", "IT-09"],
              ["FR-27", "The system shall remove dependent records when a parent record is "
               "deleted, leaving no orphaned rows.", "IT-08"],
              ["FR-28", "The system shall record a student's last sign-in time.", "VT-03"],
          ],
          widths=[1.2, 10.4, 2.8], font_size=9.0)

    table(doc, "D.2", "Non-functional requirements and verification",
          ["ID", "Requirement", "How it was addressed"],
          [
              ["NFR-01", "Security of credentials",
               "Passwords hashed with bcrypt at cost 10 and never returned to the browser; the "
               "session token is signed with HS256 and stored in an HTTP-only, same-site "
               "cookie."],
              ["NFR-02", "Confidentiality of study material",
               "Every course-scoped query passes through one access filter; uploads are listed "
               "by owner; conversations are read by owner."],
              ["NFR-03", "Survivability of AI failure",
               "Provider-independent client with a bounded temperature, retries, and an "
               "extractive offline fallback that records a warning."],
              ["NFR-04", "Data integrity",
               "Primary keys, foreign keys, uniqueness constraints and cascading deletion "
               "enforced by PostgreSQL; JSON payloads validated before storage."],
              ["NFR-05", "Usability",
               "Consistent navigation, single accent colour, summary counters, inline "
               "validation messages naming the failing field, and confirmation of every "
               "destructive action."],
              ["NFR-06", "Accessibility across devices",
               "Responsive layouts verified at 1440 by 900 and at 390 pixels wide."],
              ["NFR-07", "Maintainability",
               "Three-tier separation, a typed codebase that passes its type check, and a "
               "single schema file that generates both client and migration."],
              ["NFR-08", "Auditability",
               "Every authentication, upload, AI and administrative event is written to "
               "SystemEvent with a level and a category, and surfaced on the administrator "
               "overview."],
              ["NFR-09", "Performance of ordinary pages",
               "Indexes on every foreign key and on the filter columns; pages read only the "
               "rows they display."],
              ["NFR-10", "Reproducibility",
               "A single schema file and a single seed script recreate the whole environment "
               "in four commands."],
          ],
          widths=[1.4, 4.6, 8.4], font_size=9.0)
