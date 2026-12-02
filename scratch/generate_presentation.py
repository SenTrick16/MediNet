import os
import copy
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.shapes import MSO_SHAPE

TEMPLATE_PATH = r'scratch\template.pptx'
OUTPUT_PATH = r'PQC_Hospital_Management_System_Final_Presentation.pptx'
ARCH_IMG_PATH = r'scratch\system_architecture_diagram.png'
UML_IMG_PATH = r'scratch\uml_sequence_diagram.png'

prs = Presentation(TEMPLATE_PATH)

NAVY = RGBColor(15, 43, 107)         # #0f2b6b
DARK_BLUE = RGBColor(12, 35, 86)     # #0c2356
TEXT_DARK = RGBColor(15, 23, 42)     # #0f172a
SLATE = RGBColor(71, 85, 105)        # #475569
EMERALD = RGBColor(5, 150, 105)      # #059669
ROYAL_BLUE = RGBColor(37, 99, 235)   # #2563eb
PURPLE = RGBColor(126, 34, 206)      # #7e22ce
WHITE = RGBColor(255, 255, 255)
LIGHT_BG = RGBColor(248, 250, 252)   # #f8fafc
BORDER_GRAY = RGBColor(226, 232, 240)

def set_shape_text(shape, title, text_items, font_size=15, bullet=True):
    tf = shape.text_frame
    tf.clear()
    tf.word_wrap = True
    
    first = True
    for item in text_items:
        if first:
            p = tf.paragraphs[0]
            first = False
        else:
            p = tf.add_paragraph()
        
        p.space_after = Pt(8)
        p.space_before = Pt(2)
        
        # Check if item is a tuple: (bold_prefix, normal_text)
        if isinstance(item, tuple):
            prefix, rest = item
            r1 = p.add_run()
            r1.text = prefix + " "
            r1.font.bold = True
            r1.font.size = Pt(font_size)
            r1.font.color.rgb = TEXT_DARK
            r1.font.name = "Segoe UI"
            
            r2 = p.add_run()
            r2.text = rest
            r2.font.bold = False
            r2.font.size = Pt(font_size)
            r2.font.color.rgb = SLATE
            r2.font.name = "Segoe UI"
        else:
            r = p.add_run()
            r.text = item
            r.font.size = Pt(font_size)
            r.font.color.rgb = TEXT_DARK
            r.font.name = "Segoe UI"

def format_table(table, header_bg=DARK_BLUE, alt_bg=RGBColor(241, 245, 249)):
    for col_idx, col in enumerate(table.columns):
        for row_idx, cell in enumerate(table.rows):
            cell.vertical_anchor = MSO_ANCHOR.MIDDLE
            if row_idx == 0:
                cell.fill.solid()
                cell.fill.fore_color.rgb = header_bg
                for p in cell.text_frame.paragraphs:
                    p.alignment = PP_ALIGN.CENTER
                    for run in p.runs:
                        run.font.bold = True
                        run.font.color.rgb = WHITE
                        run.font.size = Pt(13)
                        run.font.name = "Segoe UI"
            else:
                if row_idx % 2 == 1:
                    cell.fill.solid()
                    cell.fill.fore_color.rgb = RGBColor(255, 255, 255)
                else:
                    cell.fill.solid()
                    cell.fill.fore_color.rgb = alt_bg
                for p in cell.text_frame.paragraphs:
                    p.alignment = PP_ALIGN.LEFT
                    for run in p.runs:
                        run.font.size = Pt(11)
                        run.font.name = "Segoe UI"
                        if col_idx == 0:
                            run.font.bold = True
                            run.font.color.rgb = TEXT_DARK
                        elif col_idx == len(table.columns) - 1:
                            run.font.color.rgb = RGBColor(180, 83, 9) if "No" in run.text or "Lacks" in run.text or "Complex" in run.text else EMERALD
                        else:
                            run.font.color.rgb = SLATE

print("Helper functions compiled cleanly.")
