#!/usr/bin/env python3
"""Build the LogFit 2.0 midterm deck (PPTX) and a PNG preview of every slide.

Each slide is recorded as simple drawing ops (rect, text, line, image). The same ops
write the PPTX and draw the preview, and text is measured with Malgun Gothic so
overflow shows up in the preview and in the warnings printed at the end.

Usage: python3 scripts/create_logfit_midterm_deck.py [--preview DIR]
"""
import os
import sys
from functools import lru_cache

from PIL import Image, ImageDraw, ImageFont
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_CONNECTOR, MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, MSO_AUTO_SIZE, PP_ALIGN
from pptx.oxml.ns import qn
from pptx.util import Emu, Inches, Pt

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(ROOT, 'docs', 'slides', 'assets')
OUT = os.path.join(ROOT, 'docs', 'slides', 'LogFit_2.0_중간고사_MVP.pptx')

W, H = 13.333, 7.5
X0, CW = 0.6, 13.333 - 1.2
BOTTOM = 6.85
FONT = 'Malgun Gothic'
FONT_FILES = {False: '/mnt/c/Windows/Fonts/malgun.ttf', True: '/mnt/c/Windows/Fonts/malgunbd.ttf'}
PAD_X, PAD_Y = 0.06, 0.03  # text box inner margins (inches)
TOTAL = 20
PARTS = [('1', '기획안 대비 변경'), ('2', '현재 구현'), ('3', '기말 목표')]
CURRENT_PART = [None]
FOOT = 'LogFit 2.0 · 중간고사 MVP 구현물 · 2026.11.06'

C = {
    'bg': '0B1220', 'card': '111A2E', 'card2': '0F172A', 'line': '1F2A44', 'ink': 'F9FAFB',
    'body': 'CBD5E1', 'muted': '94A3B8', 'dim': '64748B', 'teal': '2DD4BF', 'orange': 'F59E0B',
    'blue': '93C5FD', 'ok_bg': '064E3B', 'ok': '6EE7B7', 'todo_bg': '4A2C0B', 'todo': 'FCD34D',
    'fail_bg': '4C1D1D', 'fail': 'FCA5A5', 'navy': '1E3A8A',
}


# ---------- text measurement ----------
@lru_cache(maxsize=None)
def _font(size_pt, bold):
    # 1 pt == 1 px at 72 dpi; measure at 4x for precision.
    return ImageFont.truetype(FONT_FILES[bold], int(round(size_pt * 4)))


@lru_cache(maxsize=None)
def _char_w(ch, size_pt, bold):
    return _font(size_pt, bold).getlength(ch) / 4 / 72  # inches


@lru_cache(maxsize=None)
def line_pitch(size_pt):
    ascent, descent = _font(size_pt, False).getmetrics()
    return (ascent + descent) / 4 / 72 * 1.0


class P:
    """A paragraph: text or [(text, color, bold)] runs."""

    def __init__(self, runs, size=11, color='body', bold=False, after=3, align='l', bullet=None):
        if isinstance(runs, str):
            runs = [(runs, None, None)]
        self.runs = [(t, c or color, bold if b is None else b) for t, c, b in (r if len(r) == 3 else (r[0], r[1], None) for r in runs)]
        self.size, self.after, self.align, self.bullet = size, after, align, bullet

    def chars(self):
        out = []
        if self.bullet:
            out += [(ch, False) for ch in self.bullet + ' ']
        for text, _c, bold in self.runs:
            out += [(ch, bold) for ch in text]
        return out


def wrap(par, width):
    """Greedy word wrap (spaces), char-break for over-long words. Returns lines of [(ch,bold)]."""
    lines, cur, cur_w = [], [], 0.0
    hard_lines, buf = [], []
    for item in par.chars():
        if item[0] == '\n':
            hard_lines.append(buf); buf = []
        else:
            buf.append(item)
    hard_lines.append(buf)
    for hl in hard_lines:
        words, word = [], []
        for item in hl:
            word.append(item)
            if item[0] == ' ':
                words.append(word); word = []
        if word:
            words.append(word)
        cur, cur_w = [], 0.0
        for wd in words:
            ww = sum(_char_w(ch, par.size, b) for ch, b in wd)
            trail = sum(_char_w(ch, par.size, b) for ch, b in wd if ch == ' ')
            if cur and cur_w + ww - trail > width:
                lines.append(cur); cur, cur_w = [], 0.0
            if ww - trail > width:  # break long word by characters
                for ch, b in wd:
                    cw = _char_w(ch, par.size, b)
                    if cur and cur_w + cw > width:
                        lines.append(cur); cur, cur_w = [], 0.0
                    cur.append((ch, b)); cur_w += cw
                continue
            cur += wd; cur_w += ww
        lines.append(cur)
    return lines


def text_height(paras, w):
    inner = w - 2 * PAD_X
    total = 0.0
    for i, p in enumerate(paras):
        total += len(wrap(p, inner)) * line_pitch(p.size)
        if i < len(paras) - 1:
            total += p.after / 72
    return total + 2 * PAD_Y


# ---------- slide recording ----------
class Slide:
    def __init__(self, n):
        self.n, self.ops, self.warnings = n, [], []

    def rect(self, x, y, w, h, fill='card', border='line', radius=0.14, width=1.0):
        self.ops.append(('rect', dict(x=x, y=y, w=w, h=h, fill=fill, border=border, radius=radius, width=width)))

    def line(self, x1, y1, x2, y2, color='line', width=0.75):
        self.ops.append(('line', dict(x1=x1, y1=y1, x2=x2, y2=y2, color=color, width=width)))

    def text(self, x, y, w, paras, h=None, anchor='t', name=''):
        need = text_height(paras, w)
        if h is None:
            h = need
        elif need > h + 0.01:
            self.warnings.append(f'slide {self.n}: text overflow {need:.2f}>{h:.2f}in {name or paras[0].runs[0][0][:30]!r}')
        if y + h > BOTTOM + 0.01 and name != 'footer':
            self.warnings.append(f'slide {self.n}: below content area ({y + h:.2f}in) {paras[0].runs[0][0][:30]!r}')
        self.ops.append(('text', dict(x=x, y=y, w=w, h=h, paras=paras, anchor=anchor)))
        return h

    def image(self, path, x, y, w, h, border=True):
        im = Image.open(path)
        ratio = min(w / im.width, h / im.height)
        iw, ih = im.width * ratio, im.height * ratio
        ix, iy = x + (w - iw) / 2, y + (h - ih) / 2
        self.ops.append(('image', dict(path=path, x=ix, y=iy, w=iw, h=ih)))
        if border:
            self.rect(ix, iy, iw, ih, fill=None, border='line', radius=0.06)
        return ix, iy, iw, ih


SLIDES = []


def set_part(part):
    CURRENT_PART[0] = part


def part_marker(s):
    # Top-right "PART 1 · PART 2 · PART 3" with the current part highlighted.
    current = CURRENT_PART[0]
    if not current:
        return
    runs = []
    for i, (num, name) in enumerate(PARTS):
        on = num == current
        runs.append((f'PART {num} {name}', 'teal' if on else 'dim', on))
        if i < len(PARTS) - 1:
            runs.append(('   ·   ', 'dim', False))
    s.text(W - X0 - 6.2, 0.38, 6.2, [P(runs, 10, align='r')])


def new_slide(kicker, title, sub=None):
    s = Slide(len(SLIDES) + 1)
    SLIDES.append(s)
    part_marker(s)
    s.text(X0, 0.38, CW - 6.3, [P(kicker, 11, 'teal', True)])
    th = s.text(X0, 0.64, CW, [P(title, 25, 'ink', True)])
    if th > line_pitch(25) + 2 * PAD_Y + 0.01:
        s.warnings.append(f'slide {s.n}: title wraps to more than one line')
    y = 1.22
    if sub:
        s.text(X0, 1.2, CW, [P(sub, 13, 'muted')])
        y = 1.62
    footer(s)
    s.top = y + 0.05
    return s


def footer(s):
    s.text(X0, 7.05, 8, [P(FOOT, 9, 'dim')], name='footer')
    s.text(W - X0 - 2, 7.05, 2, [P(f'{s.n:02d} / {TOTAL}', 9, 'dim', align='r')], name='footer')


# ---------- components ----------
def tag(s, x, y, label, kind='info'):
    colors = {'ok': ('ok_bg', 'ok'), 'todo': ('todo_bg', 'todo'), 'fail': ('fail_bg', 'fail'), 'info': ('line', 'blue')}
    bg, fg = colors[kind]
    w = sum(_char_w(ch, 9, True) for ch in label) + 0.22
    s.rect(x, y, w, 0.25, fill=bg, border=None, radius=0.12)
    s.text(x, y + 0.005, w, [P(label, 9, fg, True, align='c')], h=0.24)
    return w


def card(s, x, y, w, title=None, body=(), border='line', h=None, size=11, title_size=13, label=None, label_kind='info', measure=False):
    """Card with optional label pill, title and paragraphs. Returns its height."""
    pad = 0.18
    inner_w = w - 2 * pad
    paras = [p if isinstance(p, P) else P(p, size) for p in body]
    content = 0.0
    if label:
        content += 0.32
    if title:
        content += text_height([P(title, title_size, 'ink', True)], inner_w) + 0.04
    if paras:
        content += text_height(paras, inner_w)
    need = content + 2 * pad - 0.04
    if measure:
        return need
    if h is None:
        h = need
    elif need > h + 0.01:
        s.warnings.append(f'slide {s.n}: card overflow {need:.2f}>{h:.2f}in {title!r}')
    s.rect(x, y, w, h, fill='card', border=border)
    cy = y + pad - 0.02
    if label:
        tag(s, x + pad, cy, label, label_kind); cy += 0.32
    if title:
        cy += s.text(x + pad, cy, inner_w, [P(title, title_size, 'ink', True)]) + 0.04
    if paras:
        s.text(x + pad, cy, inner_w, paras)
    return h


def cards_row(s, y, specs, gap=0.18, x=X0, w=CW):
    """Equal-height cards side by side. specs: list of dicts for card()."""
    n = len(specs)
    weights = [sp.pop('weight', 1) for sp in specs]
    total_w = w - gap * (n - 1)
    widths = [total_w * wt / sum(weights) for wt in weights]
    h = max(card(s, 0, 0, cw, measure=True, **sp) for cw, sp in zip(widths, specs))
    cx = x
    for cw, sp in zip(widths, specs):
        card(s, cx, y, cw, h=h, **sp)
        cx += cw + gap
    return h


def table(s, x, y, w, cols, header, rows, size=10.5, head_size=9.5, row_gap=0.07, colors=None):
    """Simple ruled table. cols = relative widths. Cells: str or P or list of P. Returns height."""
    widths = [w * c / sum(cols) for c in cols]
    def cell_paras(cell, ci, ri):
        if isinstance(cell, P):
            return [cell]
        if isinstance(cell, list):
            return cell
        color = colors(ri, ci) if colors else 'body'
        return [P(cell, size, color)]
    cy = y
    if header:
        hh = max(text_height([P(t, head_size, 'muted', True)], cw) for t, cw in zip(header, widths))
        cx = x
        for t, cw in zip(header, widths):
            s.text(cx, cy, cw, [P(t, head_size, 'muted', True)], h=hh); cx += cw
        cy += hh + 0.03
        s.line(x, cy, x + w, cy, 'line', 1.0)
        cy += row_gap
    for ri, row in enumerate(rows):
        cells = [cell_paras(c, ci, ri) for ci, c in enumerate(row)]
        rh = max(text_height(cp, cw) for cp, cw in zip(cells, widths))
        cx = x
        for cp, cw in zip(cells, widths):
            s.text(cx, cy, cw, cp, h=rh); cx += cw
        cy += rh + row_gap
        if ri < len(rows) - 1:
            s.line(x, cy - row_gap / 2, x + w, cy - row_gap / 2, 'line', 0.5)
    return cy - y


def note_box(s, x, y, w, paras, kind='todo', h=None):
    color = {'todo': 'orange', 'teal': 'teal', 'line': 'line'}[kind]
    need = text_height(paras, w - 0.36) + 0.28
    h = h or need
    s.rect(x, y, w, h, fill='card2', border=color, radius=0.12, width=1.25)
    s.text(x + 0.18, y + 0.14, w - 0.36, paras)
    return h


def placeholder_box(s, x, y, w, h, label):
    s.rect(x, y, w, h, fill='card2', border='orange', radius=0.12, width=1.25)
    paras = [P(label, 11, 'todo', True, align='c')]
    th = text_height(paras, w - 0.4)
    s.text(x + 0.2, y + (h - th) / 2, w - 0.4, paras, h=th)


# ---------- slides ----------
def build():
    set_part(None)
    # 1. Title
    s = Slide(1); SLIDES.append(s); footer(s)
    s.text(X0, 0.9, 8, [P('중간고사 MVP 구현물 · 2026.11.06', 13, 'teal', True)])
    s.text(X0, 1.35, 8, [P('LogFit 2.0', 54, 'ink', True)])
    s.text(X0, 2.4, 8, [P('자율 운동 코치 에이전트', 30, 'teal', True)])
    s.text(X0, 3.15, 7.4, [P('기록을 기다리는 앱이 아니라, 관찰하고 계획하고 먼저 개입하고 응답에서 배우는 코치', 16, 'body')])
    y = 4.45
    for label, value in [('이름', '김지혜'), ('분반', '[분반 입력]'), ('서비스', 'LogFit 2.0 · Hermes Agent 기반 · Telegram + 웹 대시보드')]:
        s.text(X0, y, 1.1, [P(label, 12, 'muted', True)])
        s.text(X0 + 1.1, y, 6.4, [P(value, 12, 'todo' if value.startswith('[') else 'ink', value.startswith('['))])
        y += 0.42
    card(s, 8.75, 1.35, 3.98, title='11/6 아침 실측', border='teal', size=12, body=[
        P([('05:30 선제 알림 ', 'body', False), ('3일 연속', 'teal', True), (' 정시 도착', 'body', False)], 12, after=6),
        P([('알림 → 후속 2회 → 완료 응답 → 저장 → 대시보드 ', 'body', False), ('5초 안에', 'teal', True), (' 반영', 'body', False)], 12, after=6),
        P([('주 3회 유산소 목표 ', 'body', False), ('3 / 3 달성', 'teal', True)], 12, after=6),
        P([('자동 테스트 ', 'body', False), ('20종 PASS', 'teal', True), (' · 실사용 버그 13건 수정', 'body', False)], 12),
    ])

    # Toc
    s = new_slide('목차', '최초 기획안 대비 변경 → 현재 구현 → 기말 목표')
    y = s.top + 0.1
    h = cards_row(s, y, [
        dict(label='PART 1 · 3–4장', title='최초 기획안 대비 변경', size=12.5, title_size=17, body=[
            P('3   "기록 앱"에서 "코치 에이전트"로', 12.5, after=8),
            P('4   관찰 → 계획 → 개입 → 학습 폐루프', 12.5)]),
        dict(label='PART 2 · 5–15장', label_kind='ok', border='teal', title='현재 구현', size=12.5, title_size=17, body=[
            P('5   현재 구현 범위', 12.5, after=8),
            P('6   데모: 2분 안에 보여줄 것', 12.5, after=8),
            P('7   날씨 판단: 외부 예보 → 운동 여부', 12.5, after=8),
            P('8–12   검증 결과 ① ~ ⑤', 12.5, after=8),
            P('13–15   에이전트 작업 기록', 12.5)]),
        dict(label='PART 3 · 16–19장', label_kind='todo', title='기말 목표', size=12.5, title_size=17, body=[
            P('16   Agent 기능 강화', 12.5, after=8),
            P('17   운동 코치 (AI PT)', 12.5, after=8),
            P('18   추가 제안 2건', 12.5, after=8),
            P('19   일정 · 공개 형태', 12.5)]),
    ])
    y += h + 0.3
    note_box(s, X0, y, CW, [P([('부록  ', 'teal', True), ('20  링크 · 평가 항목 대응', 'body', False)], 12.5)], kind='line')

    set_part('1')
    # 3. Change 1
    s = new_slide('기획안과 달라진 점 ①', '"기록 앱"에서 "코치 에이전트"로 관점을 바꿨다')
    y = s.top
    h = cards_row(s, y, [
        dict(label='1차 기획안 (10/23)', title='LogFit — 개인 Wellness 기록 앱', body=[
            P('• 자연어 식사·운동 기록, 저장 전 확인', 11.5), P('• 일간·7일 집계, CSV', 11.5),
            P('• 날씨 알림, Telegram 완료 기록 (부가 기능)', 11.5), P('• 화면의 절반이 사용자가 누르는 기록 버튼', 11.5, after=8),
            P([('받은 피드백: ', 'fail', True), ('에이전트 활용도가 낮고 차별성이 없다', 'body', False)], 11.5),
        ]),
        dict(label='지금 (11/6)', label_kind='ok', border='teal', title='LogFit 2.0 — 자율 운동 코치 에이전트', body=[
            P('• 코치가 먼저 관찰하고 계획하고 개입한다', 11.5), P('• 모든 제안에 근거 한 문장 + 승인/대안/거절', 11.5),
            P('• 사용자 응답을 저장해 다음 판단에 반영 (학습 루프)', 11.5), P('• 웹 화면은 "코치가 한 일"을 보여주는 대시보드', 11.5, after=8),
            P([('이유: ', 'teal', True), ('기록·조회는 앱이 더 잘하고, 에이전트의 가치는 판단·개입·학습에 있다', 'body', False)], 11.5),
        ]),
    ])
    y += h + 0.25
    note_box(s, X0, y, CW, [
        P('주제 변경을 검토한 대안', 12, 'todo', True, after=4),
        P('직무(회계·계약 검토)를 살린 계약서 검토 에이전트도 설계했으나, 이미 동작하는 날씨·Telegram·캘린더 연동을 버리고 2주를 재구축에 쓰는 비용이 커서 LogFit을 유지하고 에이전트성을 보강하는 쪽을 택했다.', 11.5),
    ])

    # 4. Change 2
    s = new_slide('기획안과 달라진 점 ②', '구조: 관찰 → 계획 → 개입 → 학습 폐루프')
    y = s.top
    h = cards_row(s, y, [
        dict(label='01', title='관찰', body=['• Telegram·웹 한 문장 → 기록/계획/요청 판별', '• 최근 7일 기록 집계', '• Google Calendar 빈 시간', '• Open-Meteo 예보']),
        dict(label='02', title='계획', body=['• 가장 적게 한 종목 우선', '• 근력 48시간 같은 부위 회피', '• 비·강풍 → 실내', '• 1안 + 대안, 근거 한 문장']),
        dict(label='03', title='개입', border='teal', body=['• 05:30 날씨 알림에 계획 병합', '• 무응답 05:40·05:50 후속, 응답 시 중단', '• 승인 → plan 저장 + 알림 병합']),
        dict(label='04', title='학습', body=['• 수용·거절·무응답 저장', '• 3회 거절 → 대안 전환 (기말)', '• Hermes 메모리·스킬로 유지']),
    ])
    y += h + 0.25
    cards_row(s, y, [
        dict(title='바뀐 것 1 · 입력 채널 2개, 파서 1개', size=11, body=['Telegram이 1차 인터페이스. 웹 입력창도 같은 파서를 쓰고, 기록인지 계획인지 요청인지의 판별부터 에이전트가 한다.']),
        dict(title='바뀐 것 2 · 데이터에 판단을 남긴다', size=11, body=['records 외에 decision_log · suggestion · plan 을 추가. 모든 판단은 입력·근거·도구·상태를 가진다.']),
        dict(title='바뀐 것 3 · 웹 = 에이전트 활동 대시보드', size=11, body=['기록 버튼 6개를 없애고 판단 로그·제안·계획 vs 실제·제안 응답 집계로 교체. 5초마다 자동 갱신.']),
    ])

    set_part('2')
    # 5. Scope
    s = new_slide('현재 구현 범위', '11/6 기준 실제로 동작하는 것')
    y = s.top
    h = cards_row(s, y, [
        dict(title='기록 (Telegram + 웹)', size=10.5, body=[
            '• 한국어·영어 자연어 식사·운동·휴식 + 저장 전 확인',
            "• 거리·페이스·시간 추출 (3km · 6'30 → 19.5분, 6:30/km · 6분 30초 표기)",
            '• 한 문장 여러 기록 분리 (운동 + 식사)',
            '• 신체 기록 (체중·체지방률·근육량), KST 날짜, 중복 저장 방지']),
        dict(title='판단·개입', size=10.5, body=[
            '• 기록 / 계획 / 요청 판별 → decision_log',
            '• 계획 체인: 캘린더 → 날씨 → 기록 → 규칙 → 1안 + 대안',
            '• 승인 → plan 저장 → 05:30 알림 병합',
            '• 미래 계획 날짜·거리 인식 (11월 8일 · 내일 · 일요일 · 10km)',
            '• 통증·부상·심한 피로 → 고강도 추천 보류']),
        dict(title='운영', size=10.5, body=[
            '• Hermes Gateway 단일 진입점 + Telegram polling',
            '• 같은 이벤트 재처리 차단, 대화(chat)별 승인 분리',
            '• 크론 4개: 05:30 날씨, 05:40·05:50 후속, 주간 목표',
            '• Google Calendar 읽기 (서비스 환경 PATH 문제 수정)',
            '• 자동 테스트 20종 PASS, GitHub 공개 저장소 PR']),
    ])
    y += h + 0.2
    hh = card(s, X0, y, CW, title='대시보드', border='teal', size=11, body=[
        '한 화면 7:3 · 5초 자동 갱신 · 판단 로그(최근 3건) · 제안 + 신체 기록 · 이번 주 계획 vs 실제(계획 없이 한 운동도 표시) · 제안과 응답 · 입력창에서 기록 저장과 계획 등록. 브리지 runtime 실데이터 연결.'])
    y += hh + 0.2
    note_box(s, X0, y, CW, [P([('아직 아닌 것  ', 'todo', True), ('Telegram에서 보낸 계획 저장(시작 시간 확인 단계까지), 응답에 따른 규칙 자동 변경(학습 루프 2단계), 주간 계획 자동 생성, 세트 단위 처방, 외부 공개 URL — 기말 목표 (16~19장)', 'body', False)], 11)])

    # 2. Demo
    s = new_slide('데모', '2분 안에 보여줄 것')
    y = s.top
    h = cards_row(s, y, [
        dict(title='데모 방식', label='영상 1~3분 + 라이브', weight=1, body=[
            P([('영상: ', 'ink', True), ('[11/6 오전 촬영 · URL 입력]', 'todo', True)], 13, after=3),
            P('05:30 알림 수신부터 기록 저장·대시보드 반영까지 한 번에 촬영 (11/6 05:28~05:52)', 13, after=10),
            P([('라이브: ', 'ink', True), ('Telegram과 대시보드를 나란히 열고 오른쪽 순서로 실행. 네트워크 문제 시 영상으로 대체.', 'body', False)], 13),
        ]),
        dict(title='시연 순서 (11/6 실제 녹화 순서)', border='teal', weight=1.55, size=13, body=[
            P('1  05:30 자동 알림: 날씨 수치 + 승인된 06:00 러닝 계획이 한 메시지로', 13, after=7),
            P('2  무응답 → 05:40·05:50 후속 알림 (응답하면 바로 중단)', 13, after=7),
            P("3  \"오늘 러닝 3km완료, 평균페이스 6'30 /km\" → 기록 판별 → 확인 → 저장 (3km · 6:30/km · 19.5분)", 13, after=7),
            P('4  대시보드가 5초 안에 판단 로그 · 이번 주 칸 · 종목 균형 갱신', 13, after=7),
            P('5  대시보드 입력창 "11월8일 일요일 아침 한강 조깅 10km" → 계획 등록 → 일요일 칸 "예정"', 13),
        ]),
    ])
    y += h + 0.35
    cards_row(s, y, [
        dict(title='입력', size=12.5, body=['Telegram 한 문장 / 웹 입력창']),
        dict(title='판단', size=12.5, body=['기록·계획·요청 판별, 어떤 도구를 어떤 순서로']),
        dict(title='실행', size=12.5, body=['저장 · 제안 · 캘린더 조회 · 알림 병합']),
        dict(title='증거', size=12.5, body=['decision_log · suggestion · 대시보드']),
    ])

    # Weather
    s = new_slide('현재 구현 · 날씨 판단', '외부 날씨 예보로 운동 여부를 판단하고, 먼저 알린다')
    y = s.top
    h = cards_row(s, y, [
        dict(label='01', title='트리거', size=10.5, body=['매일 05:30 Hermes Cron이 자동 실행']),
        dict(label='02', title='외부 예보 조회', border='teal', size=10.5, body=['Open-Meteo API · 한강 여의도(37.53, 126.93) 시간별 예보: 기온 · 강수확률 · 강수량 · 적설 · 풍속 · 구름량']),
        dict(label='03', title='규칙 판단', size=10.5, body=['05시 예보를 운동 기준과 비교. 언어 모델이 아닌 코드 규칙이라 같은 날씨엔 같은 판단']),
        dict(label='04', title='개입', size=10.5, body=['발송 · 보류 · 실내 제안. 그날 06:00 승인 계획이 있으면 한 메시지로 병합']),
        dict(label='05', title='기록 · 후속', size=10.5, body=['판단 로그(근거·도구) → 대시보드. 무응답 시 05:40·05:50, 응답하면 중단']),
    ], gap=0.14)
    y += h + 0.22
    lw = 7.3
    table(s, X0, y, lw, [1.3, 1.8, 3.2], ['조건', '기준 (기획안)', '결과'], [
        ['기온', '5 ~ 25℃', '벗어나면 알림 보류'],
        ['강수확률', '30% 이하', '넘으면 보류'],
        ['비 · 눈', '강수량 · 적설 0', '있으면 보류'],
        ['바람', '25km/h 이하', '넘으면 보류'],
        ['구름량', '70% 이상', P('야외 러닝 대신 실내 근력 · 요가 제안', 11, 'todo')],
        [P('모두 충족', 11, 'teal', True), '—', P('"오늘 한강 5km 러닝 조건이 좋아요" 발송', 11, 'ok')],
        ['조회 실패', '—', '알림 생략 (운동 불가로 단정하지 않음)'],
    ], size=11, row_gap=0.06)
    rx = X0 + lw + 0.25
    rw = CW - lw - 0.25
    card(s, rx, y, rw, title='판단 원칙과 결과', border='teal', size=11, body=[
        P('• 날씨는 결정을 대신하지 않고 선택지를 만든다 (기획안)', 11, after=4),
        P('• 같은 예보 시각으로는 다시 보내지 않음, 후속은 최대 2회', 11, after=4),
        P('• "내일 운동 계획 세워줘"도 같은 예보 사용: 나쁘면 실내 요가를 1안으로, 조회 실패면 근거에 명시', 11, after=8),
        P([('결과  ', 'teal', True), ('11/4 · 11/5 · 11/6 발송, 11/7 예보 0℃ → 보류 (8장)', 'body', False)], 11)])

    # 6. Verify 1: alerts
    s = new_slide('검증 결과 ①', '05:30 선제 알림이 3일 연속 정시에 도착했다')
    y = s.top
    img_h = 3.75
    s.image(os.path.join(ASSETS, 'telegram-1104-alert.png'), X0, y, 2.15, img_h)
    s.image(os.path.join(ASSETS, 'telegram-1105-alert.png'), X0 + 2.3, y, 3.25, img_h)
    placeholder_box(s, X0 + 5.7, y, 2.25, img_h, '[11/6 05:31 알림·후속·\n완료 응답 캡처 추가]\n녹화 영상에서 캡처')
    s.text(X0, y + img_h + 0.05, 2.15, [P('11/4 알림·후속', 9, 'muted', align='c')])
    s.text(X0 + 2.3, y + img_h + 0.05, 3.25, [P('11/5 알림', 9, 'muted', align='c')])
    rx = X0 + 8.15
    rw = CW - 8.15
    card(s, rx, y, rw, title='3일 판단 내용', border='teal', size=10.5, h=img_h + 0.3, body=[
        P([('11/4 ', 'teal', True), ('7.5℃ · 강수 0% · 바람 6.9km/h → 야외 조건 충족 → 한강 5km 제안', 'body', False)], 10.5, after=5),
        P([('11/5 ', 'teal', True), ('10.1℃ · 강수 30% → 기준(30% 이하) 내 → 제안 유지', 'body', False)], 10.5, after=5),
        P([('11/6 ', 'teal', True), ('5.9℃ · 강수 0% · 바람 10.7km/h → 러닝 조건 충족 → 승인된 06:00 러닝 계획과 한 메시지로 발송', 'body', False)], 10.5, after=5),
        P([('후속 ', 'teal', True), ('11/6 응답 전 05:41·05:51 2회 발송 → 05:51 완료 응답 후 중단', 'body', False)], 10.5, after=5),
        P([('11/7 ', 'orange', True), ('예보 0℃ → 기준(5℃) 미달 → 알림 보류, 판단 로그에 이유 기록 (조건이 안 맞으면 보내지 않음)', 'body', False)], 10.5),
    ])
    y += img_h + 0.45
    table(s, X0, y, CW, [1.1, 4.2], None, [
        [P('근거', 10.5, 'muted', True), P('Cron job 360294886eb8 · 11/4 05:30:32, 11/5 05:30:32, 11/6 05:31:05 completed · 후속 job 21041d547ff6(05:41), 576c5b7841ad(05:51) ok', 10.5)],
        [P('대시보드', 10.5, 'muted', True), P('11/6 판단 로그 "05:30 날씨 알림 발송 · 실행됨" — 근거: 기온·강수·바람·구름량 → 러닝 조건 충족, 도구: open_meteo → evaluateForecast → telegram_cron', 10.5)],
    ])

    # 7. Verify 2: parsing
    s = new_slide('검증 결과 ②', '한 문장이 기록·계획으로 판별되고 수치까지 추출된다')
    y = s.top
    s.image(os.path.join(ASSETS, 'telegram-1104-record.png'), X0, y, 3.2, 3.2)
    s.text(X0, y + 3.25, 3.2, [P('11/4 후속 알림과 완료 기록', 9, 'muted', align='c')])
    tx = X0 + 3.45
    tw = CW - 3.45
    th = table(s, tx, y, tw, [2.4, 2.1, 1.7], ['실제 입력 문장', '저장 결과', '처음 → 지금'], [
        ['5km 공복유산소 완료 평균 1km 6:30', '러닝 · 5km · 6:30/km · 32.5분 · 11/4', P('통과', 10, 'ok', True)],
        ['11월 4일 오후 8시 30분 하체 근력운동 1시간 진행', '하체 근력 · 60분 · 11/4 (과거 일시 인식)', P('통과', 10, 'ok', True)],
        ['3km 달리기 성공 (11/5)', '러닝 · 3km · 7:00/km · 21분', '미인식 → 완료 표현 사전 확장'],
        ['11월 5일 오후 8시30분 animal flow yoga 50분, 점심은 봉골레 파스타', '요가 50분 + 점심 식사, 2건', '1건만 저장 → 기록 단위 중복 판단'],
        ["오늘 러닝 3km완료, 평균페이스 6'30 /km (11/6)", '러닝 · 3km · 6:30/km · 19.5분', "시간 누락 → 페이스 파서 (6'30 · 6:30/km)"],
        ['11월8일 일요일 아침에 한강으로 조깅하러 갈거야. 계획은 10km', '계획 · 11/8(일) 아침 · 조깅 10km · 시작 시간 미정', '기록으로 저장 → 계획 등록'],
    ], size=11, colors=lambda ri, ci: 'todo' if ci == 2 else 'body')
    note_box(s, tx, y + th + 0.15, tw, [P([('테스트  ', 'teal', True), ('telegram-router · pace(표기 8종, "30분" 오인 방지) · dashboard-plan · p0-integrity(한 문장 다중 기록) PASS', 'body', False)], 10.5)], kind='teal')

    # 8. Verify 3: plan chain
    s = new_slide('검증 결과 ③', '계획 체인: 요청 한 번에 도구 4개, 다음 날 아침 실행까지')
    y = s.top
    lw = 7.55
    th = table(s, X0, y, lw, [1.2, 4.0], ['단계', '결과 (11/5 01:50 요청 → 11/6 실행)'], [
        ['요청 판별', '"내일 운동 계획 세워줘" → request → decision_log'],
        ['Calendar', '당시 인증 실패 → 기본 30분 슬롯 폴백 (실패 처리 검증) · 11/6 서비스 PATH 수정 후 연결'],
        ['Open-Meteo', '내일 예보 기온·강수·풍속 (당시 조회 실패 → 야외 계획 유지)'],
        ['최근 7일 기록', '러닝 0회 · 근력 1회(하체 11/4) → 근력 제외, 러닝 우선'],
        ['제안', '1안 06:00 러닝 30분 / 대안 실내 요가'],
        ['승인 → 저장', 'plan-item accepted, 11/6 06:00'],
        ['알림', '05:30 날씨 job에 병합 (cron_job_id 360294886eb8), 별도 크론 미생성'],
        [P('11/6 실행', 11.5, 'teal', True), P('05:31 병합 알림 발송 → 후속 2회 → 05:51 러닝 3km 완료 저장 → 금요일 "계획 06:00 러닝 / 실제 19.5분 완료"', 11.5, 'ink')],
    ], size=11.5, row_gap=0.1)
    rx = X0 + lw + 0.25
    rw = CW - lw - 0.25
    ch = card(s, rx, y, rw, title='테스트', size=11.5, body=[
        '• 승인 / 대안 / 거절 → 재제안 → 거절 PASS', '• 중복 응답 차단, 대기 없음 PASS', '• 다른 대화의 승인 차단, 지정한 제안만 승인 PASS',
        '• 캘린더 실패 시 기본 슬롯, 날씨 실패 시 야외 유지 PASS', '• 06:00 슬롯 우선, 48시간 부위 회피 PASS'])
    note_box(s, rx, y + ch + 0.15, rw, [
        P('발견한 점', 11, 'todo', True, after=3),
        P('대시보드 제안 카드의 "러닝 0회"는 제안 시점(11/5 01:50) 스냅샷이었다. 지금은 "제안 시점 기준" 표시와 현재 7일 횟수(러닝 3 · 요가 1 · 근력 1)를 함께 보여준다.', 11.5)])

    # 9. Verify 4: tests
    s = new_slide('검증 결과 ④', '자동 테스트 20종 전체 PASS — 회귀를 막는 안전망')
    y = s.top
    lw = 7.7
    table(s, X0, y, lw, [2.3, 4.0, 0.8], ['테스트', '검증 내용', '결과'], [
        ['task2 · task3', '날짜·시간 파싱, 복합 운동 분리, 미래 계획 시간 확인', 'PASS'],
        ['logfit2 · bridge · calendar', '날씨 제안, API 실패 폴백, runtime 저장, 캘린더 슬롯', 'PASS'],
        ['weather-alert · followup · weekly-goal', '크론 메시지, 같은 예보 재발송 차단, 후속 중단, 주 3회 목표', 'PASS'],
        ['telegram-router · intent · body-stats', '기록·계획·요청·신체정보 판별', 'PASS'],
        ['response · hook-integration', '승인·대안·거절·저장·중복 응답, 폴링 → 훅 → 처리기', 'PASS'],
        [P('p0-integrity (11/6)', 11.5, 'teal', True), '중복 이벤트, 대화별 승인, 대상 확인, 새 메시지 통과, 한 문장 다중 기록', 'PASS'],
        [P('pace (11/6)', 11.5, 'teal', True), "페이스 표기 8종, '30분'을 페이스로 오인하지 않음", 'PASS'],
        [P('dashboard · dashboard-plan · week-status', 11.5, 'teal', True), '대시보드 구조, 계획 등록, 계획은 기록으로 저장 금지', 'PASS'],
    ], size=11.5, colors=lambda ri, ci: 'ok' if ci == 2 else 'body')
    rx = X0 + lw + 0.25
    rw = CW - lw - 0.25
    ch = card(s, rx, y, rw, title='검증 방식', size=11.5, body=[
        '• 기능마다 테스트 추가 → 전체 실행 → 커밋 (AGENT_LOG.md)', '• 헤드리스 브라우저로 화면 크기별 스크롤·넘침 측정',
        '• 실제 Telegram은 cron 기록 · Gateway 로그 · runtime 이벤트로 추적', '• 운영 데이터 수정은 백업 후 진행'])
    note_box(s, rx, y + ch + 0.15, rw, [
        P('테스트가 못 잡은 것', 11, 'todo', True, after=3),
        P('11/5: 훅 단위 테스트는 PASS였지만 실제 게이트웨이에서는 일반 대화 에이전트가 같이 응답했다 (15장).', 11.5, after=6),
        P('11/6: 실사용에서 5건을 더 찾았다 — 요가 미반영, 다중 기록 누락, 계획이 기록으로, 페이스 표기, 제안 카드 수치. 모두 회귀 테스트로 추가했다.', 11.5)])

    # 10. Verify 5: screen
    s = new_slide('검증 결과 ⑤ · 화면', '대시보드: 코치가 무엇을 판단했는지가 첫 화면')
    y = s.top
    s.text(X0, y, 3.6, [P('이전 (11/4)', 12, 'muted', True)])
    s.text(X0 + 3.85, y, 8, [P('지금 (11/6, 한 화면 7:3)', 12, 'teal', True)])
    y += 0.32
    s.image(os.path.join(ASSETS, 'dashboard-1104-before.png'), X0, y, 3.6, 3.75)
    s.image(os.path.join(ASSETS, 'dashboard-1106-desktop.png'), X0 + 3.85, y, 6.3, 3.95)
    s.image(os.path.join(ASSETS, 'dashboard-1106-mobile.png'), X0 + 10.35, y, 1.78, 3.95)
    y += 4.05
    cards_row(s, y, [
        dict(title='이전', size=10.5, body=['기록 버튼 6개, 예약 목록, 코칭 1줄 — 사용자가 누르는 앱']),
        dict(title='지금', border='teal', weight=2.2, size=10.5, body=[
            '판단 로그(최근 3건) · 제안 + 신체 기록 · 계획 vs 실제 · 제안 응답. 5초 자동 갱신, 1536×864 이상 스크롤 없음, 390px에서 한 열. 신체 수치는 캡처에서 가림.']),
    ])

    # 11. Agent log 1
    s = new_slide('에이전트 작업 기록 ①', '시킨 것: 단계별 지시와 결과')
    y = s.top
    lw = 7.9
    table(s, X0, y, lw, [1.35, 4.3, 1.55], ['시점', '지시 (요약)', '결과'], [
        ['10/21~11/3', 'MVP 기본 기능 → 날씨·Telegram·Calendar 연동', '1차 기획안'],
        ['11/5 00:50~02:20', '통합 판별 + 계획 체인(설계 보고 → 승인 → 구현), 응답 처리, 알림 병합, 대시보드 개편', 'a3c281e ~ abd9da2'],
        ['11/5 06:50', '기록 표현 사전 확장, 일반 대화 규칙·메모리 교체', '9a7c9db 외'],
        ['11/6 01:59~03:19', 'P0/P1 안정성 점검: 중복 이벤트, 대상 확인, 후속 중단, Calendar PATH', 'ba1c079'],
        [P('11/6 03:20', 11.5, 'teal', True), '다른 에이전트(Claude Code)에게 교차 검토 → P0 2건 재현·수정', '08c932b'],
        [P('11/6 03:35~04:45', 11.5, 'teal', True), '녹화 준비: 5초 갱신, 한 화면 레이아웃, 입력창 저장·계획 등록', 'e7141e8 ~ 9633885'],
        [P('11/6 05:56', 11.5, 'teal', True), '실사용 중 발견한 페이스 표기 수정', 'ddd1ba8'],
        [P('11/6 06:20', 11.5, 'teal', True), '공개 저장소 PR (히스토리 1커밋 정리, 개인정보 검사)', 'PR #1'],
    ], size=11.5, colors=lambda ri, ci: 'blue' if ci == 2 else 'body')
    rx = X0 + lw + 0.25
    rw = CW - lw - 0.25
    ch = card(s, rx, y, rw, title='지시 방식에서 배운 것', border='teal', size=11.5, body=[
        '• 설계(스키마·메시지·크론 시각)를 먼저 보고받고 승인한 뒤 구현시키니 되돌림이 줄었다',
        '• "작업 하나 → 테스트 → 커밋 → AGENT_LOG" 규칙으로 추적 가능',
        '• push·PR·캘린더 쓰기·알림 시각 변경은 금지 목록으로 명시',
        '• 화면은 글 명세보다 참조 HTML 한 파일이 정확했다',
        '• 구현한 에이전트와 검토하는 에이전트를 분리하니 PASS 보고 뒤의 P0를 찾았다'])
    card(s, rx, y + ch + 0.15, rw, title='도구', size=11.5, body=[
        'Hermes Agent (dev 프로필, Telegram Gateway, 크론, 훅) · Codex (코드 보조) · Claude Code (교차 검토·수정·발표자료) · Claude (기획·검토)'])

    # 12. Agent log 2
    s = new_slide('에이전트 작업 기록 ②', '내가 직접 확인하거나 고친 것')
    y = s.top
    h = cards_row(s, y, [
        dict(title='직접 확인', border='teal', size=10.5, body=[
            '• 11/4·11/5·11/6 05:30 알림을 휴대폰으로 실제 수신',
            '• 11/6 05:28~05:52 알림 3건 → 완료 응답 → 저장 → 대시보드 반영을 녹화',
            '• "저장" 응답이 엉뚱한 에이전트에게 가는 것을 캡처로 발견 (Hermes 보고는 PASS)',
            '• 대시보드에서 요가 0회 · 제안 카드 "러닝 0회" · 일요일 계획 미반영 · 운동 시간 누락을 직접 발견해 수정 지시']),
        dict(title='직접 고친 것', size=10.5, body=[
            '• Google Calendar 재인증 (gws auth login --scopes calendar.readonly)',
            '• 참조 HTML(dashboard-reference.html)을 만들어 WSL 프로젝트에 복사',
            '• 잘못 응답한 대화에서 "2"(파일 저장)를 선택한 것을 되돌리게 지시',
            '• 대시보드 배치(한 화면 7:3, 판단 로그 3건)와 제목 문구를 직접 정함']),
        dict(title='판단한 것', size=10.5, body=[
            '• 주제 변경 대신 LogFit 유지 + 에이전트성 보강',
            '• Telegram 1차 + 웹 대시보드 (네이티브 앱 X)',
            '• 녹화일 알림 누락 위험 → 그날만 최소 기온 0℃, 녹화 후 기획안 기준 5℃로 복원',
            '• 공개 저장소는 1커밋으로 정리 후 PR, 병합은 직접 검토',
            '• 세트 단위 처방·자기 회고는 기말로']),
    ])
    y += h + 0.2
    note_box(s, X0, y, CW, [
        P('에이전트가 스스로 한 것', 11.5, 'todo', True, after=3),
        P('작업 중 Hermes가 logfit-coach-agent-development 스킬을 자동 생성·패치하고 크론 설정 스킬을 수정했다. 반대로 "운동 기록은 workout_log.md에 저장"이라는 잘못된 습관도 메모리에 스스로 저장했다 — 자기 개선은 방향을 사람이 확인해야 한다.', 11)])

    # 13. Blockers
    s = new_slide('에이전트 작업 기록 ③', '막힌 곳과 복구')
    y = s.top
    st = lambda label, kind: P(label, 11.5, {'ok': 'ok', 'todo': 'todo'}[kind], True)
    table(s, X0, y, CW, [2.6, 3.0, 3.6, 0.8], ['막힌 곳', '원인', '복구', '상태'], [
        ['"저장"에 일반 대화 에이전트가 답하고 workout_log.md에 파일 저장', '훅이 메시지를 소비하지 못해 LogFit과 일반 에이전트가 둘 다 응답', '게이트웨이 단일 진입점 + event_id 중복 차단, 통합 테스트. 11/6 실환경 기록 저장 정상', st('해결', 'ok')],
        ['Google Calendar 403 → 이후 연결 끊김 오인', 'calendar scope 없음 · 서비스 환경에 node PATH 없음', '재인증 + 실행 경로 지정 → 일정 3건, 운동 가능 시간 44개', st('해결', 'ok')],
        ['"ㅇㅇ" 응답했는데 05:40·05:50 후속 발송 (11/5)', '사용자 응답이 runtime에 기록되지 않아 "응답 없음"으로 판단', 'Telegram 수신 이벤트 기록 → 응답 시 후속 중단 (테스트)', st('해결', 'ok')],
        ['다른 대화의 "승인"이 내 제안에 적용될 수 있음 (교차 검토)', '승인 처리가 선택한 대기 작업 대신 전체 최신 작업을 다시 찾음', '선택한 대기 작업에만 적용, 재현 테스트 추가', st('해결', 'ok')],
        ['확인 대기 중 보낸 요가 기록이 버려짐 (11/6)', '새 메시지를 대기 작업의 답으로 처리', '저장·승인·취소 외 메시지는 기록 처리로 전달', st('해결', 'ok')],
        ["계획 문장이 기록으로 저장, 페이스 6'30 미인식 (11/6)", '계획 표현·날짜·페이스 표기 미지원, 입력창에 계획 저장 없음', '파서 확장 + 계획 등록, 잘못 저장된 데이터는 백업 후 정정', st('해결', 'ok')],
        ['Hermes 보고와 실제가 다름 (PASS인데 실환경 실패)', '단위 테스트만 수행, 게이트웨이 경로 미검증', '"로그 인용 보고", "실환경 재현 후 발송" 규칙 + 다른 에이전트 교차 검토', st('반영', 'todo')],
    ], size=11.5, row_gap=0.1)

    set_part('3')
    # Goal1
    s = new_slide('기말 목표 ① · Agent 기능 강화', '스스로 계획하고, 응답에서 배우고, 사용자가 통제한다')
    y = s.top
    h = cards_row(s, y, [
        dict(label='학습', title='학습 루프 완성', border='teal', size=11, body=[
            '• 수용 · 거절 · 무응답을 조건(날씨 · 요일 · 시간)별로 축적',
            '• 3회 거절 → 다른 종목 · 시간으로 전환',
            '• 거절 이유를 1회 질문 → 메모리에 반영']),
        dict(label='계획', title='계획 자동화', size=11, body=[
            '• 일요일 20:00 다음 주 계획 자동 생성',
            '• 매일 아침 날씨 · 일정 · 컨디션으로 재조정',
            '• Telegram 계획 저장 + 시작 시간 확인 → 승인 후 알림 등록']),
        dict(label='회고', title='자기 회고', size=11, body=[
            '• 주간 리포트: 수용률 · 실행률 · 알림 반응률',
            '• 성과가 낮은 규칙은 개정안을 제안 → 승인 시 반영',
            '• 규칙 변경 이력을 판단 로그에 남김']),
        dict(label='제어', title='사용자 제어', size=11, body=[
            '• 알림 허용 시간 · 최대 후속 횟수',
            '• 일시 중지 · 반복 취소',
            '• 학습된 선호 보기 · 수정 · 삭제']),
    ])
    y += h + 0.25
    note_box(s, X0, y, CW, [
        P('성공 기준 (4주 자기 실험, 개입 전 2주 대비)', 12, 'teal', True, after=5),
        P('제안 수용률 · 계획 대비 실행률 · 무응답률(알림 피로) · 쉰 뒤 운동 재개까지 걸린 일수. 단일 사용자 결과이므로 제품 가설 검증용으로 해석한다.', 11.5)], kind='teal')

    # Goal2
    s = new_slide('기말 목표 ② · 운동 코치 (AI PT)', '개인 트레이너처럼: 목표를 함께 정하고, 처방하고, 관리한다')
    y = s.top
    h = cards_row(s, y, [
        dict(label='01', title='목표 설정', border='teal', size=10.5, body=[
            '• 대화로 목표 · 기한 · 현재 수준 확인',
            '• 예: "12월 말 10km 60분 이내", "주 3회 유산소 + 근력 2회", "체지방률 -2%p"',
            '• 최근 기록으로 현재 수준 진단 (예: 3km · 6:30/km)']),
        dict(label='02', title='주간 계획', size=10.5, body=[
            '• 주간 운동량 증가 10% 이내, 회복일 배치',
            '• 러닝 · 근력 · 요가 종목 균형',
            '• 4주마다 점검 주']),
        dict(label='03', title='세션 처방', size=10.5, body=[
            '• 러닝: 이지 · 템포 · 인터벌 페이스와 거리',
            '• 근력: 지난 최고 무게 기준 램프 세트 (45→65→85→100%)',
            '• 반복 달성 시 +1~2kg, 2주 공백이면 90%로 재시작']),
        dict(label='04', title='관리 · 조정', size=10.5, body=[
            '• 완료 기록 · 페이스 · 신체 기록 추세로 진척률',
            '• 미수행 · 피로 · 통증 → 재조정 또는 보류',
            '• 주간 리포트 + 다음 주 처방']),
    ])
    y += h + 0.22
    lw = 7.3
    tag(s, X0, y, '예시', 'todo')
    s.text(X0 + 0.65, y - 0.01, lw - 0.65, [P('10km 목표 4주 처방 (현재 3km · 6:30/km 기준, 실제 처방은 응답 · 기록으로 조정)', 11, 'muted', True)])
    table(s, X0, y + 0.36, lw, [0.9, 5.4], None, [
        ['1주', '이지 3km × 2회 (7:00/km) + 근력 1회'],
        ['2주', '이지 4km + 인터벌 400m × 4 + 근력 1회'],
        ['3주', '이지 5km + 템포 3km (6:15/km) + 장거리 7km'],
        [P('4주', 11, 'teal', True), P('회복 주 → 일요일 10km 시험 주행 (11/8 조깅 10km 계획처럼 등록 · 관리)', 11, 'ink')],
    ], size=11, row_gap=0.06)
    rx = X0 + lw + 0.25
    rw = CW - lw - 0.25
    card(s, rx, y, rw, title='안전 경계', border='orange', size=11, body=[
        '• 의학적 진단 · 처방이 아님을 명시',
        '• 통증 · 부상 언급 → 해당 부위 보류, 고강도 중단',
        '• 같은 부위 48시간 회피, 한 번에 한 단계만 증가',
        '• "무거웠어" · 피로 → 강도 하향'])

    # Goal3
    s = new_slide('기말 목표 ③ · 추가 제안 2건', '보류에서 끝내지 않는 코치, 증거로 검증되는 에이전트')
    y = s.top
    h = cards_row(s, y, [
        dict(label='제안 1', label_kind='ok', title='날씨 · 일정으로 "오늘 가능한 운동 시간" 찾기', border='teal', size=12.5, body=[
            P([('왜  ', 'teal', True), ('11/7 05시 예보 0℃ → 지금은 알림 보류로 끝난다. 코치라면 대안을 제시해야 한다.', 'body', False)], 12.5, after=10),
            P('• 시간별 예보 × 캘린더 빈 시간으로 오늘 가능한 시간대 탐색 (예: 기온이 오르는 늦은 아침 · 저녁, 아니면 실내 운동)', 12.5, after=5),
            P('• 체감온도(기온 + 바람) 반영', 12.5, after=5),
            P('• 추운 날에도 실제로 운동한 기록 · 응답으로 개인 기온 기준 조정을 제안 → 승인 후 반영', 12.5, after=10),
            P([('측정  ', 'teal', True), ('보류한 날의 대안 수용률, 보류한 날의 운동 실행률', 'body', False)], 12.5)]),
        dict(label='제안 2', label_kind='ok', title='실환경 리플레이 테스트 + 교차 검토', size=12.5, body=[
            P([('왜  ', 'teal', True), ('단위 테스트는 PASS였지만 실사용에서 버그 6건이 나왔다 (11/5 게이트웨이 이중 응답, 11/6 5건).', 'body', False)], 12.5, after=10),
            P('• 실제 Telegram 메시지 · cron 이벤트를 익명화해 시나리오로 저장', 12.5, after=5),
            P('• 매일 자동 재생해서 판단 결과가 바뀌면 알림', 12.5, after=5),
            P('• 큰 변경은 구현한 에이전트와 다른 에이전트가 교차 검토, 보고에는 로그 인용 필수', 12.5, after=10),
            P([('측정  ', 'teal', True), ('실사용에서 발견되는 버그 수, 리플레이 시나리오 수, 회귀 0건 유지', 'body', False)], 12.5)]),
    ])
    y += h + 0.3
    note_box(s, X0, y, CW, [P([('연결  ', 'teal', True), ('제안 1은 ① 학습 루프 · ② AI PT의 개인화로, 제안 2는 ① 자기 회고의 근거 데이터로 이어진다.', 'body', False)], 12.5)], kind='line')

    # Schedule
    s = new_slide('기말 목표 ④ · 일정과 공개 형태', '기말까지의 일정과 공개 형태')
    y = s.top
    h = cards_row(s, y, [
        dict(label='11/7 ~ 11/20', title='Agent 기능 강화', border='teal', size=11, body=[
            '• 학습 루프 · 계획 자동화 · 사용자 제어', '• 제안 2: 리플레이 테스트 · 교차 검토']),
        dict(label='11/21 ~ 12/5', title='운동 코치 (AI PT)', size=11, body=[
            '• 목표 설정 → 주간 계획 → 세션 처방 → 관리', '• 제안 1: 가능한 운동 시간 찾기 · 개인 기준']),
        dict(label='12/6 ~ 12/15', title='평가 · 공개', size=11, body=[
            '• 4주 자기 실험 지표 정리', '• 최종 데모 영상 · 결과 보고서']),
    ])
    y += h + 0.22
    cards_row(s, y, [
        dict(title='공개 형태 (기말)', size=11, body=[
            P([('소스: ', 'ink', True), ('GitHub 공개 저장소 PR #1 완료 (히스토리 정리 · 개인정보 검사)', 'ok', False)], 11, after=4),
            P('스냅샷: 제출 시점 데이터를 담은 읽기 전용 페이지 (GitHub Pages)', 11, after=4),
            P('라이브: 터널 + 비밀번호 + 읽기 전용 API (쓰기 기능 비공개)', 11)]),
        dict(title='소스 공개 체크리스트 (가산점 +2)', border='orange', size=11, body=[
            '• README 실행 방법, LICENSE · .env.example',
            '• gitleaks 비밀정보 검사, 개인 운동 · 식사 기록은 샘플 데이터로 교체',
            P('하지 않을 것: 네이티브 앱, 멀티 에이전트, 음성 인식 — 폐루프 품질이 핵심', 11, 'muted')]),
    ])

    set_part(None)
    # 15. Links
    s = new_slide('링크', '제출물과 증빙')
    y = s.top
    lw = 6.4
    table(s, X0, y, lw, [1.7, 4.0], ['항목', '위치'], [
        ['데모 영상', P('[영상 URL]', 10.5, 'todo', True)],
        ['소스 저장소', 'github.com/jiheyai-bit/logfit-mvp · PR #1 (브랜치 logfit-2-agent)'],
        ['대시보드 (라이브)', P('[ngrok URL · 비밀번호 별도 전달]', 10.5, 'todo', True)],
        ['대시보드 (스냅샷)', P('[GitHub Pages URL]', 10.5, 'todo', True)],
        ['에이전트 작업 기록', 'AGENT_LOG.md · docs/evidence/2026-11-06/live-run-and-fixes.md'],
        ['1차 기획안', 'LogFit 2.0 1차 기획안 (16장)'],
    ], size=10.5)
    rx = X0 + lw + 0.3
    rw = CW - lw - 0.3
    th = table(s, rx, y, rw, [2.6, 0.5, 2.6], ['평가 항목', '배점', '위치'], [
        ['동작하는 MVP (데모)', '5', '6장 영상·라이브 순서, 5장 구현 범위'],
        ['기획안과의 차이', '2', 'PART 1 · 3·4장 달라진 점과 이유'],
        ['검증 결과 3건 이상 + 근거', '4', '7~12장 (날씨 판단·알림·파싱·계획 체인·테스트·화면)'],
        ['에이전트 작업 기록', '4', '13장 시킨 것 · 14장 확인·고친 것 · 15장 막힌 곳'],
        ['앞으로의 계획·공개 형태', '—', 'PART 3 · 16~19장 (Agent 강화 · AI PT · 추가 제안 · 일정)'],
    ], size=10.5)
    note_box(s, X0, 5.35, CW, [
        P('한 문장 요약', 11, 'teal', True, after=4),
        P('LogFit 2.0은 사용자가 기록하길 기다리지 않고, 날씨·일정·기록을 읽어 먼저 제안하고, 그 제안에 대한 응답에서 배우는 운동 코치 에이전트다.', 14, 'ink', True, after=6),
        P([('김지혜 · ', 'muted', False), ('[분반]', 'todo', True), (' · 2026.11.06', 'muted', False)], 11)], kind='teal')


    assert len(SLIDES) == TOTAL, len(SLIDES)


# ---------- output: PPTX ----------
def rgb(key):
    return RGBColor.from_string(C.get(key, key))


def set_run(run, size, color, bold):
    f = run.font
    f.size = Pt(size); f.bold = bold; f.color.rgb = rgb(color); f.name = FONT
    rPr = run._r.get_or_add_rPr()
    for tag_name in ('a:ea', 'a:cs'):
        el = rPr.find(qn(tag_name))
        if el is None:
            el = rPr.makeelement(qn(tag_name), {}); rPr.append(el)
        el.set('typeface', FONT)


def write_pptx(path):
    prs = Presentation()
    prs.slide_width, prs.slide_height = Inches(W), Inches(H)
    blank = prs.slide_layouts[6]
    for s in SLIDES:
        sl = prs.slides.add_slide(blank)
        sl.background.fill.solid(); sl.background.fill.fore_color.rgb = rgb('bg')
        for kind, o in s.ops:
            if kind == 'rect':
                shape = sl.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE if o['radius'] else MSO_SHAPE.RECTANGLE, Inches(o['x']), Inches(o['y']), Inches(o['w']), Inches(o['h']))
                if o['radius']:
                    shape.adjustments[0] = min(0.5, o['radius'] / max(0.01, min(o['w'], o['h'])))
                if o['fill']:
                    shape.fill.solid(); shape.fill.fore_color.rgb = rgb(o['fill'])
                else:
                    shape.fill.background()
                if o['border']:
                    shape.line.color.rgb = rgb(o['border']); shape.line.width = Pt(o['width'])
                else:
                    shape.line.fill.background()
                shape.shadow.inherit = False
                shape.text_frame.text = ''
            elif kind == 'line':
                ln = sl.shapes.add_connector(MSO_CONNECTOR.STRAIGHT, Inches(o['x1']), Inches(o['y1']), Inches(o['x2']), Inches(o['y2']))
                ln.line.color.rgb = rgb(o['color']); ln.line.width = Pt(o['width'])
            elif kind == 'image':
                sl.shapes.add_picture(o['path'], Inches(o['x']), Inches(o['y']), Inches(o['w']), Inches(o['h']))
            elif kind == 'text':
                tb = sl.shapes.add_textbox(Inches(o['x']), Inches(o['y']), Inches(o['w']), Inches(o['h']))
                tf = tb.text_frame
                tf.word_wrap = True; tf.auto_size = MSO_AUTO_SIZE.NONE
                tf.margin_left = tf.margin_right = Inches(PAD_X); tf.margin_top = tf.margin_bottom = Inches(PAD_Y)
                tf.vertical_anchor = {'t': MSO_ANCHOR.TOP, 'm': MSO_ANCHOR.MIDDLE}[o['anchor']]
                for i, p in enumerate(o['paras']):
                    para = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
                    para.alignment = {'l': PP_ALIGN.LEFT, 'c': PP_ALIGN.CENTER, 'r': PP_ALIGN.RIGHT}[p.align]
                    para.line_spacing = 1.0
                    para.space_after = Pt(p.after if i < len(o['paras']) - 1 else 0)
                    if p.bullet:
                        r = para.add_run(); r.text = p.bullet + ' '; set_run(r, p.size, p.runs[0][1], False)
                    for text, color, bold in p.runs:
                        r = para.add_run(); r.text = text; set_run(r, p.size, color, bold)
    prs.save(path)


# ---------- output: preview PNG ----------
def write_previews(folder, scale=110):
    os.makedirs(folder, exist_ok=True)
    def px(v):
        return int(round(v * scale))
    for s in SLIDES:
        img = Image.new('RGB', (px(W), px(H)), '#' + C['bg'])
        d = ImageDraw.Draw(img)
        for kind, o in s.ops:
            if kind == 'rect':
                box = [px(o['x']), px(o['y']), px(o['x'] + o['w']), px(o['y'] + o['h'])]
                d.rounded_rectangle(box, radius=px(o['radius']), fill=('#' + C[o['fill']]) if o['fill'] else None,
                                    outline=('#' + C[o['border']]) if o['border'] else None, width=max(1, int(o['width'] * scale / 72)))
            elif kind == 'line':
                d.line([px(o['x1']), px(o['y1']), px(o['x2']), px(o['y2'])], fill='#' + C[o['color']], width=1)
            elif kind == 'image':
                im = Image.open(o['path']).convert('RGB').resize((max(1, px(o['w'])), max(1, px(o['h']))))
                img.paste(im, (px(o['x']), px(o['y'])))
            elif kind == 'text':
                inner = o['w'] - 2 * PAD_X
                blocks = []
                for i, p in enumerate(o['paras']):
                    lines = wrap(p, inner)
                    blocks.append((p, lines))
                total = sum(len(l) * line_pitch(p.size) for p, l in blocks) + sum(p.after / 72 for p, _ in blocks[:-1])
                y = o['y'] + PAD_Y + ((o['h'] - total - 2 * PAD_Y) / 2 if o['anchor'] == 'm' else 0)
                for bi, (p, lines) in enumerate(blocks):
                    color_of = {}
                    idx = 0
                    if p.bullet:
                        for ch in p.bullet + ' ':
                            color_of[idx] = p.runs[0][1]; idx += 1
                    for text, color, _b in p.runs:
                        for _ in text:
                            color_of[idx] = color; idx += 1
                    pos = 0
                    for line in lines:
                        lw = sum(_char_w(ch, p.size, b) for ch, b in line)
                        x = o['x'] + PAD_X + {'l': 0, 'c': (inner - lw) / 2, 'r': inner - lw}[p.align]
                        for ch, b in line:
                            while pos in color_of and color_of.get(pos) is not None and False:
                                pass
                            col = color_of.get(pos, p.runs[0][1]); pos += 1
                            f = ImageFont.truetype(FONT_FILES[b], max(6, int(round(p.size * scale / 72))))
                            d.text((px(x), px(y)), ch, font=f, fill='#' + C.get(col, col))
                            x += _char_w(ch, p.size, b)
                        y += line_pitch(p.size)
                        # skip the newline / space consumed by wrapping
                    y += p.after / 72
        img.save(os.path.join(folder, f'slide-{s.n:02d}.png'))


if __name__ == '__main__':
    build()
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    write_pptx(OUT)
    print('wrote', OUT, len(SLIDES), 'slides')
    if '--preview' in sys.argv:
        folder = sys.argv[sys.argv.index('--preview') + 1]
        write_previews(folder)
        print('previews in', folder)
    warnings = [w for s in SLIDES for w in s.warnings]
    print('\n'.join(warnings) if warnings else 'no layout warnings')
