import json

with open('scratch/slides_dump.json', 'r', encoding='utf-8') as f:
    slides = json.load(f)

for s in slides:
    print(f"=== SLIDE {s['slide_num']} ===")
    for sh in s['shapes']:
        if 'table' in sh:
            print("  [TABLE]:", sh['table'])
        elif 'text' in sh and sh['text'].strip():
            lines = [line.strip() for line in sh['text'].split('\n') if line.strip()]
            print(f"  [TEXT - {sh['name']}]:", " /// ".join(lines[:3]))
