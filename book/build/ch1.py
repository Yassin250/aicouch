"""Chapter One: Introduction."""

from dochelp import (para, rich, heading, table, figure, bullet,
                     numbered, code_block)


def build(doc):
    heading(doc, "CHAPTER ONE: INTRODUCTION", 1)
    para(doc, "")

    heading(doc, "1.0 Introduction", 2)
    for text in [
        "This chapter introduces the project. It describes the background against which the "
        "AI Study Coach App was conceived, states the problem that the system addresses, and "
        "presents the general and specific objectives. It then defines the scope and the "
        "limitations of the study, justifies the project, identifies the risks that were "
        "anticipated together with the measures taken to manage them, sets out the budget "
        "and the resources that were used, and closes with the project plan schedule.",
        "The system described in this report is an artificial-intelligence-based study "
        "assistant for students of the School of Computing, Informatics and Media Studies "
        "at Mount Kigali University, and it is specifically built for two programmes: the "
        "Bachelor of Business Information and Communication Technology (BBICT) and the "
        "Bachelor of Science in Computer Science. Throughout this report the scope of the "
        "system is confined to those two programmes and to the courses that belong to them.",
    ]:
        para(doc, text, align="justify")

    heading(doc, "1.1 Background of the Study", 2)
    for text in [
        "The School of Computing, Informatics and Media Studies at Mount Kigali University "
        "delivers technically dense programmes. In the BBICT programme students move from "
        "fundamentals of information technology and business information systems into "
        "database management systems, web technologies and systems analysis and design. In "
        "the Bachelor of Science in Computer Science they progress from programming "
        "fundamentals and object-oriented programming into data structures and algorithms, "
        "computer networks and operating systems. Each of these courses carries its own "
        "vocabulary, its own problem-solving conventions and its own body of notes.",
        "The material that a student must master is not held in one place. It arrives as "
        "typed lecture notes, handouts distributed as PDF files, slide decks exported from "
        "presentation software, tutorial sheets, past examination papers and, frequently, "
        "photographs of a notebook taken during a lecture. Revision therefore demands that a "
        "student find, re-read, reorganise and test themselves on material that is scattered "
        "across several files and several formats. Students who fall behind, or who simply "
        "misunderstand one concept in week five, often discover the gap only in the "
        "examination room.",
        "Artificial intelligence has changed what is technically possible in this space. "
        "Large language models can explain a concept in different words, generate practice "
        "questions and summarise long passages. In education these capabilities are usually "
        "described as intelligent tutoring systems, and the research literature on them goes "
        "back several decades. However, the general-purpose AI tools that students now use "
        "were trained on the open internet. They answer confidently from material that the "
        "student was never taught, they cannot show which of the student's own notes an "
        "answer came from, and they may contradict the definition that a lecturer expects to "
        "see in that course. For a student revising for an examination, an answer that "
        "cannot be verified against the course notes is of limited value.",
        "A more dependable design is to constrain the assistant to the student's own "
        "material. In this approach, known as retrieval-augmented generation, the system "
        "first retrieves the passages of course material that are relevant to a question, "
        "and only then asks a language model to explain them, instructing it to cite the "
        "passages it used. The answer is therefore anchored to the notes the student "
        "uploaded, and every claim can be traced back to a document and a section.",
        "The AI Study Coach App applies that approach to the two programmes named above. It "
        "also treats revision as more than question answering: the same indexed material is "
        "used to summarise notes, to improve badly written notes, to generate practice "
        "quizzes that are marked on the server, and to drive a study planner and a progress "
        "view. The system is completed by an administrative module that manages accounts, "
        "programmes, courses and enrolments, and monitors the health of the application.",
        "The project was carried out as the final-year project of the researcher in the "
        "BBICT programme, and the system itself is used with the academic structure of the "
        "School: two programmes, ten courses in the initial data set, and student accounts "
        "that are automatically enrolled in the courses of their programme up to their "
        "current year of study.",
    ]:
        para(doc, text, align="justify")

    heading(doc, "1.2 Problem Statement", 2)
    for text in [
        "Students of the BBICT and Computer Science programmes at Mount Kigali University "
        "prepare for continuous assessment and final examinations using material that is "
        "fragmented across notes, handouts, slide decks and past papers, and they have no "
        "practical way to check whether they have understood a topic until they sit the "
        "test. Existing learning support within the School is largely manual: lecturers "
        "distribute files, students organise their own revision, and feedback on "
        "understanding arrives only after an assessment has been marked.",
        "General-purpose AI chatbots are widely available but unsuitable as a primary study "
        "aid. They answer from sources outside the course, they provide no verifiable "
        "citation to the student's material, they have no knowledge of which programme or "
        "year a student belongs to, and they cannot enforce academic integrity. What is "
        "missing is a system that understands the student's own material, answers only from "
        "that material, cites it, tests the student against it, and organises the resulting "
        "revision into a plan that the student can follow.",
    ]:
        para(doc, text, align="justify")

    heading(doc, "1.3 Objectives", 2)
    heading(doc, "1.3.1 General Objective", 3)
    para(doc,
         "To design and implement an artificial-intelligence-based study coach that supports "
         "students of the BBICT and Computer Science programmes at Mount Kigali University in "
         "understanding, practising and planning their coursework using their own learning "
         "materials.", align="justify")

    heading(doc, "1.3.2 Specific Objectives", 3)
    for text in [
        "To design a secure web application in which students and administrators are "
        "authenticated and where every record a user can reach is limited to the courses in "
        "which that student is enrolled.",
        "To implement a study material management module that accepts PDF, Word, PowerPoint, "
        "plain text and image files, extracts their text, and indexes it for retrieval.",
        "To implement an AI study assistant that answers questions using only the retrieved "
        "passages of the student's own course material and returns a numbered citation for "
        "each document used.",
        "To implement AI-assisted note summarisation and note improvement for uploaded "
        "material.",
        "To implement an automatic quiz generator that produces multiple-choice questions "
        "from course material, marks submitted answers on the server and explains every "
        "answer.",
        "To implement a study planner that schedules revision sessions, records their "
        "completion, and combines them with the student's assessment deadlines.",
        "To implement progress tracking that records quiz score history, per-course "
        "performance and topic mastery, and derives topic-level revision recommendations "
        "from the questions a student answers incorrectly.",
        "To implement an administrative module for account management, programme and course "
        "maintenance, student enrolment, system usage monitoring and audit.",
        "To test the completed system at unit, integration and validation levels and to "
        "document the results.",
    ]:
        numbered(doc, text)

    heading(doc, "1.4 Scope and Limitations of the Study", 2)
    heading(doc, "1.4.1 Scope", 3)
    for text in [
        "The study covers the design, implementation, testing and documentation of a "
        "web-based AI study coach for the School of Computing, Informatics and Media Studies "
        "at Mount Kigali University. Two programmes are in scope: the Bachelor of Business "
        "Information and Communication Technology and the Bachelor of Science in Computer "
        "Science. The system supports two roles, student and administrator, and covers the "
        "activities of registration and sign-in, study material management, AI question "
        "answering, note summarisation and improvement, quiz generation and marking, study "
        "planning, deadline management, progress tracking and administrative maintenance of "
        "the academic structure.",
        "The functional scope of the delivered system is summarised in the module table of "
        "Chapter Six, and every function listed there was implemented and tested; nothing is "
        "documented that the system does not do.",
    ]:
        para(doc, text, align="justify")

    heading(doc, "1.4.2 Limitations", 3)
    for text in [
        "The system is limited to the two programmes named above. Courses offered in other "
        "schools of the University are not represented in the academic structure that the "
        "system ships with, although an administrator can create additional programmes and "
        "courses.",
        "Scanned or photographed documents must contain legible text for the extraction step "
        "to succeed. Image uploads are processed with an optical character recognition "
        "engine, but badly lit or low-resolution photographs may yield insufficient text; "
        "the system rejects such a file with an explanation rather than indexing it.",
        "Vector embeddings, and therefore similarity search in the retrieval layer, require "
        "an AI provider to be configured. Without one the system falls back to lexical "
        "scoring and extractive answers, which are still grounded in the student's material "
        "but do not generate new explanations.",
        "The system does not connect to the Mount Kigali University student records system. "
        "Accounts are created by self-registration with a programme and year of study, or by "
        "an administrator, and enrolments are derived from programme and year rather than "
        "imported from the registry.",
        "The interface is delivered in English only, and the system is designed for the "
        "desktop and mobile web browsers; no native mobile application was produced.",
        "The study is limited to the period of the academic project, and the evaluation "
        "reported in Chapter Six is an evaluation of the system against its own requirements, "
        "not a longitudinal study of learning outcomes.",
    ]:
        bullet(doc, text)

    heading(doc, "1.5 Project Justification", 2)
    for text in [
        "The justification for the project rests on four arguments.",
        "First, it answers a real and recurring difficulty reported by students: the "
        "material is there, but understanding and self-testing are not. A system that reads "
        "the student's own notes and answers questions about them removes a layer of manual "
        "searching and re-reading from revision.",
        "Second, grounding the assistant in the uploaded material, and citing it, addresses "
        "the trust problem that general AI tools present. A student can open the cited "
        "document and confirm the definition. This also supports academic integrity: the "
        "assistant is instructed to explain concepts and not to produce work for submission.",
        "Third, the system converts practice into planning. Because the quiz module marks "
        "answers on the server and records which topic each question tested, an incorrect "
        "answer becomes a topic-level recommendation, and the planner can build a schedule "
        "around that weakness. This closes the loop between assessment and revision, which "
        "manual study rarely does.",
        "Fourth, the project is feasible within the constraints of a final-year project. It "
        "was built with open-source tools and a free tier of an AI provider; it runs on a "
        "single development machine; and it was delivered by one student within the academic "
        "timetable, as shown in the schedule in Section 1.8.",
    ]:
        para(doc, text, align="justify")

    heading(doc, "1.6 Project Risks and Mitigation", 2)
    para(doc,
         "The risks below were identified during planning. Table 1.1 states each risk, its "
         "likely effect on the project, the category of probability, and the measure that was "
         "taken to reduce or manage it.", align="justify")
    table(doc, "1.1", "Project risks and mitigation measures",
          ["Risk", "Likelihood", "Effect", "Mitigation measure"],
          [
              ["Loss of source code or database through hardware failure",
               "Medium", "High",
               "A Git repository was maintained for the whole project with regular commits; "
               "the database schema is defined in a single migration file that can recreate "
               "the database from scratch."],
              ["AI provider unavailable, rate limited or too slow during the demonstration",
               "Medium", "High",
               "The AI layer is provider-independent and includes an offline mode that "
               "answers from the retrieved material without any API key, so every "
               "demonstration path remains usable."],
              ["Inaccurate or misleading AI answers",
               "Medium", "High",
               "Answers are restricted to retrieved passages of the student's own material, "
               "citations are attached, and the assistant is instructed to state when the "
               "material does not cover the question instead of inventing an answer."],
              ["Scope creep: adding unrelated features late in the project",
               "High", "Medium",
               "A signed-off list of specific objectives was fixed after the requirements "
               "review; later ideas were recorded as recommendations in Chapter Seven "
               "instead of being implemented."],
              ["Poor quality of extracted text from scanned handouts",
               "Medium", "Medium",
               "Uploads that produce fewer than eighty characters of text are rejected with "
               "an explanation, and the failure is logged so that the administrator can see "
               "it."],
              ["Time lost to learning three unfamiliar technologies at once",
               "Medium", "Medium",
               "The Waterfall schedule allocated a separate implementation phase to each "
               "tier, and a minimal vertical slice was completed first before breadth was "
               "added."],
              ["Data loss when the demonstration database is re-seeded",
               "Low", "Low",
               "A repeatable seed script rebuilds the academic structure, demo accounts, "
               "materials, quizzes and history in one command."],
              ["Weak internet connection in the laboratory",
               "High", "Low",
               "All dependencies are installed locally, the application runs on the "
               "university machine, and no external service is required at run time."],
          ],
          widths=[3.0, 1.2, 1.0, 6.0], font_size=9.5, align_center_cols={1, 2})

    heading(doc, "1.7 Budget and Resources", 2)
    for text in [
        "The budget of the project is the sum of the money actually spent to design, build, "
        "test and present the AI Study Coach App. It covers the equipment used for "
        "development, the internet access consumed during development, the cloud hosting of "
        "the application, the printing of the report and the transport incurred in moving "
        "between the campus and the places where the work was carried out. The software "
        "stack itself cost nothing: PostgreSQL, Node.js, Next.js, React, Prisma and the "
        "testing libraries are all open source, and the AI provider was used on its free "
        "tier.",
        "Table 1.2 presents the budget in the standard form, with the quantity, the unit "
        "price in Rwandan francs and the resulting total for each line. The final row is the "
        "total project cost.",
    ]:
        para(doc, text, align="justify")

    table(doc, "1.2", "Budget and resources",
          ["Description", "Quantity", "Unit Price (RWF)", "Total Price (RWF)"],
          [
              ["Computer", "1", "350,000", "350,000"],
              ["Internet bundle", "3 months", "10,000", "30,000"],
              ["Cloud hosting", "3 months", "50,000", "50,000"],
              ["Printing", "1", "10,000", "10,000"],
              ["Transport", "1", "15,000", "15,000"],
              ["Miscellaneous", "—", "360,000", "360,000"],
              ["Total", "", "", "815,000"],
          ],
          widths=[5.4, 2.6, 3.2, 3.2], font_size=10.5,
          align_center_cols={1, 2, 3})

    para(doc,
         "The computer is the single largest item and the platform on which the whole project "
         "was carried out: development, the PostgreSQL server, testing and the demonstration "
         "all run on it. The internet bundle covers three months of connectivity, which is "
         "what the development and testing period required, including the downloading of "
         "dependencies and the calls made to the AI provider while live answers were being "
         "tested. Cloud hosting covers three months of hosting the application. Printing "
         "covers the production of the report, and transport covers movement between the "
         "campus and the locations used for supervision and testing. The miscellaneous line "
         "absorbs the small, individually immaterial expenses that a project of this length "
         "always incurs, such as data top-ups, stationery and consumables.",
         align="justify")
    para(doc,
         "The total cost of the project was therefore 815,000 Rwandan francs, of which "
         "485,000 francs is the directly itemised equipment and services and 360,000 francs "
         "is the miscellaneous allowance. Apart from the computer, no item required a "
         "special purchase for the project: the software is free and open source and the AI "
         "provider was used within its free quota.",
         align="justify")

    para(doc, "The non-monetary resources used by the project are recorded in Table 1.3.",
         align="justify")
    table(doc, "1.3", "Non-monetary resources used by the project",
          ["Resource", "Type", "Use in the project"],
          [
              ["PostgreSQL 17, Node.js, Next.js, React, Prisma, Tailwind CSS",
               "Software (open source, no licence cost)",
               "The database, runtime, framework, interface library, data access layer and "
               "styling of the delivered system"],
              ["Google Gemini API (free tier)",
               "Cloud service",
               "Text generation and embeddings during development and testing; the system also "
               "runs without it in offline mode"],
              ["Playwright, ESLint, TypeScript compiler",
               "Testing and quality tools (open source)",
               "Browser-driven validation testing and screenshot capture; static analysis and "
               "type checking"],
              ["Git repository",
               "Version control",
               "History of the source code throughout the project"],
              ["Student researcher's time",
               "Human resource",
               "All analysis, design, implementation, testing and documentation, over the "
               "schedule in Section 1.8"],
              ["Supervisor's academic guidance",
               "Human resource",
               "Scope control, review of the models and of the documentation, provided by the "
               "School of Computing, Informatics and Media Studies"],
              ["Lecturers' and fellow students' time",
               "Human resource",
               "The interviews and the usability walkthrough reported in Section 3.1.1"],
          ],
          widths=[4.4, 3.6, 6.4], font_size=9.5)

    heading(doc, "1.8 Project Plan Schedule", 2)
    para(doc,
         "The project followed the Waterfall schedule presented in Table 1.4 and shown "
         "graphically in Figure 1.1. Each phase produced a deliverable that was reviewed "
         "before the next phase began: the requirements document before the design, the "
         "design before implementation, and a working build before testing. The schedule was "
         "prepared at the start of the project and the bar lengths reflect the planned "
         "duration of each activity rather than the actual effort recorded afterwards.",
         align="justify")
    table(doc, "1.4", "Project plan schedule",
          ["Phase", "Activity", "Deliverable"],
          [
              ["1", "Project initiation and topic approval",
               "Approved project topic and proposal"],
              ["2", "Literature review and requirements gathering",
               "Chapter Two and the requirements specification"],
              ["3", "System analysis and modelling",
               "Context diagram, data flow diagrams, use cases, activity diagram, ERD"],
              ["4", "System design",
               "Input, output and database design with interface specifications"],
              ["5", "Implementation",
               "Working three-tier application with the AI, quiz, planner and administrative "
               "modules"],
              ["6", "Testing",
               "Unit, integration and validation test records with defects and corrections"],
              ["7", "Documentation and submission",
               "This project report, submitted on 27 November 2026"],
          ],
          widths=[1.0, 3.6, 6.0], font_size=9.5, align_center_cols={0})
    figure(doc, "fig-1-1-gantt.png", "1.1",
           "Project plan schedule (Gantt chart)", width_cm=14.4,
           source="Source: project planning document prepared at the start of the study.")
    para(doc,
         "As the chart shows, the phases overlap slightly at their boundaries. Testing, for "
         "example, begins while implementation of the final module is still finishing, and "
         "documentation runs in parallel with testing so that test evidence can be recorded "
         "as it is produced. This overlap is deliberate and is the practice recommended for "
         "a one-developer project, where a strictly sequential hand-over between phases would "
         "leave the researcher idle at the end of each phase.", align="justify")
