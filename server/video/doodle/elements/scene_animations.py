"""
Animated data-scene renderers for the V11 pipeline.

V11 adds "professional" animated scenes on top of the doodle reveal: instead of
asking the image model to *draw* a chart (which the doodle tracer renders as a
shaky sketch), the LLM emits a STRUCTURED scene spec and we animate it natively
here — bars that grow, numbers that count up, lines that draw on — in the same
black-ink-on-whiteboard aesthetic as the doodle beats so they stitch together
seamlessly.

Pure Python (PIL + numpy + moviepy). No Node / browser / extra services, so it
runs unchanged on the Fly worker.

Each renderer returns a moviepy VideoClip of the requested duration. Dispatch via
`render_scene(spec, duration, fps, style)`.

Scene spec (JSON the LLM produces) — bar chart example:
    {
      "type": "bar_chart",
      "title": "Global EV Sales",
      "unit": "M",                       # optional, appended to value labels
      "bars": [
        {"label": "2020", "value": 3.0},
        {"label": "2021", "value": 6.6},
        {"label": "2022", "value": 10.5},
        {"label": "2023", "value": 14.0}
      ]
    }

Line graph example:
    {
      "type": "line_graph",
      "title": "Adoption over time",
      "x_label": "Year", "y_label": "Users (M)",
      "points": [{"x": "2019", "y": 1}, {"x": "2020", "y": 4}, ...]
    }
"""

import os
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from moviepy.editor import VideoClip

WIDTH, HEIGHT = 1920, 1080

# Whiteboard palette. Default is a tasteful "marker on whiteboard" look:
# black ink outlines/text + a small rotating set of muted marker fills.
INK = (28, 28, 30)
PAPER = (255, 255, 255)
MARKER_PALETTE = [
    (45, 108, 223),    # marker blue
    (224, 76, 76),     # marker red
    (38, 166, 91),     # marker green
    (242, 153, 41),    # marker orange
    (142, 84, 209),    # marker purple
    (32, 178, 188),    # marker teal
]

# Font search order. The BUNDLED handwriting font (Patrick Hand, SIL OFL — safe
# to redistribute on the Linux Fly worker) is tried first so charts look the same
# everywhere. macOS dev fonts + common Linux fallbacks follow, PIL's built-in last.
_BUNDLED_FONT = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                             "fonts", "PatrickHand-Regular.ttf")
_FONT_CANDIDATES = [
    _BUNDLED_FONT,
    os.path.expanduser("~/Library/Fonts/Bradley Hand Bold.ttf"),
    "/System/Library/Fonts/Supplemental/Comic Sans MS Bold.ttf",
    "/System/Library/Fonts/Supplemental/Chalkduster.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
]


def _font(size):
    for path in _FONT_CANDIDATES:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size)
            except Exception:
                continue
    return ImageFont.load_default()


# ---------- easing ----------

def ease_out_cubic(p):
    p = min(max(p, 0.0), 1.0)
    return 1.0 - (1.0 - p) ** 3


def ease_in_out(p):
    p = min(max(p, 0.0), 1.0)
    return 3 * p * p - 2 * p * p * p


def _timeline(duration):
    """Shared 3-phase timeline: title/axis intro -> animate -> HOLD finished
    frame. Hold is an absolute floor (>=1.8s) so the completed chart always
    stays on screen long enough to read, even on short (audio-less) beats."""
    hold = max(1.8, 0.18 * duration)
    intro = min(0.18 * duration, 1.0)
    window = max(0.5, duration - intro - hold)
    return intro, window, hold


# ---------- shared helpers ----------

def _is_dark(style):
    return False  # whiteboard scenes are always light; kept for symmetry with doodle


def _text_size(draw, text, font):
    bbox = draw.textbbox((0, 0), text, font=font)
    return bbox[2] - bbox[0], bbox[3] - bbox[1]


def _fmt_value(v, unit):
    # Integer-looking values render without a decimal; otherwise one decimal.
    if abs(v - round(v)) < 1e-6:
        s = f"{int(round(v))}"
    else:
        s = f"{v:.1f}"
    return f"{s}{unit}" if unit else s


def _rough_rect(draw, box, fill, outline, width, jitter):
    """Draw a slightly hand-drawn rectangle. `jitter` is a precomputed list of
    8 (dx,dy) corner offsets kept STABLE across frames so edges don't shimmer."""
    x0, y0, x1, y1 = box
    j = jitter
    pts = [
        (x0 + j[0][0], y0 + j[0][1]),
        (x1 + j[1][0], y0 + j[1][1]),
        (x1 + j[2][0], y1 + j[2][1]),
        (x0 + j[3][0], y1 + j[3][1]),
    ]
    if fill is not None:
        draw.polygon(pts, fill=fill)
    if outline is not None and width > 0:
        draw.line(pts + [pts[0]], fill=outline, width=width, joint="curve")


# ================= BAR CHART =================

def render_bar_chart(spec, duration=6.0, fps=24, style="normal"):
    title = spec.get("title", "")
    unit = spec.get("unit", "")
    bars = spec.get("bars", [])
    if not bars:
        raise ValueError("bar_chart spec has no 'bars'")

    values = [float(b.get("value", 0)) for b in bars]
    labels = [str(b.get("label", "")) for b in bars]
    n = len(bars)
    vmax = max(values) if max(values) > 0 else 1.0

    # Layout
    margin_x = 200
    title_h = 150
    baseline_y = HEIGHT - 180
    top_y = title_h + 120
    plot_h = baseline_y - top_y
    slot_w = (WIDTH - 2 * margin_x) / n
    bar_w = min(slot_w * 0.55, 220)

    title_font = _font(82)
    label_font = _font(46)
    value_font = _font(54)

    # Per-bar colors + stable hand-drawn jitter (seeded so it never shimmers).
    rng = np.random.default_rng(1234)
    colors = [MARKER_PALETTE[i % len(MARKER_PALETTE)] for i in range(n)]
    jitters = [[(float(rng.uniform(-3, 3)), float(rng.uniform(-3, 3))) for _ in range(4)] for _ in range(n)]

    # Timeline: title+axis draw-on, then staggered bar growth, then HOLD.
    intro, grow_window, hold = _timeline(duration)
    # Each bar grows over `bar_grow` secs, staggered by `stagger`.
    stagger = grow_window / (n + 2)
    bar_grow = min(grow_window, stagger * 3)

    def make_frame(t):
        img = Image.new("RGB", (WIDTH, HEIGHT), PAPER)
        d = ImageDraw.Draw(img, "RGBA")

        # --- title (fades/slides in during intro) ---
        title_p = ease_out_cubic(t / max(intro, 0.001))
        if title and title_p > 0.01:
            tw, th = _text_size(d, title, title_font)
            ty = int(70 - 20 * (1 - title_p))
            alpha = int(255 * title_p)
            d.text(((WIDTH - tw) // 2, ty), title, font=title_font,
                   fill=INK + (alpha,))
            # underline sweep
            uw = int(tw * title_p)
            d.line([(WIDTH - tw) // 2, ty + th + 24,
                    (WIDTH - tw) // 2 + uw, ty + th + 24],
                   fill=INK + (alpha,), width=6)

        # --- baseline axis (draws left-to-right during intro) ---
        axis_p = ease_out_cubic(t / max(intro, 0.001))
        ax0 = margin_x - 40
        ax1 = ax0 + int((WIDTH - 2 * margin_x + 80) * axis_p)
        d.line([(ax0, baseline_y), (ax1, baseline_y)], fill=INK, width=7)

        # --- bars ---
        for i in range(n):
            bar_start = intro + i * stagger
            bp = ease_out_cubic((t - bar_start) / max(bar_grow, 0.001))
            if bp <= 0:
                continue
            cur_val = values[i]
            h = (cur_val / vmax) * plot_h * bp
            cx = margin_x + slot_w * (i + 0.5)
            x0 = cx - bar_w / 2
            x1 = cx + bar_w / 2
            y1 = baseline_y
            y0 = baseline_y - h

            fill = colors[i] + (190,)
            _rough_rect(d, (x0, y0, x1, y1), fill=fill, outline=INK,
                        width=5, jitter=jitters[i])

            # counting value label above the bar
            disp = cur_val * bp
            vtxt = _fmt_value(disp, unit)
            vw, vh = _text_size(d, vtxt, value_font)
            d.text((cx - vw / 2, y0 - vh - 28), vtxt, font=value_font, fill=INK)

            # category label under baseline (fades in with the bar)
            lab = labels[i]
            lw, lh = _text_size(d, lab, label_font)
            lab_alpha = int(255 * min(1.0, bp * 1.5))
            d.text((cx - lw / 2, baseline_y + 28), lab, font=label_font,
                   fill=INK + (lab_alpha,))

        return np.array(img)

    return VideoClip(make_frame, duration=duration)


# ================= LINE GRAPH =================

def render_line_graph(spec, duration=6.0, fps=24, style="normal"):
    title = spec.get("title", "")
    pts = spec.get("points", [])
    if len(pts) < 2:
        raise ValueError("line_graph needs >= 2 points")

    xs = [str(p.get("x", i)) for i, p in enumerate(pts)]
    ys = [float(p.get("y", 0)) for p in pts]
    n = len(pts)
    ymax = max(ys) if max(ys) > 0 else 1.0

    margin_x = 220
    title_h = 150
    baseline_y = HEIGHT - 180
    top_y = title_h + 120
    plot_h = baseline_y - top_y
    plot_w = WIDTH - 2 * margin_x

    title_font = _font(82)
    label_font = _font(42)

    accent = MARKER_PALETTE[0]
    coords = []
    for i in range(n):
        px = margin_x + plot_w * (i / (n - 1))
        py = baseline_y - (ys[i] / ymax) * plot_h
        coords.append((px, py))

    # cumulative segment lengths for draw-on
    seg_len = [0.0]
    for i in range(1, n):
        dx = coords[i][0] - coords[i - 1][0]
        dy = coords[i][1] - coords[i - 1][1]
        seg_len.append(seg_len[-1] + (dx * dx + dy * dy) ** 0.5)
    total_len = seg_len[-1] if seg_len[-1] > 0 else 1.0

    intro, draw_window, hold = _timeline(duration)

    def make_frame(t):
        img = Image.new("RGB", (WIDTH, HEIGHT), PAPER)
        d = ImageDraw.Draw(img, "RGBA")

        title_p = ease_out_cubic(t / max(intro, 0.001))
        if title and title_p > 0.01:
            tw, th = _text_size(d, title, title_font)
            alpha = int(255 * title_p)
            d.text(((WIDTH - tw) // 2, 70), title, font=title_font, fill=INK + (alpha,))

        # axes
        axis_p = ease_out_cubic(t / max(intro, 0.001))
        d.line([(margin_x - 40, baseline_y),
                (margin_x - 40 + int((plot_w + 80) * axis_p), baseline_y)], fill=INK, width=6)
        d.line([(margin_x - 40, baseline_y),
                (margin_x - 40, baseline_y - int(plot_h * axis_p) - 20)], fill=INK, width=6)

        # line draw-on
        draw_p = ease_in_out((t - intro) / max(draw_window, 0.001))
        target = total_len * draw_p
        path = [coords[0]]
        last = coords[0]
        for i in range(1, n):
            if seg_len[i] <= target:
                path.append(coords[i])
                last = coords[i]
            else:
                need = target - seg_len[i - 1]
                frac = need / max(seg_len[i] - seg_len[i - 1], 0.001)
                ix = coords[i - 1][0] + (coords[i][0] - coords[i - 1][0]) * frac
                iy = coords[i - 1][1] + (coords[i][1] - coords[i - 1][1]) * frac
                path.append((ix, iy))
                last = (ix, iy)
                break
        if len(path) >= 2:
            d.line(path, fill=accent + (255,), width=8, joint="curve")
        # leading dot + value
        d.ellipse([last[0] - 12, last[1] - 12, last[0] + 12, last[1] + 12], fill=accent)

        # x labels fade in progressively
        for i in range(n):
            reveal = 1.0 if seg_len[i] <= target else 0.0
            if reveal:
                lw, lh = _text_size(d, xs[i], label_font)
                d.text((coords[i][0] - lw / 2, baseline_y + 24), xs[i], font=label_font, fill=INK)

        return np.array(img)

    return VideoClip(make_frame, duration=duration)


# ================= DONUT / PIE CHART =================

def render_donut_chart(spec, duration=6.0, fps=24, style="normal"):
    title = spec.get("title", "")
    slices = spec.get("slices") or spec.get("bars") or []
    if not slices:
        raise ValueError("donut_chart needs 'slices'")
    labels = [str(s.get("label", "")) for s in slices]
    values = [max(0.0, float(s.get("value", 0))) for s in slices]
    total = sum(values) or 1.0
    n = len(slices)
    colors = [MARKER_PALETTE[i % len(MARKER_PALETTE)] for i in range(n)]

    title_font = _font(80)
    label_font = _font(40)
    center_font = _font(60)

    cx, cy = WIDTH // 2, HEIGHT // 2 + 70
    R = 320
    r = 170  # donut hole
    intro, sweep_window, hold = _timeline(duration)

    # slice angle ranges, starting at top (-90 deg), clockwise
    starts, ends = [], []
    a = -90.0
    for v in values:
        span = (v / total) * 360.0
        starts.append(a)
        ends.append(a + span)
        a += span

    def make_frame(t):
        img = Image.new("RGB", (WIDTH, HEIGHT), PAPER)
        d = ImageDraw.Draw(img, "RGBA")

        title_p = ease_out_cubic(t / max(intro, 0.001))
        if title and title_p > 0.01:
            tw, th = _text_size(d, title, title_font)
            d.text(((WIDTH - tw) // 2, 60), title, font=title_font, fill=INK + (int(255 * title_p),))

        sweep_p = ease_in_out((t - intro) / max(sweep_window, 0.001))
        swept_to = -90.0 + 360.0 * sweep_p

        box = [cx - R, cy - R, cx + R, cy + R]
        for i in range(n):
            a0, a1 = starts[i], ends[i]
            draw_a1 = min(a1, swept_to)
            if draw_a1 <= a0:
                continue
            d.pieslice(box, a0, draw_a1, fill=colors[i] + (210,), outline=INK, width=4)

        # punch the donut hole
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=PAPER, outline=INK, width=4)

        # center label: biggest slice % (or a provided center label)
        center_label = spec.get("center_label")
        if not center_label:
            bi = int(np.argmax(values))
            center_label = f"{values[bi] / total * 100:.0f}%"
        cw, ch = _text_size(d, str(center_label), center_font)
        d.text((cx - cw / 2, cy - ch / 2), str(center_label), font=center_font, fill=INK)

        # slice labels appear once their slice is fully swept
        for i in range(n):
            if swept_to < ends[i] - 0.5:
                continue
            mid = np.radians((starts[i] + ends[i]) / 2)
            lx = cx + (R + 60) * np.cos(mid)
            ly = cy + (R + 60) * np.sin(mid)
            txt = f"{labels[i]} {values[i] / total * 100:.0f}%"
            lw, lh = _text_size(d, txt, label_font)
            d.text((lx - lw / 2, ly - lh / 2), txt, font=label_font, fill=INK)

        return np.array(img)

    return VideoClip(make_frame, duration=duration)


# ================= STAT COUNTER (one big number) =================

def render_stat_counter(spec, duration=6.0, fps=24, style="normal"):
    title = spec.get("title", "")
    value = float(spec.get("value", 0))
    unit = spec.get("unit", "")
    prefix = spec.get("prefix", "")
    caption = spec.get("caption", "")
    decimals = 1 if abs(value - round(value)) > 1e-6 else 0

    title_font = _font(72)
    big_font = _font(260)
    cap_font = _font(54)
    accent = MARKER_PALETTE[spec.get("color_index", 0) % len(MARKER_PALETTE)]

    intro, count_window, hold = _timeline(duration)

    def make_frame(t):
        img = Image.new("RGB", (WIDTH, HEIGHT), PAPER)
        d = ImageDraw.Draw(img, "RGBA")

        # anchor="mm" centers on the point — robust against PIL's tight bbox
        # height for very large digit-only strings.
        title_p = ease_out_cubic(t / max(intro, 0.001))
        if title and title_p > 0.01:
            d.text((WIDTH // 2, 220), title, font=title_font,
                   fill=INK + (int(255 * title_p),), anchor="mm")

        cp = ease_out_cubic((t - intro) / max(count_window, 0.001))
        num = f"{prefix}{value * cp:.{decimals}f}{unit}"
        d.text((WIDTH // 2, HEIGHT // 2 - 20), num, font=big_font, fill=accent, anchor="mm")

        if caption:
            cap_p = min(1.0, max(0.0, (t - intro - count_window * 0.5) / max(count_window * 0.5, 0.001)))
            if cap_p > 0.01:
                d.text((WIDTH // 2, HEIGHT // 2 + 230), caption, font=cap_font,
                       fill=INK + (int(255 * cap_p),), anchor="mm")
        return np.array(img)

    return VideoClip(make_frame, duration=duration)


# ================= COMPARISON (A vs B) =================

def render_comparison(spec, duration=6.0, fps=24, style="normal"):
    title = spec.get("title", "")
    left = spec.get("left", {})
    right = spec.get("right", {})
    lv, rv = float(left.get("value", 0)), float(right.get("value", 0))
    lu, ru = left.get("unit", ""), right.get("unit", "")
    ld = 1 if abs(lv - round(lv)) > 1e-6 else 0
    rd = 1 if abs(rv - round(rv)) > 1e-6 else 0

    title_font = _font(78)
    big_font = _font(200)
    lab_font = _font(58)
    vs_font = _font(90)

    intro, count_window, hold = _timeline(duration)
    lx, rx = WIDTH // 4, WIDTH * 3 // 4

    def make_frame(t):
        img = Image.new("RGB", (WIDTH, HEIGHT), PAPER)
        d = ImageDraw.Draw(img, "RGBA")

        title_p = ease_out_cubic(t / max(intro, 0.001))
        if title and title_p > 0.01:
            d.text((WIDTH // 2, 130), title, font=title_font,
                   fill=INK + (int(255 * title_p),), anchor="mm")

        # divider draws down
        dp = ease_out_cubic(t / max(intro, 0.001))
        d.line([(WIDTH // 2, 260), (WIDTH // 2, 260 + int((HEIGHT - 440) * dp))], fill=INK, width=5)

        cp = ease_out_cubic((t - intro) / max(count_window, 0.001))
        for cx_, val, unit, dec, label, color in [
            (lx, lv, lu, ld, left.get("label", ""), MARKER_PALETTE[0]),
            (rx, rv, ru, rd, right.get("label", ""), MARKER_PALETTE[1]),
        ]:
            num = f"{val * cp:.{dec}f}{unit}"
            d.text((cx_, HEIGHT // 2 - 30), num, font=big_font, fill=color, anchor="mm")
            d.text((cx_, HEIGHT // 2 + 170), label, font=lab_font, fill=INK, anchor="mm")

        d.text((WIDTH // 2, HEIGHT // 2 - 30), "vs", font=vs_font, fill=INK, anchor="mm")
        return np.array(img)

    return VideoClip(make_frame, duration=duration)


# ================= HORIZONTAL RANKING BARS =================

def render_ranking_bars(spec, duration=6.0, fps=24, style="normal"):
    title = spec.get("title", "")
    unit = spec.get("unit", "")
    items = spec.get("items") or spec.get("bars") or []
    if not items:
        raise ValueError("ranking_bars needs 'items'")
    labels = [str(i.get("label", "")) for i in items]
    values = [float(i.get("value", 0)) for i in items]
    n = len(items)
    vmax = max(values) if max(values) > 0 else 1.0
    colors = [MARKER_PALETTE[i % len(MARKER_PALETTE)] for i in range(n)]

    title_font = _font(78)
    label_font = _font(46)
    value_font = _font(46)

    top = 220
    left_x = 480           # bars start after the label column
    max_bar_w = WIDTH - left_x - 260
    row_h = (HEIGHT - top - 80) / n
    bar_h = min(row_h * 0.6, 110)

    intro, grow_window, hold = _timeline(duration)
    stagger = grow_window / (n + 2)
    bar_grow = min(grow_window, stagger * 3)

    def make_frame(t):
        img = Image.new("RGB", (WIDTH, HEIGHT), PAPER)
        d = ImageDraw.Draw(img, "RGBA")

        title_p = ease_out_cubic(t / max(intro, 0.001))
        if title and title_p > 0.01:
            tw, th = _text_size(d, title, title_font)
            d.text(((WIDTH - tw) // 2, 70), title, font=title_font, fill=INK + (int(255 * title_p),))

        for i in range(n):
            cy = top + row_h * (i + 0.5)
            # label (right-aligned in the label column), fades with the bar
            bp = ease_out_cubic((t - (intro + i * stagger)) / max(bar_grow, 0.001))
            lab_alpha = int(255 * min(1.0, max(0.0, bp) * 1.5))
            lw, lh = _text_size(d, labels[i], label_font)
            d.text((left_x - 40 - lw, cy - lh / 2), labels[i], font=label_font, fill=INK + (lab_alpha,))
            if bp <= 0:
                continue
            w = (values[i] / vmax) * max_bar_w * bp
            box = [left_x, cy - bar_h / 2, left_x + w, cy + bar_h / 2]
            jit = [(0, 0)] * 4
            _rough_rect(d, box, fill=colors[i] + (200,), outline=INK, width=4, jitter=jit)
            vtxt = _fmt_value(values[i] * bp, unit)
            vw, vh = _text_size(d, vtxt, value_font)
            d.text((left_x + w + 20, cy - vh / 2), vtxt, font=value_font, fill=INK)
        return np.array(img)

    return VideoClip(make_frame, duration=duration)


# ---------- hand-drawn sketch primitives (also used for annotations) ----------

def _sketch_ellipse(d, box, progress, color, width=9):
    """Hand-drawn ellipse that draws on as progress goes 0->1 (slight wobble)."""
    x0, y0, x1, y1 = box
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    rx, ry = (x1 - x0) / 2, (y1 - y0) / 2
    overshoot = 1.05
    steps = max(2, int(90 * progress * overshoot))
    start = -np.pi / 2
    pts = []
    for k in range(steps + 1):
        ang = start + (2 * np.pi * overshoot) * (k / 90)
        wob = 1 + 0.018 * np.sin(ang * 3)
        pts.append((cx + rx * wob * np.cos(ang), cy + ry * wob * np.sin(ang)))
    if len(pts) >= 2:
        d.line(pts, fill=color, width=width, joint="curve")


def _sketch_arrow(d, p0, p1, progress, color, width=7, head=28, curve=0.0):
    """Straight (or slightly curved) arrow that grows from p0 toward p1."""
    x0, y0 = p0
    x1, y1 = p1
    progress = min(max(progress, 0.0), 1.0)
    cx = x0 + (x1 - x0) * progress
    cy = y0 + (y1 - y0) * progress
    if curve:
        mx, my = (x0 + x1) / 2, (y0 + y1) / 2 - curve
        pts = [(x0 + (mx - x0) * min(1, progress * 2), y0 + (my - y0) * min(1, progress * 2)),
               (cx, cy)] if progress < 0.5 else [(x0, y0), (mx, my), (cx, cy)]
        d.line(pts, fill=color, width=width, joint="curve")
    else:
        d.line([(x0, y0), (cx, cy)], fill=color, width=width, joint="curve")
    if progress >= 0.98:
        ang = np.arctan2(y1 - y0, x1 - x0)
        for da in (-0.45, 0.45):
            d.line([(x1, y1), (x1 - head * np.cos(ang - da), y1 - head * np.sin(ang - da))],
                   fill=color, width=width)


def _sketch_check(d, cx, cy, s, progress, color, width=10):
    """Animated checkmark centered at (cx,cy), size s."""
    p1 = (cx - s, cy)
    p2 = (cx - s * 0.25, cy + s * 0.7)
    p3 = (cx + s, cy - s * 0.7)
    if progress < 0.5:
        f = progress / 0.5
        d.line([p1, (p1[0] + (p2[0] - p1[0]) * f, p1[1] + (p2[1] - p1[1]) * f)], fill=color, width=width, joint="curve")
    else:
        f = (progress - 0.5) / 0.5
        d.line([p1, p2, (p2[0] + (p3[0] - p2[0]) * f, p2[1] + (p3[1] - p2[1]) * f)], fill=color, width=width, joint="curve")


def _sketch_cross(d, cx, cy, s, progress, color, width=10):
    if progress > 0:
        f = min(1, progress / 0.5)
        d.line([(cx - s, cy - s), (cx - s + 2 * s * f, cy - s + 2 * s * f)], fill=color, width=width)
    if progress > 0.5:
        f = (progress - 0.5) / 0.5
        d.line([(cx + s, cy - s), (cx + s - 2 * s * f, cy - s + 2 * s * f)], fill=color, width=width)


def _person_icon(d, cx, cy, h, color, outline=INK):
    """A simple person glyph (head + shoulders) ~h tall, centered at (cx,cy)."""
    head_r = h * 0.22
    hy = cy - h * 0.28
    d.ellipse([cx - head_r, hy - head_r, cx + head_r, hy + head_r], fill=color, outline=outline, width=3)
    bw = h * 0.5
    by0 = hy + head_r + h * 0.04
    by1 = cy + h * 0.45
    d.pieslice([cx - bw / 2, by0, cx + bw / 2, by1 + (by1 - by0)], 180, 360, fill=color, outline=outline, width=3)


# ================= PROCESS FLOW (steps 1->2->3) =================

def render_process_flow(spec, duration=6.0, fps=24, style="normal"):
    title = spec.get("title", "")
    steps = spec.get("steps") or spec.get("items") or []
    n = len(steps)
    if not n:
        raise ValueError("process_flow needs 'steps'")
    title_font, num_font, lab_font = _font(76), _font(60), _font(40)
    intro, window, hold = _timeline(duration)
    cy = HEIGHT // 2
    margin = 260
    xs = [WIDTH // 2] if n == 1 else [margin + (WIDTH - 2 * margin) * (i / (n - 1)) for i in range(n)]
    R = min(80, (WIDTH - 2 * margin) / max(n, 1) / 2.6)
    per = window / max(n, 1)

    def label_of(s):
        return str(s.get("label", "") if isinstance(s, dict) else s)

    def make_frame(t):
        img = Image.new("RGB", (WIDTH, HEIGHT), PAPER)
        d = ImageDraw.Draw(img, "RGBA")
        tp = ease_out_cubic(t / max(intro, 0.001))
        if title and tp > 0.01:
            d.text((WIDTH // 2, 120), title, font=title_font, fill=INK + (int(255 * tp),), anchor="mm")
        for i in range(n):
            if i > 0:
                ap = ease_out_cubic((t - (intro + (i - 0.5) * per)) / max(per * 0.6, 0.001))
                if ap > 0:
                    _sketch_arrow(d, (xs[i - 1] + R + 12, cy), (xs[i] - R - 12, cy), min(1, ap), INK, width=6)
            sp = ease_out_cubic((t - (intro + i * per)) / max(per * 0.9, 0.001))
            if sp <= 0:
                continue
            col = MARKER_PALETTE[i % len(MARKER_PALETTE)]
            r = int(R * min(1, sp))
            d.ellipse([xs[i] - r, cy - r, xs[i] + r, cy + r], fill=col + (215,), outline=INK, width=5)
            d.text((xs[i], cy), str(i + 1), font=num_font, fill=(255, 255, 255, 255), anchor="mm")
            d.text((xs[i], cy + R + 54), label_of(steps[i]), font=lab_font,
                   fill=INK + (int(255 * min(1, sp)),), anchor="mm")
        return np.array(img)

    return VideoClip(make_frame, duration=duration)


# ================= TIMELINE =================

def render_timeline(spec, duration=6.0, fps=24, style="normal"):
    title = spec.get("title", "")
    events = spec.get("events") or spec.get("items") or []
    n = len(events)
    if not n:
        raise ValueError("timeline needs 'events'")
    title_font, date_font, lab_font = _font(74), _font(48), _font(36)
    intro, window, hold = _timeline(duration)
    cy = HEIGHT // 2
    margin = 240
    xs = [WIDTH // 2] if n == 1 else [margin + (WIDTH - 2 * margin) * (i / (n - 1)) for i in range(n)]

    def make_frame(t):
        img = Image.new("RGB", (WIDTH, HEIGHT), PAPER)
        d = ImageDraw.Draw(img, "RGBA")
        tp = ease_out_cubic(t / max(intro, 0.001))
        if title and tp > 0.01:
            d.text((WIDTH // 2, 120), title, font=title_font, fill=INK + (int(255 * tp),), anchor="mm")
        lp = ease_in_out((t - intro) / max(window, 0.001))
        x_end = margin + (WIDTH - 2 * margin) * lp
        d.line([(margin, cy), (max(margin, x_end), cy)], fill=INK, width=7)
        for i in range(n):
            if xs[i] > x_end + 2:
                continue
            col = MARKER_PALETTE[i % len(MARKER_PALETTE)]
            d.ellipse([xs[i] - 17, cy - 17, xs[i] + 17, cy + 17], fill=col, outline=INK, width=4)
            ev = events[i]
            date = str(ev.get("date", "") if isinstance(ev, dict) else "")
            lab = str(ev.get("label", "") if isinstance(ev, dict) else ev)
            up = (i % 2 == 0)
            d.text((xs[i], cy - 70 if up else cy + 70), date, font=date_font, fill=INK, anchor="mm")
            d.text((xs[i], cy - 130 if up else cy + 130), lab, font=lab_font, fill=INK, anchor="mm")
        return np.array(img)

    return VideoClip(make_frame, duration=duration)


# ================= CYCLE (circular flow) =================

def render_cycle(spec, duration=6.0, fps=24, style="normal"):
    title = spec.get("title", "")
    steps = spec.get("steps") or spec.get("items") or []
    n = len(steps)
    if n < 2:
        raise ValueError("cycle needs >= 2 steps")
    title_font, num_font, lab_font = _font(72), _font(54), _font(38)
    intro, window, hold = _timeline(duration)
    cx, cy = WIDTH // 2, HEIGHT // 2 + 60
    CR, NR = 290, 66
    angs = [-90 + 360 * i / n for i in range(n)]
    per = window / max(n, 1)
    gap_deg = np.degrees((NR + 26) / CR)

    def pos(a):
        return (cx + CR * np.cos(np.radians(a)), cy + CR * np.sin(np.radians(a)))

    def make_frame(t):
        img = Image.new("RGB", (WIDTH, HEIGHT), PAPER)
        d = ImageDraw.Draw(img, "RGBA")
        tp = ease_out_cubic(t / max(intro, 0.001))
        if title and tp > 0.01:
            d.text((WIDTH // 2, 90), title, font=title_font, fill=INK + (int(255 * tp),), anchor="mm")
        for i in range(n):
            ap = ease_out_cubic((t - (intro + (i + 0.4) * per)) / max(per * 0.6, 0.001))
            if ap > 0:
                a0, a1 = angs[i] + gap_deg, angs[i] + 360 / n - gap_deg
                arc = []
                steps_n = max(2, int(24 * ap))
                for k in range(steps_n + 1):
                    a = a0 + (a1 - a0) * (k / max(1, int(24)))
                    if a > a0 + (a1 - a0) * ap:
                        break
                    arc.append((cx + CR * np.cos(np.radians(a)), cy + CR * np.sin(np.radians(a))))
                if len(arc) >= 2:
                    d.line(arc, fill=INK, width=6, joint="curve")
                    if ap >= 0.97:
                        ex, ey = arc[-1]
                        tang = np.radians(a1) + np.pi / 2
                        for da in (-0.5, 0.5):
                            d.line([(ex, ey), (ex - 26 * np.cos(tang - da), ey - 26 * np.sin(tang - da))],
                                   fill=INK, width=6)
            sp = ease_out_cubic((t - (intro + i * per)) / max(per * 0.9, 0.001))
            if sp <= 0:
                continue
            x, y = pos(angs[i])
            r = int(NR * min(1, sp))
            col = MARKER_PALETTE[i % len(MARKER_PALETTE)]
            d.ellipse([x - r, y - r, x + r, y + r], fill=col + (215,), outline=INK, width=5)
            d.text((x, y), str(i + 1), font=num_font, fill=(255, 255, 255, 255), anchor="mm")
            cosa = np.cos(np.radians(angs[i]))
            lx = cx + (CR + NR + 30) * cosa
            ly = cy + (CR + NR + 30) * np.sin(np.radians(angs[i]))
            lab = str(steps[i].get("label", "") if isinstance(steps[i], dict) else steps[i])
            # Anchor side labels away from the node so long text never overlaps it:
            # right-half nodes get left-anchored text, left-half right-anchored.
            if cosa > 0.25:
                anchor = "lm"
            elif cosa < -0.25:
                anchor = "rm"
            else:
                anchor = "mm"
            d.text((lx, ly), lab, font=lab_font, fill=INK + (int(255 * min(1, sp)),), anchor=anchor)
        return np.array(img)

    return VideoClip(make_frame, duration=duration)


# ================= PYRAMID / FUNNEL =================

def render_pyramid(spec, duration=6.0, fps=24, style="normal"):
    title = spec.get("title", "")
    levels = spec.get("levels") or spec.get("items") or []
    shape = spec.get("shape") or ("funnel" if spec.get("type") == "funnel" else "pyramid")
    n = len(levels)
    if not n:
        raise ValueError("pyramid needs 'levels'")
    title_font, lab_font = _font(74), _font(46)
    intro, window, hold = _timeline(duration)
    top, bottom = 250, HEIGHT - 150
    cxc = WIDTH // 2
    maxw, minw = 980, 240
    bh = (bottom - top) / n
    per = window / max(n, 1)

    def width_at(frac):
        if shape == "funnel":
            return maxw - (maxw - minw) * frac
        return minw + (maxw - minw) * frac

    def make_frame(t):
        img = Image.new("RGB", (WIDTH, HEIGHT), PAPER)
        d = ImageDraw.Draw(img, "RGBA")
        tp = ease_out_cubic(t / max(intro, 0.001))
        if title and tp > 0.01:
            d.text((WIDTH // 2, 120), title, font=title_font, fill=INK + (int(255 * tp),), anchor="mm")
        for i in range(n):
            sp = ease_out_cubic((t - (intro + i * per)) / max(per * 0.9, 0.001))
            if sp <= 0:
                continue
            wt = width_at(i / n)
            wb = width_at((i + 1) / n)
            y0 = top + i * bh
            y1 = top + (i + 1) * bh - 8
            col = MARKER_PALETTE[i % len(MARKER_PALETTE)]
            a = int(215 * min(1, sp))
            poly = [(cxc - wt / 2, y0), (cxc + wt / 2, y0), (cxc + wb / 2, y1), (cxc - wb / 2, y1)]
            d.polygon(poly, fill=col + (a,), outline=INK)
            d.line(poly + [poly[0]], fill=INK + (a,), width=4)
            lab = str(levels[i].get("label", "") if isinstance(levels[i], dict) else levels[i])
            d.text((cxc, (y0 + y1) / 2), lab, font=lab_font, fill=(255, 255, 255, a), anchor="mm")
        return np.array(img)

    return VideoClip(make_frame, duration=duration)


# ================= VENN =================

def render_venn(spec, duration=6.0, fps=24, style="normal"):
    title = spec.get("title", "")
    sets = spec.get("sets") or spec.get("items") or []
    n = len(sets)
    if n < 2:
        raise ValueError("venn needs 2-3 sets")
    n = min(n, 3)
    title_font, lab_font, ov_font = _font(74), _font(48), _font(40)
    intro, window, hold = _timeline(duration)
    cx0 = WIDTH // 2
    if n == 2:
        cy = HEIGHT // 2 + 50
        R = 270
        centers = [(cx0 - 160, cy), (cx0 + 160, cy)]
        # labels sit just OUTSIDE each circle (right-/left-anchored), never over the title
        lab_pts = [(cx0 - 160 - R - 18, cy), (cx0 + 160 + R + 18, cy)]
        lab_anchors = ["rm", "lm"]
    else:
        cy = HEIGHT // 2 + 70           # lowered so the top circle + its label clear the title
        R = 235
        centers = [(cx0, cy - 150), (cx0 - 200, cy + 135), (cx0 + 200, cy + 135)]
        lab_pts = [(cx0, cy - 150 - R - 42),            # above top circle (below title)
                   (cx0 - 200, cy + 135 + R + 40),      # below bottom-left circle
                   (cx0 + 200, cy + 135 + R + 40)]      # below bottom-right circle
        lab_anchors = ["mm", "mm", "mm"]

    def make_frame(t):
        img = Image.new("RGB", (WIDTH, HEIGHT), PAPER)
        d = ImageDraw.Draw(img, "RGBA")
        tp = ease_out_cubic(t / max(intro, 0.001))
        if title and tp > 0.01:
            d.text((cx0, 70), title, font=title_font, fill=INK + (int(255 * tp),), anchor="mm")
        for i in range(n):
            sp = ease_out_cubic((t - (intro + i * (window / n) * 0.6)) / max(window * 0.6, 0.001))
            if sp <= 0:
                continue
            r = int(R * min(1, sp))
            ccx, ccy = centers[i]
            col = MARKER_PALETTE[i % len(MARKER_PALETTE)]
            d.ellipse([ccx - r, ccy - r, ccx + r, ccy + r], fill=col + (90,), outline=INK, width=5)
            lab = str(sets[i].get("label", "") if isinstance(sets[i], dict) else sets[i])
            d.text(lab_pts[i], lab, font=lab_font, fill=INK + (int(255 * min(1, sp)),), anchor=lab_anchors[i])
        ov = spec.get("overlap_label")
        if ov and ease_out_cubic((t - intro - window * 0.6) / max(window * 0.4, 0.001)) > 0.1:
            mid = (sum(c[0] for c in centers) / n, sum(c[1] for c in centers) / n)
            d.text(mid, str(ov), font=ov_font, fill=INK, anchor="mm")
        return np.array(img)

    return VideoClip(make_frame, duration=duration)


# ================= PICTOGRAPH (proportion via icons) =================

def render_pictograph(spec, duration=6.0, fps=24, style="normal"):
    title = spec.get("title", "")
    total = int(spec.get("total", 10))
    filled = float(spec.get("filled", spec.get("value", total)))
    caption = spec.get("caption", "")
    total = max(1, min(total, 20))
    per_row = spec.get("per_row", 5 if total <= 10 else 10)
    rows = int(np.ceil(total / per_row))
    title_font, cap_font = _font(74), _font(48)
    intro, window, hold = _timeline(duration)
    accent = MARKER_PALETTE[spec.get("color_index", 0) % len(MARKER_PALETTE)]
    empty = (200, 200, 205)
    cell = 150
    grid_w = per_row * cell
    grid_h = rows * cell
    ox = (WIDTH - grid_w) // 2 + cell // 2
    oy = (HEIGHT - grid_h) // 2 + cell // 2 + 30

    def make_frame(t):
        img = Image.new("RGB", (WIDTH, HEIGHT), PAPER)
        d = ImageDraw.Draw(img, "RGBA")
        tp = ease_out_cubic(t / max(intro, 0.001))
        if title and tp > 0.01:
            d.text((WIDTH // 2, 120), title, font=title_font, fill=INK + (int(255 * tp),), anchor="mm")
        prog = ease_out_cubic((t - intro) / max(window, 0.001))
        shown = filled * prog
        for i in range(total):
            r, c = divmod(i, per_row)
            ix = ox + c * cell
            iy = oy + r * cell
            col = accent if (i + 1) <= shown else empty
            _person_icon(d, ix, iy, cell * 0.8, col)
        if caption:
            d.text((WIDTH // 2, HEIGHT - 90), caption, font=cap_font, fill=INK, anchor="mm")
        return np.array(img)

    return VideoClip(make_frame, duration=duration)


# ================= BULLET LIST =================

def render_bullet_list(spec, duration=6.0, fps=24, style="normal"):
    title = spec.get("title", "")
    bullets = spec.get("bullets") or spec.get("items") or []
    n = len(bullets)
    if not n:
        raise ValueError("bullet_list needs 'bullets'")
    title_font, b_font = _font(80), _font(56)
    intro, window, hold = _timeline(duration)
    per = window / max(n, 1)
    top = 320
    row_h = min(140, (HEIGHT - top - 100) / n)
    left = 360

    def make_frame(t):
        img = Image.new("RGB", (WIDTH, HEIGHT), PAPER)
        d = ImageDraw.Draw(img, "RGBA")
        tp = ease_out_cubic(t / max(intro, 0.001))
        if title and tp > 0.01:
            d.text((WIDTH // 2, 150), title, font=title_font, fill=INK + (int(255 * tp),), anchor="mm")
        for i in range(n):
            sp = ease_out_cubic((t - (intro + i * per)) / max(per * 0.8, 0.001))
            if sp <= 0:
                continue
            y = top + i * row_h + row_h / 2
            col = MARKER_PALETTE[i % len(MARKER_PALETTE)]
            dx = int(40 * (1 - min(1, sp)))  # slide in
            d.ellipse([left - 60 - dx, y - 16, left - 28 - dx, y + 16], fill=col + (int(255 * min(1, sp)),))
            txt = str(bullets[i].get("text", "") if isinstance(bullets[i], dict) else bullets[i])
            d.text((left - dx, y), txt, font=b_font, fill=INK + (int(255 * min(1, sp)),), anchor="lm")
        return np.array(img)

    return VideoClip(make_frame, duration=duration)


# ================= CHECKLIST (check / cross) =================

def render_checklist(spec, duration=6.0, fps=24, style="normal"):
    title = spec.get("title", "")
    items = spec.get("items") or spec.get("bullets") or []
    n = len(items)
    if not n:
        raise ValueError("checklist needs 'items'")
    title_font, b_font = _font(80), _font(54)
    intro, window, hold = _timeline(duration)
    per = window / max(n, 1)
    top = 320
    row_h = min(140, (HEIGHT - top - 100) / n)
    left = 380
    GREEN = (38, 166, 91)
    RED = (224, 76, 76)

    def make_frame(t):
        img = Image.new("RGB", (WIDTH, HEIGHT), PAPER)
        d = ImageDraw.Draw(img, "RGBA")
        tp = ease_out_cubic(t / max(intro, 0.001))
        if title and tp > 0.01:
            d.text((WIDTH // 2, 150), title, font=title_font, fill=INK + (int(255 * tp),), anchor="mm")
        for i in range(n):
            sp = ease_out_cubic((t - (intro + i * per)) / max(per * 0.85, 0.001))
            if sp <= 0:
                continue
            y = top + i * row_h + row_h / 2
            it = items[i]
            good = bool(it.get("good", True)) if isinstance(it, dict) else True
            txt = str(it.get("text", "") if isinstance(it, dict) else it)
            if good:
                _sketch_check(d, left - 70, y, 34, min(1, sp), GREEN, width=12)
            else:
                _sketch_cross(d, left - 70, y, 30, min(1, sp), RED, width=12)
            d.text((left, y), txt, font=b_font, fill=INK + (int(255 * min(1, sp)),), anchor="lm")
        return np.array(img)

    return VideoClip(make_frame, duration=duration)


# ================= TITLE / QUOTE CARD =================

def render_title_card(spec, duration=5.0, fps=24, style="normal"):
    title = spec.get("title", "")
    subtitle = spec.get("subtitle", spec.get("caption", ""))
    intro, window, hold = _timeline(duration)
    big_font, sub_font = _font(120), _font(56)

    def make_frame(t):
        img = Image.new("RGB", (WIDTH, HEIGHT), PAPER)
        d = ImageDraw.Draw(img, "RGBA")
        p = ease_out_cubic(t / max(intro + window * 0.4, 0.001))
        alpha = int(255 * min(1, p))
        yo = int(30 * (1 - min(1, p)))
        if title:
            d.text((WIDTH // 2, HEIGHT // 2 - 30 + yo), title, font=big_font, fill=INK + (alpha,), anchor="mm")
            # underline sweep
            bbox = d.textbbox((0, 0), title, font=big_font)
            tw = bbox[2] - bbox[0]
            uw = int(tw * min(1, p))
            uy = HEIGHT // 2 + 60
            d.line([(WIDTH // 2 - tw // 2, uy), (WIDTH // 2 - tw // 2 + uw, uy)], fill=MARKER_PALETTE[0], width=8)
        if subtitle:
            sp = ease_out_cubic((t - intro) / max(window, 0.001))
            d.text((WIDTH // 2, HEIGHT // 2 + 140), subtitle, font=sub_font,
                   fill=INK + (int(255 * min(1, sp)),), anchor="mm")
        return np.array(img)

    return VideoClip(make_frame, duration=duration)


# ================= DISPATCH =================

_RENDERERS = {
    # data / stat scenes
    "bar_chart": render_bar_chart,
    "line_graph": render_line_graph,
    "donut_chart": render_donut_chart,
    "pie_chart": render_donut_chart,      # alias
    "stat_counter": render_stat_counter,
    "comparison": render_comparison,
    "ranking_bars": render_ranking_bars,
    # explanatory / structural scenes
    "process_flow": render_process_flow,
    "timeline": render_timeline,
    "cycle": render_cycle,
    "pyramid": render_pyramid,
    "funnel": render_pyramid,             # alias (shape="funnel")
    "venn": render_venn,
    "pictograph": render_pictograph,
    "bullet_list": render_bullet_list,
    "checklist": render_checklist,
    "title_card": render_title_card,
}


def is_animated_scene(scene_type):
    return scene_type in _RENDERERS


def render_scene(spec, duration=6.0, fps=24, style="normal"):
    """Render an animated scene spec to a moviepy VideoClip."""
    stype = spec.get("type")
    renderer = _RENDERERS.get(stype)
    if renderer is None:
        raise ValueError(f"Unknown animated scene type: {stype!r}")
    return renderer(spec, duration=duration, fps=fps, style=style)


def render_scene_to_file(spec, output_path, duration=6.0, fps=24, style="normal"):
    clip = render_scene(spec, duration=duration, fps=fps, style=style)
    clip.write_videofile(output_path, fps=fps, codec="libx264",
                         preset="ultrafast", audio_codec="aac",
                         threads=4, logger=None)
    return output_path


if __name__ == "__main__":
    # Standalone demo — produces two mp4s you can watch, no API keys needed.
    bar_spec = {
        "type": "bar_chart",
        "title": "Global EV Sales (millions)",
        "unit": "M",
        "bars": [
            {"label": "2020", "value": 3.0},
            {"label": "2021", "value": 6.6},
            {"label": "2022", "value": 10.5},
            {"label": "2023", "value": 14.2},
        ],
    }
    line_spec = {
        "type": "line_graph",
        "title": "Users over time",
        "points": [
            {"x": "Jan", "y": 2}, {"x": "Feb", "y": 5}, {"x": "Mar", "y": 4},
            {"x": "Apr", "y": 8}, {"x": "May", "y": 12}, {"x": "Jun", "y": 18},
        ],
    }
    print("Rendering bar chart demo...")
    render_scene_to_file(bar_spec, "scene_demo_bar.mp4", duration=6.0)
    print("Rendering line graph demo...")
    render_scene_to_file(line_spec, "scene_demo_line.mp4", duration=6.0)
    print("Done: scene_demo_bar.mp4, scene_demo_line.mp4")
