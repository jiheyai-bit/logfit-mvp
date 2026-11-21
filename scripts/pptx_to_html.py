#!/usr/bin/env python3
"""Convert a PPTX deck into one self-contained HTML file (images embedded).

Every slide becomes a 16:9 box; shapes keep their PowerPoint position and size,
and text scales with the slide width, so the page looks like the deck at any size.
Supports text boxes, rectangles/rounded rectangles, pictures, straight lines,
groups and tables. Other shapes fall back to their text.

Usage: python3 scripts/pptx_to_html.py IN.pptx OUT.html [--title "..."]
"""
import base64
import html
import sys

from pptx import Presentation
from pptx.enum.shapes import MSO_SHAPE, MSO_SHAPE_TYPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.util import Emu

EMU_PER_PT = 12700


def color_of(fill_or_font_color):
    try:
        if fill_or_font_color.type is not None and fill_or_font_color.rgb is not None:
            return '#' + str(fill_or_font_color.rgb)
    except (AttributeError, TypeError, ValueError):
        pass
    return None


def shape_fill(shape):
    try:
        fill = shape.fill
        if fill.type == 1:  # solid
            return color_of(fill.fore_color)
    except (AttributeError, TypeError, ValueError):
        pass
    return None


def shape_line(shape):
    try:
        line = shape.line
        if line.fill.type == 1:
            return color_of(line.color), (line.width or Emu(9525)) / EMU_PER_PT
    except (AttributeError, TypeError, ValueError):
        pass
    return None, 0


class Converter:
    def __init__(self, prs):
        self.prs = prs
        self.sw, self.sh = prs.slide_width, prs.slide_height
        self.sw_pt = self.sw / EMU_PER_PT

    def pct_x(self, v):
        return f'{v / self.sw * 100:.4f}%'

    def pct_y(self, v):
        return f'{v / self.sh * 100:.4f}%'

    def size(self, pt):
        # Font size relative to slide width (container query units).
        return f'{pt / self.sw_pt * 100:.4f}cqw'

    def box(self, left, top, width, height):
        return f'left:{self.pct_x(left)};top:{self.pct_y(top)};width:{self.pct_x(width)};height:{self.pct_y(height)};'

    def text_html(self, tf):
        parts = []
        for p in tf.paragraphs:
            align = {PP_ALIGN.CENTER: 'center', PP_ALIGN.RIGHT: 'right', PP_ALIGN.JUSTIFY: 'justify'}.get(p.alignment, 'left')
            after = p.space_after.pt if p.space_after is not None else 0
            runs = []
            para_size = None
            for r in p.runs:
                f = r.font
                pt = f.size.pt if f.size else 18
                para_size = para_size or pt
                style = [f'font-size:{self.size(pt)}']
                if f.bold:
                    style.append('font-weight:700')
                if f.italic:
                    style.append('font-style:italic')
                c = color_of(f.color) if f.color else None
                if c:
                    style.append(f'color:{c}')
                text = html.escape(r.text).replace('\n', '<br>').replace('\v', '<br>')
                if r.hyperlink and r.hyperlink.address:
                    text = f'<a href="{html.escape(r.hyperlink.address)}" target="_blank" rel="noopener">{text}</a>'
                runs.append(f'<span style="{";".join(style)}">{text}</span>')
            if not runs:
                pt = para_size or 12
                runs.append(f'<span style="font-size:{self.size(pt)}">&nbsp;</span>')
            parts.append(f'<p style="text-align:{align};margin:0 0 {self.size(after)} 0">{"".join(runs)}</p>')
        return ''.join(parts)

    def text_frame_style(self, tf):
        anchor = {MSO_ANCHOR.MIDDLE: 'center', MSO_ANCHOR.BOTTOM: 'flex-end'}.get(tf.vertical_anchor, 'flex-start')
        def m(v, default):
            return self.size((v if v is not None else default) / EMU_PER_PT)
        pad = f'padding:{m(tf.margin_top, 45720)} {m(tf.margin_right, 91440)} {m(tf.margin_bottom, 45720)} {m(tf.margin_left, 91440)};'
        return f'display:flex;flex-direction:column;justify-content:{anchor};{pad}'

    def shape_html(self, shape, offset=(0, 0)):
        left = (shape.left or 0) + offset[0]
        top = (shape.top or 0) + offset[1]
        width, height = shape.width or 0, shape.height or 0
        pos = self.box(left, top, width, height)
        st = shape.shape_type

        if st == MSO_SHAPE_TYPE.GROUP:
            return ''.join(self.shape_html(s) for s in shape.shapes)

        if st == MSO_SHAPE_TYPE.PICTURE:
            img = shape.image
            data = base64.b64encode(img.blob).decode()
            return f'<img class="el" style="{pos}" src="data:{img.content_type};base64,{data}" alt="">'

        if shape.has_table if hasattr(shape, 'has_table') else False:
            rows = []
            for row in shape.table.rows:
                cells = ''.join(f'<td style="{self.text_frame_style(c.text_frame)}">{self.text_html(c.text_frame)}</td>' for c in row.cells)
                rows.append(f'<tr>{cells}</tr>')
            return f'<div class="el" style="{pos}"><table class="tbl">{"".join(rows)}</table></div>'

        if st == MSO_SHAPE_TYPE.LINE or shape.__class__.__name__ == 'Connector':
            color, w = shape_line(shape)
            x1, y1 = shape.begin_x / self.sw * 100, shape.begin_y / self.sh * 100
            x2, y2 = shape.end_x / self.sw * 100, shape.end_y / self.sh * 100
            stroke = color or '#888'
            return (f'<svg class="el" style="left:0;top:0;width:100%;height:100%" viewBox="0 0 100 100" preserveAspectRatio="none">'
                    f'<line x1="{x1:.4f}" y1="{y1:.4f}" x2="{x2:.4f}" y2="{y2:.4f}" stroke="{stroke}" stroke-width="{max(w, 0.5) / self.sw_pt * 100:.4f}" vector-effect="non-scaling-stroke" style="stroke-width:{max(w, 0.75):.2f}px"/></svg>')

        style = [pos]
        fill = shape_fill(shape) if st == MSO_SHAPE_TYPE.AUTO_SHAPE else None
        if fill:
            style.append(f'background:{fill}')
        if st == MSO_SHAPE_TYPE.AUTO_SHAPE:
            color, w = shape_line(shape)
            if color:
                style.append(f'border:{max(w, 0.5) / self.sw_pt * 100:.4f}cqw solid {color}')
            try:
                if shape.auto_shape_type == MSO_SHAPE.ROUNDED_RECTANGLE:
                    adj = shape.adjustments[0] if len(shape.adjustments) else 0.16667
                    radius = adj * min(width, height)
                    style.append(f'border-radius:{radius / self.sw * 100:.4f}cqw')
                elif shape.auto_shape_type == MSO_SHAPE.OVAL:
                    style.append('border-radius:50%')
            except (AttributeError, ValueError, NotImplementedError):
                pass
        inner = ''
        if shape.has_text_frame and shape.text_frame.text.strip():
            style.append(self.text_frame_style(shape.text_frame))
            inner = self.text_html(shape.text_frame)
        if not fill and not inner and 'border:' not in ';'.join(style):
            return ''
        return f'<div class="el" style="{";".join(style)}">{inner}</div>'

    def slide_html(self, slide, index, total):
        bg = None
        try:
            if slide.background.fill.type == 1:
                bg = color_of(slide.background.fill.fore_color)
        except (AttributeError, TypeError, ValueError):
            pass
        body = ''.join(self.shape_html(s) for s in slide.shapes)
        style = f'background:{bg};' if bg else ''
        return f'<section class="slide" id="s{index}" aria-label="슬라이드 {index} / {total}"><div class="canvas" style="{style}">{body}</div></section>'

    def document(self, title):
        slides = list(self.prs.slides)
        total = len(slides)
        sections = '\n'.join(self.slide_html(s, i, total) for i, s in enumerate(slides, 1))
        ratio = f'{self.sw} / {self.sh}'
        return f'''<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{html.escape(title)}</title>
<style>
*{{box-sizing:border-box}}
html,body{{margin:0;background:#05080F}}
body{{font-family:'Malgun Gothic','맑은 고딕','Noto Sans KR','Apple SD Gothic Neo',system-ui,sans-serif;-webkit-font-smoothing:antialiased;scroll-snap-type:y mandatory;overflow-y:scroll;height:100vh}}
.slide{{scroll-snap-align:center;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:2vh 2vw}}
.canvas{{position:relative;width:min(96vw, calc(96vh * {self.sw} / {self.sh}));aspect-ratio:{ratio};container-type:inline-size;overflow:hidden;background:#0B1220;box-shadow:0 0 0 1px #1F2A44}}
.el{{position:absolute;margin:0;overflow:visible}}
img.el{{object-fit:fill}}
p{{line-height:1.3;word-break:keep-all;overflow-wrap:anywhere}}
a{{color:inherit}}
.tbl{{width:100%;height:100%;border-collapse:collapse}}
.tbl td{{border:1px solid #1F2A44;vertical-align:top}}
.nav{{position:fixed;right:16px;bottom:12px;font:12px system-ui;color:#64748B}}
@media print{{body{{height:auto;overflow:visible}} .slide{{min-height:auto;page-break-after:always;padding:0}} .canvas{{width:100%;box-shadow:none}} .nav{{display:none}}}}
</style>
</head>
<body>
{sections}
<div class="nav">↑↓ / PageUp·PageDown</div>
<script>
// Arrow keys move one slide at a time.
document.addEventListener('keydown', function (e) {{
  var keys = {{ArrowDown: 1, PageDown: 1, ArrowRight: 1, ' ': 1, ArrowUp: -1, PageUp: -1, ArrowLeft: -1}};
  if (!(e.key in keys)) return;
  var slides = Array.prototype.slice.call(document.querySelectorAll('.slide'));
  var mid = window.innerHeight / 2;
  var current = slides.findIndex(function (s) {{ var r = s.getBoundingClientRect(); return r.top <= mid && r.bottom >= mid; }});
  var next = slides[Math.max(0, Math.min(slides.length - 1, current + keys[e.key]))];
  if (next) {{ e.preventDefault(); next.scrollIntoView({{behavior: 'smooth', block: 'center'}}); }}
}});
</script>
</body>
</html>
'''


def main():
    args = sys.argv[1:]
    if len(args) < 2:
        print(__doc__); sys.exit(2)
    title = 'LogFit 2.0 — 중간고사 MVP 구현물'
    if '--title' in args:
        title = args[args.index('--title') + 1]
    prs = Presentation(args[0])
    out = Converter(prs).document(title)
    with open(args[1], 'w', encoding='utf-8') as f:
        f.write(out)
    print(f'wrote {args[1]} ({len(out) // 1024} KB, {len(prs.slides)} slides)')


if __name__ == '__main__':
    main()
