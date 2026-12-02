import os
import copy
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.shapes import MSO_SHAPE

TEMPLATE_PATH = r'scratch\template.pptx'
OUTPUT_PATH = r'PQC_Hospital_Management_System_Final_Presentation.pptx'

prs = Presentation(TEMPLATE_PATH)

NAVY = RGBColor(15, 43, 107)      # #0f2b6b
SLATE_DARK = RGBColor(15, 23, 42) # #0f172a
SLATE_GRAY = RGBColor(71, 85, 105) # #475569
EMERALD = RGBColor(5, 150, 105)   # #059669
ROYAL_BLUE = RGBColor(37, 99, 235)# #2563eb
PURPLE = RGBColor(126, 34, 206)   # #7e22ce
WHITE = RGBColor(255, 255, 255)

def style_text_frame(tf):
    tf.word_wrap = True
    tf.margin_left = Inches(0.05)
    tf.margin_right = Inches(0.05)
    tf.margin_top = Inches(0.05)
    tf.margin_bottom = Inches(0.05)

def update_footer(slide, current_num, total_num=18, date_str="25/11/2026"):
    for sh in slide.shapes:
        if sh.has_text_frame:
            for p in sh.text_frame.paragraphs:
                # Update date
                if "25-11-2026" in p.text or "06/10/2026" in p.text or "25/11/2026" in p.text:
                    p.text = date_str
                    p.font.size = Pt(11)
                    p.font.color.rgb = WHITE
                # Update slide number
                elif p.text.strip().isdigit() and int(p.text.strip()) < 50:
                    p.text = str(current_num)
                    p.font.size = Pt(11)
                    p.font.color.rgb = WHITE
                elif "International Institute of Information Technology" in p.text:
                    p.font.size = Pt(11)
                    p.font.color.rgb = WHITE

def set_slide_title(slide, title_text):
    for sh in slide.shapes:
        if sh.has_text_frame:
            # Check if title shape
            if "Title" in sh.name or sh.top < Inches(1.2):
                tf = sh.text_frame
                tf.text = title_text
                p = tf.paragraphs[0]
                p.font.bold = True
                p.font.size = Pt(36)
                p.font.color.rgb = NAVY
                p.font.name = "Segoe UI"
                return sh
    return None

def clear_content_placeholders(slide):
    shapes_to_keep = []
    # keep title, footer elements, logo
    for sh in list(slide.shapes):
        if "Title" in sh.name or "Footer" in sh.name or "Date" in sh.name or "Slide Number" in sh.name:
            continue
        if sh.top > Inches(6.0): # footer bar area
            continue
        # Also keep slide 1 logo and elements if on slide 1
        # Remove old text boxes and old pictures that we will replace
        # slide.shapes._spTree.remove(sh._element)

print("Script framework ready...")
