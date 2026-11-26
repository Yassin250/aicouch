"""Chapter Three: Methodology."""

from dochelp import (
    para,
    rich,
    heading,
    page_break,
    table,
    figure,
    bullet,
    numbered,
    create_waterfall_diagram,
)


def build(doc):
    page_break(doc)
    heading(doc, "CHAPTER THREE: METHODOLOGY", 1)
    para(doc, "")

    heading(doc, "3.0 Introduction", 2)
    for text in [
        "This chapter describes how the project was carried out. It explains the data "
        "collection procedures, both primary and secondary, and the software development "
        "life cycle that governed the work, namely the Waterfall model. It then states the "
        "software and hardware requirements of the system. The chapter is written so that "
        "the process described here can be repeated, and so that each activity in Chapters "
        "Four, Five and Six can be traced back to the method that produced it.",
    ]:
        para(doc, text, align="justify")

    heading(doc, "3.1 Data Collection and Procedures", 2)
    para(doc,
         "Two kinds of data were required. The first was information about how students of "
         "the BBICT and Computer Science programmes actually study, what material they work "
         "from and where they struggle. The second was information about the domain of the "
         "system: the programmes, the courses, their codes, their credit values, their "
         "semesters and the topics they cover. The first was collected as primary data; the "
         "second came from documentary sources. No questionnaire survey was administered and "
         "no statistical sample was drawn, and this report therefore quotes no percentages "
         "or frequencies from respondents.", align="justify")

    heading(doc, "3.1.1 Primary Data", 3)
    para(doc,
         "Primary data were collected directly by the researcher through three instruments: "
         "semi-structured interviews, a review of the actual study files that students use, "
         "and hands-on use of the platforms and tools that students already rely on. Table "
         "3.1 records each instrument, who took part and what it contributed to the "
         "requirements.", align="justify")
    table(doc, "3.1", "Primary data collection instruments and participants",
          ["Instrument", "Participants", "What it contributed"],
          [
              ["Semi-structured interviews",
               "Student colleagues in the BBICT and Computer Science programmes",
               "The three recurring difficulties that define the problem statement: "
               "fragmented material, no self-testing, and unstructured planning. It also "
               "confirmed that students already use general AI tools and do not trust "
               "answers they cannot check."],
              ["Document and file review",
               "The researcher's own course files and files shared by colleagues",
               "The formats the system had to accept (PDF, DOCX, PPTX, TXT and photographs "
               "of notes), the typical size of a set of lecture notes, and the way that "
               "topics are labelled in course documents."],
              ["Direct observation of study practice",
               "Undergraduate students revising for continuous assessment",
               "The sequence of actions a student performs when revising, which informed the "
               "dashboard layout, the ordering of the navigation and the decision to put "
               "“Ask the coach” within reach of every screen."],
              ["Expert review with the supervisor",
               "Mr. Mussa, project supervisor",
               "Scope control, the choice of development model, the structure of the "
               "documentation and the academic presentation of the report."],
              ["Usability walkthrough",
               "Student colleagues and the administrator account",
               "Interface defects and missing feedback messages, which were corrected before "
               "the validation tests recorded in Chapter Six."],
          ],
          widths=[2.6, 3.2, 8.6], font_size=9.5)
    para(doc,
         "The interviews were unstructured in the statistical sense: they were conversations "
         "with a small number of fellow students, used to establish the shape of the problem, "
         "not to estimate its size. The report is careful throughout to describe what the "
         "students said, rather than to present numbers that were never measured.",
         align="justify")

    heading(doc, "3.1.2 Secondary Data", 3)
    para(doc,
         "Secondary data were obtained from published books and papers, from official "
         "technology documentation and from the academic regulations of the University, as "
         "summarised in Table 3.2. Every source listed here appears in the references.",
         align="justify")
    table(doc, "3.2", "Secondary data sources consulted",
          ["Source", "Used for"],
          [
              ["Textbooks on database systems and software engineering "
               "(Elmasri and Navathe, 2016; Connolly and Begg, 2015; Sommerville, 2016; "
               "Pressman and Maxim, 2020)",
               "The relational model, normalisation, entity-relationship modelling, the "
               "software development life cycle and the Waterfall phases."],
              ["Texts on artificial intelligence and natural language processing "
               "(Russell and Norvig, 2021; Jurafsky and Martin, 2023)",
               "Definitions of artificial intelligence, machine learning, natural language "
               "processing, intelligent tutoring systems and text retrieval."],
              ["Papers introducing retrieval-augmented generation and the transformer "
               "(Lewis et al., 2020; Vaswani et al., 2017; Brown et al., 2020)",
               "The architecture of the AI study coach and its grounding and citation "
               "behaviour."],
              ["Literature on intelligent tutoring (Wenger, 1987; Nwana, 1990; VanLehn, 2011)",
               "The comparison of existing learning support approaches in Chapter Two."],
              ["Official documentation for Next.js, React, Prisma, PostgreSQL and the "
               "Google Gemini API",
               "The correct use of the frameworks and services in the implementation, "
               "recorded in Chapter Six."],
              ["Mount Kigali University programme and course information for the School of "
               "Computing, Informatics and Media Studies",
               "The two programmes, the course codes, titles, credit values, years of study "
               "and semesters used in the seed data and throughout the report."],
          ],
          widths=[5.0, 9.4], font_size=9.5)

    heading(doc, "3.2 System Development Life Cycle", 2)
    para(doc,
         "A software development life cycle is the framework of phases through which a "
         "software product is planned, built, tested and delivered. Several models exist, "
         "among them the Waterfall model, the iterative and incremental models, the spiral "
         "model and the agile family of methods (Sommerville, 2016; Pressman and Maxim, "
         "2020). The model selected for this project was the Waterfall model, and the "
         "reasons for that choice are set out below.", align="justify")

    heading(doc, "3.2.1 Waterfall Model", 3)
    para(doc,
         "The Waterfall model arranges the life cycle as a sequence of phases, each of which "
         "is completed and reviewed before the next begins: requirements analysis, system "
         "design, implementation, testing, deployment and maintenance. Because the output of "
         "each phase is a document that the next phase consumes, the model is documentation-"
         "driven and easy to audit. It suits projects in which the requirements are "
         "understood and stable at the start, and in which a single person or a small team "
         "carries the work through.", align="justify")
    para(doc,
         "The model was appropriate for this project for three reasons. First, the "
         "requirements were fixed early: the specific objectives in Section 1.3.2 were agreed "
         "with the supervisor after the interviews and the literature review, and did not "
         "change afterwards. Second, the project is a final-year academic deliverable with a "
         "fixed submission date, so the phases had to map onto a fixed schedule rather than "
         "onto a series of open-ended iterations. Third, the model produces, as a by-product "
         "of its normal operation, exactly the artefacts that this report must contain: a "
         "requirements statement, a set of models, a design, an implementation and test "
         "records.", align="justify")
    para(doc,
         "Figure 3.1 shows the ordered phases of the Waterfall model and the principal "
         "deliverable produced by each phase. Where a "
         "defect in the design was discovered during implementation, the design was revised "
         "and the revision was recorded, and the testing phase began slightly before the "
         "final module was complete. This limited feedback is normal in practice and does not "
         "change the fact that the project as a whole was planned, resourced and delivered "
         "sequentially, as the schedule in Section 1.8 shows.", align="justify")
    figure(
        doc,
        create_waterfall_diagram(),
        "3.1",
        "Waterfall development phases and their principal deliverables",
        width_cm=14.6,
        max_height_cm=21.5,
    )

    heading(doc, "3.3 System Requirements", 2)
    para(doc,
         "The requirements below describe the environment in which the delivered system runs. "
         "They are stated as minimums that were sufficient during development, testing and "
         "demonstration, not as recommendations for large-scale deployment.", align="justify")

    heading(doc, "3.3.1 Software Requirements", 3)
    table(doc, "3.3", "Software requirements",
          ["Requirement", "Version used", "Purpose"],
          [
              ["Operating system", "Windows 11 (the system also runs on Linux and macOS)",
               "Host operating system for development and demonstration"],
              ["Node.js", "20 LTS or later", "JavaScript runtime for the application server"],
              ["Next.js", "16.4.3 (App Router)", "Server-rendered pages and API route handlers"],
              ["React", "19.3.0", "User interface components"],
              ["TypeScript", "5.x", "Static typing of the application code"],
              ["Tailwind CSS", "4.x", "Styling of the interface"],
              ["PostgreSQL", "17", "Relational database management system, database "
               "name “Study-coach”"],
              ["Prisma ORM", "6.19.3", "Schema definition, typed database client and "
               "migration"],
              ["bcryptjs", "3.x", "Password hashing"],
              ["jose", "6.x", "Signing and verification of the session token"],
              ["unpdf", "1.9.1", "Extraction of text from PDF files"],
              ["JSZip", "3.10.2", "Reading of DOCX and PPTX package contents"],
              ["tesseract.js", "7.x", "Optical character recognition for image uploads"],
              ["Zod", "4.6.7", "Validation of every request body and form field"],
              ["react-markdown and remark-gfm", "10.x and 4.x",
               "Rendering of AI answers as formatted text"],
              ["Playwright", "1.64.1", "Automated capture of interface screenshots and "
               "end-to-end interaction during testing"],
              ["Google Gemini API (or another supported provider)", "gemini-3.5-flash chat "
               "model and gemini-embedding-2 embedding model",
               "Text generation and embeddings; optional, the system runs in offline mode "
               "without it"],
              ["Web browser", "Current Chrome, Edge, Firefox or Safari",
               "Client for the student and administrator interfaces"],
          ],
          widths=[3.6, 3.6, 7.2], font_size=9.5)
    para(doc,
         "All of the libraries listed above are open source and are installed from the "
         "project's package manifest, with the exception of the AI provider, which is "
         "optional and is reached over HTTPS when configured.", align="justify")

    heading(doc, "3.3.2 Hardware Requirements", 3)
    table(doc, "3.4", "Hardware requirements",
          ["Component", "Minimum", "Used during this project"],
          [
              ["Processor", "Dual-core 2.0 GHz", "Intel Core i5 (quad-core)"],
              ["Memory", "4 GB RAM", "8 GB RAM"],
              ["Storage", "10 GB free space for the runtime, dependencies, database and "
               "uploaded files", "512 GB solid-state drive"],
              ["Display", "1366 × 768", "1920 × 1080"],
              ["Network", "Required only for dependency installation and for live AI; not "
               "required at run time in offline mode", "Campus network and mobile "
               "broadband"],
              ["Server", "Any machine able to run Node.js and PostgreSQL; a single laptop "
               "is sufficient for demonstration", "The development laptop described above"],
              ["Client", "Any device with a current web browser; the interface is responsive "
               "down to a 390-pixel-wide phone screen", "Laptop and Android mobile phone"],
          ],
          widths=[2.4, 6.4, 5.6], font_size=9.5)

    heading(doc, "3.4 Development Procedure", 2)
    para(doc,
         "For completeness, the practical procedure that was followed to bring the system up "
         "is recorded below. It is also the procedure that a examiner would follow to "
         "reproduce the environment.", align="justify")
    for text in [
        "The database “Study-coach” was created in PostgreSQL 17 and its connection string "
        "and a session secret were placed in an environment file.",
        "The application dependencies were installed from the package manifest, and the "
        "Prisma client was generated from the schema.",
        "The schema was applied to the database, creating the sixteen tables, their keys, "
        "indexes and relationships.",
        "The seed script was executed, loading the two programmes, ten courses, the "
        "administrator and student accounts, four sets of lecture notes with their chunks, "
        "three quizzes with questions, three quiz attempts, a study plan with six sessions, "
        "two recommendations, four deadlines and a short audit trail.",
        "The application server was started and the system was exercised from a browser with "
        "a student account and with the administrator account.",
        "Test data was created through the interface, the tests in Chapter Six were executed, "
        "and screenshots were captured with an automated browser script at a fixed viewport "
        "so that the figures in this report are consistent.",
    ]:
        numbered(doc, text)
    para(doc,
         "No step in this procedure modifies the academic records of the University: the "
         "seed data is illustrative and is confined to the project's own database.",
         align="justify")
