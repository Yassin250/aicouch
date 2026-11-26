import importlib, sys, os
sys.path.insert(0, os.path.dirname(__file__))

from docx.enum.section import WD_SECTION
import dochelp as H
import frontmatter as FM
import ch1, ch2, ch3, ch4, ch5, ch6, ch7

doc = H.new_document()

# ---------- front matter (roman numerals, no numbering on cover) ----------
FM.cover(doc)
front_matter = doc.add_section(WD_SECTION.NEW_PAGE)
H.set_page_numbering(front_matter, "lowerRoman", 1)
FM.declaration(doc)
H.page_break(doc)
FM.approval(doc)
H.page_break(doc)
FM.acknowledgement(doc)
H.page_break(doc)
FM.abstract(doc)
H.page_break(doc)
FM.toc(doc)
H.page_break(doc)
FM.list_of_tables(doc)
H.page_break(doc)
FM.list_of_figures(doc)
H.page_break(doc)
FM.abbreviations(doc)

# ---------- main body (arabic numerals) ----------
main_body = doc.add_section(WD_SECTION.NEW_PAGE)
H.set_page_numbering(main_body, "decimal", 1)
ch1.build(doc)
ch2.build(doc)
ch3.build(doc)
ch4.build(doc)
ch5.build(doc)
ch6.build(doc)
ch7.build_ch7(doc)
ch7.build_references(doc)
ch7.build_appendices(doc)

out = os.path.join(H.BOOK, "AI_Study_Coach_App_Project_Book.docx")
doc.save(out)
print("saved", out)
print("figures recorded:", len(H.FIGURES), "tables recorded:", len(H.TABLES))
