"""
Camera / motion + transition layer for the V11 pipeline.

These are post-process transforms that wrap an existing moviepy VideoClip — so
they upgrade ANY beat, including the doodle beats, not just the native scenes.
Pure numpy + cv2; no duration change (a camera move re-frames the same frames
over the same time).

Camera moves:
  apply_camera(clip, kind="ken_burns" | "focus_zoom" | "spotlight" | "pulse", **kw)

Transitions (stitching):
  crossfade_concat(clips, d=0.5)   -> single clip with crossfades between beats
  wipe(clipA, clipB, d=0.5)        -> A wipes into B

All camera moves keep the output frame size identical to the input.
"""

import numpy as np
import cv2
from moviepy.editor import VideoClip, CompositeVideoClip, concatenate_videoclips


def _ease_in_out(p):
    p = float(min(max(p, 0.0), 1.0))
    return 3 * p * p - 2 * p * p * p


def _crop_zoom(frame, zoom, cx, cy):
    """Return `frame` zoomed by `zoom` (>=1) centered on normalized (cx,cy),
    same output size. cx,cy in [0,1]."""
    h, w = frame.shape[:2]
    if zoom <= 1.0001:
        return frame
    cw, ch = int(w / zoom), int(h / zoom)
    # top-left of the crop, clamped so the window stays inside the frame
    x0 = int(cx * w - cw / 2)
    y0 = int(cy * h - ch / 2)
    x0 = max(0, min(w - cw, x0))
    y0 = max(0, min(h - ch, y0))
    crop = frame[y0:y0 + ch, x0:x0 + cw]
    return cv2.resize(crop, (w, h), interpolation=cv2.INTER_LINEAR)


def apply_camera(clip, kind="ken_burns", **kw):
    dur = clip.duration

    if kind == "ken_burns":
        # slow continuous zoom (+ optional drift). start_zoom -> end_zoom.
        z0 = kw.get("start_zoom", 1.0)
        z1 = kw.get("end_zoom", 1.12)
        cx0, cy0 = kw.get("start_center", (0.5, 0.5))
        cx1, cy1 = kw.get("end_center", (0.5, 0.5))

        def t_kb(get_frame, t):
            p = _ease_in_out(t / dur if dur else 0)
            z = z0 + (z1 - z0) * p
            cx = cx0 + (cx1 - cx0) * p
            cy = cy0 + (cy1 - cy0) * p
            return _crop_zoom(get_frame(t), z, cx, cy)

        return clip.fl(t_kb)

    if kind == "focus_zoom":
        # zoom IN to a target during [hold_start..], then hold; optional pull-back.
        zoom = kw.get("zoom", 1.6)
        cx, cy = kw.get("center", (0.5, 0.5))
        zoom_in = kw.get("zoom_in_dur", min(1.2, dur * 0.3))
        pull_back = kw.get("pull_back", False)
        pb = kw.get("pull_back_dur", 0.8)

        def t_fz(get_frame, t):
            if t < zoom_in:
                p = _ease_in_out(t / max(zoom_in, 1e-3))
                z = 1 + (zoom - 1) * p
                ccx = 0.5 + (cx - 0.5) * p
                ccy = 0.5 + (cy - 0.5) * p
            elif pull_back and t > dur - pb:
                p = _ease_in_out((dur - t) / max(pb, 1e-3))
                z = 1 + (zoom - 1) * p
                ccx = 0.5 + (cx - 0.5) * p
                ccy = 0.5 + (cy - 0.5) * p
            else:
                z, ccx, ccy = zoom, cx, cy
            return _crop_zoom(get_frame(t), z, ccx, ccy)

        return clip.fl(t_fz)

    if kind == "spotlight":
        # dim everything except a soft circle around (cx,cy).
        cx, cy = kw.get("center", (0.5, 0.5))
        radius = kw.get("radius", 0.28)   # fraction of width
        dim = kw.get("dim", 0.55)         # how dark the outside gets (0..1)
        fade = kw.get("fade_in", 0.4)

        def t_sl(get_frame, t):
            frame = get_frame(t).astype(np.float32)
            h, w = frame.shape[:2]
            yy, xx = np.ogrid[:h, :w]
            d = np.sqrt((xx - cx * w) ** 2 + (yy - cy * h) ** 2)
            r = radius * w
            mask = np.clip((d - r) / (r * 0.8), 0, 1)  # 0 inside, ->1 outside
            amt = dim * _ease_in_out(t / max(fade, 1e-3))
            factor = (1 - amt * mask)[..., None]
            return np.clip(frame * factor, 0, 255).astype(np.uint8)

        return clip.fl(t_sl)

    if kind == "pulse":
        # brief scale-up bump(s) at given times (list of seconds).
        times = kw.get("times", [dur * 0.5])
        amount = kw.get("amount", 0.06)
        width = kw.get("width", 0.35)

        def t_pulse(get_frame, t):
            z = 1.0
            for tc in times:
                d = abs(t - tc)
                if d < width:
                    z += amount * (1 - d / width)
            return _crop_zoom(get_frame(t), z, 0.5, 0.5) if z > 1.0001 else get_frame(t)

        return clip.fl(t_pulse)

    raise ValueError(f"unknown camera kind: {kind!r}")


# ---------- annotation overlays (draw hand-drawn marks on any clip) ----------

def annotate(clip, marks):
    """Overlay animated hand-drawn marks on top of any clip.

    marks: list of dicts, each:
      {"kind": "circle", "box": [x0,y0,x1,y1], "start": s, "dur": d, "color": (r,g,b)}
      {"kind": "arrow",  "p0": [x,y], "p1": [x,y], "start": s, "dur": d, "color": ...}
      {"kind": "underline", "p0": [x,y], "p1": [x,y], "start": s, "dur": d, "color": ...}
    Coordinates are in the clip's own pixel space (1920x1080 by default).
    """
    from PIL import Image, ImageDraw
    from scene_animations import _sketch_ellipse, _sketch_arrow, INK

    def t_anno(get_frame, t):
        frame = get_frame(t)
        img = Image.fromarray(frame).convert("RGB")
        d = ImageDraw.Draw(img, "RGBA")
        drew = False
        for m in marks:
            s = m.get("start", 0.0)
            du = m.get("dur", 0.8)
            if t < s:
                continue
            p = min(1.0, (t - s) / max(du, 1e-3))
            color = tuple(m.get("color", INK[:3]))
            kind = m.get("kind")
            if kind == "circle":
                _sketch_ellipse(d, m["box"], p, color + (255,), width=m.get("width", 9))
                drew = True
            elif kind == "arrow":
                _sketch_arrow(d, tuple(m["p0"]), tuple(m["p1"]), p, color + (255,),
                              width=m.get("width", 7), curve=m.get("curve", 0.0))
                drew = True
            elif kind == "underline":
                x0, y0 = m["p0"]
                x1, y1 = m["p1"]
                d.line([(x0, y0), (x0 + (x1 - x0) * p, y0 + (y1 - y0) * p)],
                       fill=color + (255,), width=m.get("width", 8))
                drew = True
        return np.array(img) if drew else frame

    return clip.fl(t_anno)


# ---------- transitions (stitching) ----------

def crossfade_concat(clips, d=0.5):
    """Concatenate clips with a `d`-second crossfade between each.
    NOTE: overlapping by `d` shortens total runtime by d*(n-1); only use when
    you explicitly want transitions (default pipeline stays hard cuts)."""
    if not clips:
        raise ValueError("no clips")
    if len(clips) == 1:
        return clips[0]
    out = [clips[0]]
    for c in clips[1:]:
        out.append(c.crossfadein(d))
    return concatenate_videoclips(out, padding=-d, method="compose")


def wipe(clip_a, clip_b, d=0.5, direction="left"):
    """B wipes over A across `d` seconds at the A/B boundary. Returns a clip of
    length a.dur + b.dur - d."""
    w, h = clip_a.size
    a, b = clip_a, clip_b

    def make(get_a, get_b):
        def frame(t):
            fa = get_a(min(t, a.duration - 1e-3))
            return fa
        return frame
    # Simple implementation via CompositeVideoClip + a moving mask on B.
    b_shift = b.set_start(a.duration - d)

    def mask_frame(t):
        # t is relative to b_shift start
        p = _ease_in_out(t / max(d, 1e-3)) if t < d else 1.0
        m = np.zeros((h, w), dtype=np.float32)
        edge = int(w * p)
        if direction == "left":
            m[:, :edge] = 1.0
        else:
            m[:, w - edge:] = 1.0
        return m

    from moviepy.editor import VideoClip as _VC
    bmask = _VC(lambda t: mask_frame(t), duration=b.duration).set_ismask(True)
    b_shift = b_shift.set_mask(bmask)
    comp = CompositeVideoClip([a, b_shift], size=(w, h)).set_duration(a.duration + b.duration - d)
    return comp


if __name__ == "__main__":
    # Demo: apply each camera move to a simple generated clip and save frames.
    from PIL import Image

    def base(t):
        img = np.full((1080, 1920, 3), 255, np.uint8)
        cv2.circle(img, (1500, 800), 120, (223, 108, 45), -1)   # off-center target
        cv2.putText(img, "CAMERA TEST", (300, 300), cv2.FONT_HERSHEY_SIMPLEX, 4, (30, 30, 30), 8)
        cv2.rectangle(img, (300, 500), (700, 900), (90, 160, 38), -1)
        return img

    src = VideoClip(base, duration=4.0)
    for kind, kw in [
        ("ken_burns", dict(end_zoom=1.2, end_center=(0.7, 0.7))),
        ("focus_zoom", dict(zoom=2.0, center=(0.78, 0.74))),
        ("spotlight", dict(center=(0.78, 0.74), radius=0.18)),
        ("pulse", dict(times=[2.0], amount=0.1)),
    ]:
        clip = apply_camera(src, kind=kind, **kw)
        Image.fromarray(clip.get_frame(3.0)).save(f"/tmp/cam_{kind}.png")
        print("saved", kind)
