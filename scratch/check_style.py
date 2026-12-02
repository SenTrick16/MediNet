from pptx import Presentation

prs = Presentation('scratch/template.pptx')
slide = prs.slides[2] # Slide 3 (Introduction)

print("Slide size:", prs.slide_width, prs.slide_height)
for sh in slide.shapes:
    print(f"Shape: {sh.name} (type {sh.shape_type})")
    print(f"  Pos: left={sh.left}, top={sh.top}, w={sh.width}, h={sh.height}")
    if sh.has_text_frame:
        for p in sh.text_frame.paragraphs:
            if p.text.strip():
                font_name = p.font.name if p.font else 'None'
                font_size = p.font.size.pt if (p.font and p.font.size) else 'None'
                color = p.font.color.rgb if (p.font and p.font.color and hasattr(p.font.color, 'rgb')) else 'None'
                print(f"    Paragraph: '{p.text[:40]}' | font={font_name}, size={font_size}, color={color}")
