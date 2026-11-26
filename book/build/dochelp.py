"""Shared helpers for building the AI Study Coach project book with python-docx."""

from docx import Document
from docx.shared import Pt, Cm, RGBColor, Emu
from docx.enum.text import (
    WD_ALIGN_PARAGRAPH,
    WD_BREAK,
    WD_TAB_ALIGNMENT,
    WD_TAB_LEADER,
)
from docx.enum.section import WD_SECTION
from docx.enum.style import WD_STYLE_TYPE
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement
from PIL import Image, ImageDraw, ImageFont
import os

BODY_FONT = "Times New Roman"
HEAD_FONT = "Arial"
MONO_FONT = "Consolas"

BOOK = "D:/campany/Coach/book"
IMGDIR = os.path.join(BOOK, "bookimg")
FIGDIR = os.path.join(BOOK, "figures")

# Collected for the list of figures / tables
FIGURES = []   # (number, caption)
TABLES = []    # (number, caption)


# --------------------------------------------------------------------------
# low level helpers
# --------------------------------------------------------------------------

def _set_run_font(run, name=BODY_FONT, size=None, bold=None, italic=None, color=None):
    run.font.name = name
    rpr = run._element.get_or_add_rPr()
    rfonts = rpr.find(qn("w:rFonts"))
    if rfonts is None:
        rfonts = OxmlElement("w:rFonts")
        rpr.append(rfonts)
    for attr in ("w:ascii", "w:hAnsi", "w:cs", "w:eastAsia"):
        rfonts.set(qn(attr), name)
    if size is not None:
        run.font.size = Pt(size)
    if bold is not None:
        run.bold = bold
    if italic is not None:
        run.italic = italic
    if color is not None:
        run.font.color.rgb = RGBColor(*color)


def add_field(paragraph, instr, placeholder="1"):
    """Insert a Word field (PAGE, NUMPAGES, TOC...)."""
    run = paragraph.add_run()
    fld_begin = OxmlElement("w:fldChar")
    fld_begin.set(qn("w:fldCharType"), "begin")
    instr_text = OxmlElement("w:instrText")
    instr_text.set(qn("xml:space"), "preserve")
    instr_text.text = instr
    fld_sep = OxmlElement("w:fldChar")
    fld_sep.set(qn("w:fldCharType"), "separate")
    txt = OxmlElement("w:t")
    txt.text = placeholder
    fld_end = OxmlElement("w:fldChar")
    fld_end.set(qn("w:fldCharType"), "end")
    run._element.append(fld_begin)
    run._element.append(instr_text)
    run._element.append(fld_sep)
    run._element.append(txt)
    run._element.append(fld_end)
    return run


def add_toc_field(paragraph, levels="1-3"):
    return add_word_field(
        paragraph,
        f'TOC \\o "{levels}" \\h \\z \\u',
        "Update this field in Word to display the contents and page numbers.",
    )


def add_list_field(paragraph, caption_style):
    return add_word_field(
        paragraph,
        f'TOC \\h \\z \\t "{caption_style},1"',
        "Update this field in Word to display entries and page numbers.",
    )


def add_word_field(paragraph, instruction, placeholder):
    run = paragraph.add_run()
    fld_begin = OxmlElement("w:fldChar")
    fld_begin.set(qn("w:fldCharType"), "begin")
    instr_text = OxmlElement("w:instrText")
    instr_text.set(qn("xml:space"), "preserve")
    instr_text.text = instruction
    fld_sep = OxmlElement("w:fldChar")
    fld_sep.set(qn("w:fldCharType"), "separate")
    result = OxmlElement("w:t")
    result.text = placeholder
    fld_end = OxmlElement("w:fldChar")
    fld_end.set(qn("w:fldCharType"), "end")
    run._element.append(fld_begin)
    run._element.append(instr_text)
    run._element.append(fld_sep)
    run._element.append(result)
    run._element.append(fld_end)
    return run


def set_cell_background(cell, hex_color):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), hex_color)
    tc_pr.append(shd)


def set_table_borders(table, size=4, color="000000"):
    tbl = table._tbl
    tbl_pr = tbl.tblPr
    borders = OxmlElement("w:tblBorders")
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        el = OxmlElement(f"w:{edge}")
        el.set(qn("w:val"), "single")
        el.set(qn("w:sz"), str(size))
        el.set(qn("w:space"), "0")
        el.set(qn("w:color"), color)
        borders.append(el)
    tbl_pr.append(borders)


def keep_with_next(paragraph):
    paragraph.paragraph_format.keep_with_next = True


# --------------------------------------------------------------------------
# document level helpers
# --------------------------------------------------------------------------

def new_document():
    doc = Document()

    # base style
    style = doc.styles["Normal"]
    style.font.name = BODY_FONT
    style.font.size = Pt(12)
    style.element.rPr.rFonts.set(qn("w:eastAsia"), BODY_FONT)
    pf = style.paragraph_format
    pf.space_after = Pt(8)
    pf.line_spacing = 1.5

    # page setup A4 with university margins
    for section in doc.sections:
        section.page_height = Cm(29.7)
        section.page_width = Cm(21.0)
        section.top_margin = Cm(2.5)
        section.bottom_margin = Cm(2.5)
        section.left_margin = Cm(3.8)
        section.right_margin = Cm(2.5)
        section.header_distance = Cm(1.25)
        section.footer_distance = Cm(1.25)

    # heading styles
    for name, size, bold, before, after in (
        ("Heading 1", 16, True, 18, 10),
        ("Heading 2", 14, True, 14, 8),
        ("Heading 3", 12.5, True, 12, 6),
        ("Heading 4", 12, True, 10, 4),
    ):
        st = doc.styles[name]
        st.font.name = HEAD_FONT
        st.font.size = Pt(size)
        st.font.bold = bold
        st.font.color.rgb = RGBColor(0, 0, 0)
        st.element.rPr.rFonts.set(qn("w:eastAsia"), HEAD_FONT)
        st.paragraph_format.space_before = Pt(before)
        st.paragraph_format.space_after = Pt(after)
        st.paragraph_format.line_spacing = 1.15
        st.paragraph_format.keep_with_next = True

    usable_width_cm = 21.0 - 3.8 - 2.5
    for name, indent_cm in (("TOC 1", 0), ("TOC 2", 0.5), ("TOC 3", 1.0)):
        try:
            toc_style = doc.styles[name]
        except KeyError:
            toc_style = doc.styles.add_style(name, WD_STYLE_TYPE.PARAGRAPH)
        toc_style._element.attrib.pop(qn("w:customStyle"), None)
        toc_style.base_style = style
        toc_style.font.name = BODY_FONT
        toc_style.font.size = Pt(11)
        toc_style.paragraph_format.left_indent = Cm(indent_cm)
        toc_style.paragraph_format.space_before = Pt(0)
        toc_style.paragraph_format.space_after = Pt(2)
        toc_style.paragraph_format.line_spacing = 1.15
        toc_style.paragraph_format.tab_stops.add_tab_stop(
            Cm(usable_width_cm - indent_cm),
            WD_TAB_ALIGNMENT.RIGHT,
            WD_TAB_LEADER.DOTS,
        )

    for name in ("Figure Caption", "Table Caption"):
        caption_style = doc.styles.add_style(name, WD_STYLE_TYPE.PARAGRAPH)
        caption_style.base_style = style
        caption_style.font.name = BODY_FONT
        caption_style.font.size = Pt(11)
        caption_style.paragraph_format.line_spacing = 1.15
        caption_style.paragraph_format.space_after = Pt(8)
    doc.styles["Table Caption"].paragraph_format.keep_with_next = True

    settings = doc.settings._element
    update_fields = settings.find(qn("w:updateFields"))
    if update_fields is None:
        update_fields = OxmlElement("w:updateFields")
        settings.append(update_fields)
    update_fields.set(qn("w:val"), "true")

    return doc


def page_break(doc):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(0)
    p.add_run().add_break(WD_BREAK.PAGE)


def para(doc, text="", size=12, bold=False, italic=False, align=None,
         space_after=8, space_before=0, spacing=1.5, indent=None, font=BODY_FONT,
         first_line=None):
    p = doc.add_paragraph()
    pf = p.paragraph_format
    pf.space_after = Pt(space_after)
    pf.space_before = Pt(space_before)
    pf.line_spacing = spacing
    if not text:
        pf.space_after = Pt(0)
        pf.space_before = Pt(0)
        pf.line_spacing = 1.0
    if indent is not None:
        pf.left_indent = Cm(indent)
    if first_line is not None:
        pf.first_line_indent = Cm(first_line)
    if align == "center":
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    elif align == "right":
        p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    elif align == "justify":
        p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    if text:
        run = p.add_run(text)
        _set_run_font(run, font, size, bold, italic, (0, 0, 0) if False else None)
    return p


def rich(doc, parts, size=12, align="justify", spacing=1.5, space_after=8,
         indent=None, first_line=None, space_before=0):
    """parts: list of (text, bold, italic) or plain strings."""
    p = doc.add_paragraph()
    pf = p.paragraph_format
    pf.space_after = Pt(space_after)
    pf.space_before = Pt(space_before)
    pf.line_spacing = spacing
    if indent is not None:
        pf.left_indent = Cm(indent)
    if first_line is not None:
        pf.first_line_indent = Cm(first_line)
    if align == "justify":
        p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    elif align == "center":
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    elif align == "left":
        p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    for part in parts:
        if isinstance(part, str):
            run = p.add_run(part)
            _set_run_font(run, BODY_FONT, size)
        else:
            text = part[0]
            bold = part[1] if len(part) > 1 else False
            italic = part[2] if len(part) > 2 else False
            run = p.add_run(text)
            _set_run_font(run, BODY_FONT, size, bold, italic)
    return p


def bullet(doc, text, level=0, size=12):
    p = doc.add_paragraph(style="List Bullet")
    pf = p.paragraph_format
    pf.left_indent = Cm(1.0 + 0.7 * level)
    pf.first_line_indent = Cm(-0.5)
    pf.space_after = Pt(6)
    pf.line_spacing = 1.4
    run = p.add_run(text)
    _set_run_font(run, BODY_FONT, size)
    return p


def numbered(doc, text, size=12):
    p = doc.add_paragraph(style="List Number")
    pf = p.paragraph_format
    pf.left_indent = Cm(1.0)
    pf.first_line_indent = Cm(-0.5)
    pf.space_after = Pt(6)
    pf.line_spacing = 1.4
    run = p.add_run(text)
    _set_run_font(run, BODY_FONT, size)
    return p


def heading(doc, text, level=1):
    h = doc.add_heading(level=level)
    run = h.add_run(text)
    _set_run_font(run, HEAD_FONT,
                  {1: 16, 2: 14, 3: 12.5, 4: 12}.get(level, 12), True, False)
    return h


def figure(doc, filename, number, caption, width_cm=15.4, source=None,
           max_height_cm=20.0):
    """Insert a picture with a numbered caption underneath."""
    path = filename if os.path.isabs(filename) else os.path.join(IMGDIR, filename)
    if not os.path.exists(path):
        path = os.path.join(FIGDIR, filename)
    width_cm = min(width_cm, 14.6)
    w, h = Image.open(path).size
    width = Cm(width_cm)
    height_cm = width_cm * h / w
    if height_cm > max_height_cm:
        width_cm = max_height_cm * w / h
        width = Cm(width_cm)

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(4)
    p.paragraph_format.space_after = Pt(2)
    p.paragraph_format.keep_with_next = True
    p.paragraph_format.line_spacing = 1.0
    p.add_run().add_picture(path, width=width)

    c = doc.add_paragraph()
    c.style = doc.styles["Figure Caption"]
    c.alignment = WD_ALIGN_PARAGRAPH.CENTER
    c.paragraph_format.space_after = Pt(6)
    c.paragraph_format.line_spacing = 1.0
    run = c.add_run(f"Figure {number}: {caption}")
    _set_run_font(run, BODY_FONT, 12, True)
    if source:
        c2 = doc.add_paragraph()
        c2.alignment = WD_ALIGN_PARAGRAPH.CENTER
        c2.paragraph_format.space_after = Pt(6)
        c2.paragraph_format.line_spacing = 1.0
        r2 = c2.add_run(source)
        _set_run_font(r2, BODY_FONT, 11, False, True)

    FIGURES.append((number, caption))
    return c


def create_waterfall_diagram():
    os.makedirs(FIGDIR, exist_ok=True)
    path = os.path.join(FIGDIR, "fig-3-1-waterfall.png")
    image = Image.new("RGB", (1800, 2050), "white")
    draw = ImageDraw.Draw(image)
    title_font = ImageFont.truetype(r"C:\Windows\Fonts\arialbd.ttf", 31)
    detail_font = ImageFont.truetype(r"C:\Windows\Fonts\arial.ttf", 25)
    deliverable_font = ImageFont.truetype(r"C:\Windows\Fonts\arial.ttf", 23)
    deliverable_bold = ImageFont.truetype(r"C:\Windows\Fonts\arialbd.ttf", 23)

    stages = [
        (
            "1. Requirements analysis",
            "Interview students and review course files and existing support",
            "Problem statement, objectives and requirements",
        ),
        (
            "2. System design",
            "Model users, data, processes, system boundaries and interfaces",
            "Context, DFD, use-case, ER and interface designs",
        ),
        (
            "3. Implementation",
            "Build the database, application services and user interface",
            "Working application with demonstration data",
        ),
        (
            "4. Testing",
            "Run unit, integration and browser-based validation tests",
            "Test results and corrected defects",
        ),
        (
            "5. Deployment",
            "Prepare the demonstration environment, screenshots and report",
            "Configured system and submitted project report",
        ),
        (
            "6. Maintenance",
            "Plan continued support, corrections and future improvements",
            "Recommendations for ongoing development",
        ),
    ]
    box_width, box_height, pitch = 860, 220, 340
    first_y = 40

    for index, (stage, activity, output) in enumerate(stages):
        x = 70 + index * 36
        y = first_y + index * pitch
        draw.rounded_rectangle(
            (x, y, x + box_width, y + box_height),
            radius=22,
            fill="#F2F7F4",
            outline="#356B52",
            width=5,
        )
        bounds = draw.textbbox((0, 0), stage, font=title_font)
        text_x = x + (box_width - (bounds[2] - bounds[0])) // 2
        text_y = y + 42 - bounds[1]
        draw.text((text_x, text_y), stage, font=title_font, fill="#233A30")

        activity_words = activity.split()
        activity_lines: list[str] = []
        current = ""
        for word in activity_words:
            candidate = f"{current} {word}".strip()
            if draw.textbbox((0, 0), candidate, font=detail_font)[2] > box_width - 70:
                activity_lines.append(current)
                current = word
            else:
                current = candidate
        if current:
            activity_lines.append(current)
        for line_index, line in enumerate(activity_lines):
            bounds = draw.textbbox((0, 0), line, font=detail_font)
            detail_x = x + (box_width - (bounds[2] - bounds[0])) // 2
            draw.text(
                (detail_x, y + 125 + line_index * 34 - bounds[1]),
                line,
                font=detail_font,
                fill="#33423A",
            )

        text_start = x + box_width + 60
        draw.text(
            (text_start, y + 45),
            "Deliverable",
            font=deliverable_bold,
            fill="#356B52",
        )
        words = output.split()
        lines: list[str] = []
        current = ""
        for word in words:
            candidate = f"{current} {word}".strip()
            if (
                draw.textbbox((0, 0), candidate, font=deliverable_font)[2]
                > 1800 - text_start - 45
            ):
                lines.append(current)
                current = word
            else:
                current = candidate
        if current:
            lines.append(current)
        for line_index, line in enumerate(lines):
            draw.text(
                (text_start, y + 82 + line_index * 34),
                line,
                font=deliverable_font,
                fill="#33423A",
            )

        if index < len(stages) - 1:
            center_x = x + box_width // 2
            start_y = y + box_height + 8
            end_y = y + pitch - 12
            draw.line((center_x, start_y, center_x, end_y - 20), fill="#356B52", width=5)
            draw.line((center_x - 12, end_y - 34, center_x, end_y - 18), fill="#356B52", width=5)
            draw.line((center_x + 12, end_y - 34, center_x, end_y - 18), fill="#356B52", width=5)

    image.save(path, dpi=(220, 220))
    return path


def table(doc, number, caption, headers, rows, widths=None, font_size=10,
          align_center_cols=None):
    """Insert a numbered table (caption above, as academic convention)."""
    cap = doc.add_paragraph()
    cap.style = doc.styles["Table Caption"]
    cap.paragraph_format.space_before = Pt(12)
    cap.paragraph_format.space_after = Pt(6)
    cap.paragraph_format.line_spacing = 1.15
    cap.paragraph_format.keep_with_next = True
    run = cap.add_run(f"Table {number}: {caption}")
    _set_run_font(run, BODY_FONT, 12, True)

    t = doc.add_table(rows=1, cols=len(headers))
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.autofit = False
    set_table_borders(t)

    font_size = max(font_size, 11)
    hdr = t.rows[0].cells
    for i, h in enumerate(headers):
        hdr[i].text = ""
        p = hdr[i].paragraphs[0]
        p.paragraph_format.space_after = Pt(4)
        p.paragraph_format.line_spacing = 1.15
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = p.add_run(h)
        _set_run_font(r, BODY_FONT, font_size, True)
        set_cell_background(hdr[i], "E7E7E7")

    for row in rows:
        cells = t.add_row().cells
        for i, value in enumerate(row):
            cells[i].text = ""
            p = cells[i].paragraphs[0]
            p.paragraph_format.space_after = Pt(4)
            p.paragraph_format.line_spacing = 1.15
            if align_center_cols and i in align_center_cols:
                p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            r = p.add_run(str(value))
            _set_run_font(r, BODY_FONT, font_size)

    if widths:
        total = sum(widths)
        usable = 21.0 - 3.8 - 2.5
        for row in t.rows:
            for i, w in enumerate(widths):
                row.cells[i].width = Cm(usable * w / total)

    after = doc.add_paragraph()
    after.paragraph_format.space_after = Pt(8)
    after.paragraph_format.line_spacing = 1.0
    TABLES.append((number, caption))
    return t


def code_block(doc, text, size=10.5):
    p = doc.add_paragraph()
    pf = p.paragraph_format
    pf.left_indent = Cm(0.35)
    pf.right_indent = Cm(0.35)
    pf.space_before = Pt(6)
    pf.space_after = Pt(10)
    pf.line_spacing = 1.0
    p_pr = p._p.get_or_add_pPr()
    borders = OxmlElement("w:pBdr")
    for edge in ("top", "left", "bottom", "right"):
        border = OxmlElement(f"w:{edge}")
        border.set(qn("w:val"), "single")
        border.set(qn("w:sz"), "6")
        border.set(qn("w:space"), "5")
        border.set(qn("w:color"), "AAB7C4")
        borders.append(border)
    p_pr.append(borders)
    shading = OxmlElement("w:shd")
    shading.set(qn("w:val"), "clear")
    shading.set(qn("w:color"), "auto")
    shading.set(qn("w:fill"), "F1F4F7")
    p_pr.append(shading)

    lines = text.split("\n")
    for index, line in enumerate(lines):
        run = p.add_run(line)
        _set_run_font(run, MONO_FONT, size)
        if index < len(lines) - 1:
            run.add_break()
    return p


def add_page_number_footer(section, prefix=""):
    footer = section.footer
    footer.is_linked_to_previous = False
    p = footer.paragraphs[0] if footer.paragraphs else footer.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(0)
    if prefix:
        r = p.add_run(prefix)
        _set_run_font(r, BODY_FONT, 10)
    add_field(p, "PAGE", "1")


def set_page_numbering(section, number_format, start=1):
    sect_pr = section._sectPr
    page_number = sect_pr.find(qn("w:pgNumType"))
    if page_number is None:
        page_number = OxmlElement("w:pgNumType")
        sect_pr.insert_element_before(page_number, "w:cols")
    page_number.set(qn("w:fmt"), number_format)
    page_number.set(qn("w:start"), str(start))
    add_page_number_footer(section)
