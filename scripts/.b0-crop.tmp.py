# B0 (scratch): crop book chapter 15's figures from the PDF's vector drawings.
# Caption "Figure 15.N <title>" sits BELOW its drawing; the crop is the union of
# the drawing paths and the text between the previous caption/top and this one.
import json, re, sys
from pathlib import Path
import pymupdf

PDF = "Computer Organization and Architecture 10th - William Stallings (1).pdf"
OUT = Path(sys.argv[1])
OUT.mkdir(parents=True, exist_ok=True)
START, END = 560, 599  # manifest: 1-based printed-page indices used by extract_book.py
HEADER = 52  # points: the running header band at the top of each page

doc = pymupdf.open(PDF)
cap_re = re.compile(r"^Figure\s+15\.(\d+)\s+(\S.*)$")
found = {}
for pno in range(START - 1, min(END, doc.page_count)):
    page = doc[pno]
    blocks = page.get_text("blocks")
    caps = []
    for b in blocks:
        text = b[4].replace(" ", " ").replace("\n", " ").strip()
        m = cap_re.match(text)
        # A caption is short and starts the block; a sentence citing a figure is not.
        if m and len(text) < 140 and not re.search(r"\b(shows|depicts|illustrates|is)\b", text.split(" ", 3)[-1][:40]):
            caps.append((b[1], b[3], int(m.group(1)), text))
    if not caps:
        continue
    drawings = [d["rect"] for d in page.get_drawings() if d["rect"].width > 2 or d["rect"].height > 2]
    caps.sort()
    prev_bottom = page.rect.y0 + HEADER
    for (y0, y1, n, text) in caps:
        if n in found:
            continue
        region = pymupdf.Rect(page.rect.x0, prev_bottom, page.rect.x1, y0)
        parts = [r for r in drawings if r.intersects(region) and r.y0 >= prev_bottom - 2 and r.y1 <= y0 + 2]
        if len(parts) < 3:
            prev_bottom = y1
            continue
        box = pymupdf.Rect(parts[0])
        for r in parts[1:]:
            box |= r
        # Labels inside the drawing are text; include text blocks that sit within it.
        top = box.y0
        paras = []
        for b in blocks:
            br = pymupdf.Rect(b[:4])
            t = b[4].strip()
            short = len(t) < 80
            if br.y1 < page.rect.y0 + HEADER:  # the running header
                continue
            if br.width > 0.55 * page.rect.width and (t.count("\n") >= 1 or len(t) > 60) and not t.startswith("("):
                paras.append(br)
                continue  # a body paragraph, not a label; "(a) ..." is a sub-caption
            # Inside or below the drawing, down to the caption; or a SHORT label
            # just above it (bit widths, "Clock Cycle"), never a body paragraph.
            if br.y1 <= y0 + 1 and br.y0 >= prev_bottom - 2 and (br.y0 >= top - 4 or (short and br.y0 >= top - 48)):
                box |= br
        # A body paragraph overlapping the box's top: start the crop below it.
        for pr in paras:
            if pr.y0 <= box.y0 + 2 and pr.y1 > box.y0 and pr.y1 < box.y0 + 0.4 * box.height:
                box.y0 = pr.y1 + 8  # clear of it after the 6 pt padding
        box = (box + (-6, -6, 6, 6)) & page.rect
        box.y1 = min(box.y1, y0 - 1)  # never the caption itself
        pix = page.get_pixmap(clip=box, dpi=200)
        name = f"fig-15-{n:02d}.png"
        pix.save(OUT / name)
        words = [w[4].replace("­", "").replace("​", "") for w in page.get_text("words", clip=box)]
        found[n] = {"page": pno + 1, "caption": text, "file": name, "paths": len(parts),
                    "size": [pix.width, pix.height], "labels": words}
        prev_bottom = y1

(OUT / "figures.json").write_text(json.dumps(found, indent=1, ensure_ascii=False), encoding="utf8")
print(f"{len(found)} figures cropped:", sorted(found))
for n in []:
    f = found[n]
    print(f"  15.{n:<3} p{f['page']}  {f['paths']:>4} paths  {f['size']}  {f['caption'][:70]}")
