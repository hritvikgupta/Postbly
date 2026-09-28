#!/usr/bin/env python3
"""
Launch-video scene images: the scene engine's first half.

1. A manifest call (Doodle AI's manifest model, via OpenRouter) writes the launch video's story and
   scenes for a brand: story first (a fixed professional arc for the request's video type), then each
   scene as a composition spec — one focal element, at most two supporting elements, generous empty
   space, staged so the vectoriser can animate element by element. Fast launch pacing, not an explainer.
2. Each scene becomes one coloured, designed image (GPT Image 2 via OpenRouter, Fal nano-banana as
   fallback), in the brand's palette. The brand's own logo file is passed as a reference image to the
   scene that shows the brand, so the real mark is used.

Stops at the images and opens them for review; the vectoriser animates them afterwards.

usage: scene_images.py <job.json>  — job: {brand, out_dir, scenes, ask, history, only?}
"""
import base64
import json
import os
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

import requests

OPENROUTER_API_KEY = os.environ.get("OPENROUTER_API_KEY")
FAL_KEY = os.environ.get("FAL_KEY")
MANIFEST_MODEL = os.environ.get("MANIFEST_LLM_MODEL", "qwen/qwen3.6-flash")
IMAGE_MODEL = os.environ.get("SCENE_IMAGE_MODEL", "openai/gpt-5.4-image-2")


def log(msg):
    print(f"[LaunchScenes] {msg}", flush=True)


# The elements the vectoriser animates well: building blocks the model combines freely in each scene.
CAN_USE = (
    "cards, comparison cards (before / after, A vs B), flow diagrams with arrows, node or hub diagrams,"
    " pie and donut charts, bar charts, line charts, big numbers that count up, progress bars and gauges,"
    " timelines, funnels and pyramids, icons, badges and pills, check marks and crosses, shields, locks,"
    " arrows and connectors, simple symbols, the brand's logo"
)

# What the vectoriser cannot animate.
CANNOT_DRAW = (
    "phone or mobile screens, chat boxes or chat bubbles, terminals, code windows or code editors,"
    " app screens, browser windows, dashboards or screenshots of software, photos, realistic people,"
    " paragraphs or long lines of text"
)

# Banned looks: the clip-art clichés that read as amateur.
BANNED_LOOKS = (
    "no cartoon clip-art metaphors, no robots, no lightning bolts, no hacker hoodies, no bomb or explosion"
    " gags, no scattershot icon piles, no objects flying chaotically around a centre"
)


def past_block(past):
    if not past:
        return ""
    lines = "\n".join(f"    - {p.get('ask', '')[:80]} → {p.get('story', '')[:160]} [{', '.join(p.get('layouts', []))}]" for p in past[-6:])
    return f"""
    Earlier videos for this brand (tell a NEW story: a different angle, different facts, different layouts;
    never repeat one of these):
{lines}
"""


def colour_words(brand):
    # colours in words, never hex codes (the image model prints codes as text)
    def name(hexv):
        h = hexv.lstrip("#")
        r, g, b = int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)
        light = (r * 299 + g * 587 + b * 114) / 1000
        if max(r, g, b) - min(r, g, b) < 24:
            return "white" if light > 235 else "light grey" if light > 170 else "grey" if light > 90 else "near-black charcoal"
        hue = {0: "red", 1: "orange", 2: "yellow", 3: "green", 4: "teal", 5: "blue", 6: "purple", 7: "pink"}
        import colorsys
        hh = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)[0] * 360
        idx = 0 if hh < 15 or hh >= 345 else 1 if hh < 45 else 2 if hh < 70 else 3 if hh < 160 else 4 if hh < 190 else 5 if hh < 255 else 6 if hh < 290 else 7
        tone = "light " if light > 190 else "deep " if light < 70 else "bright " if light > 120 else ""
        return tone + hue[idx]
    c = brand["colors"]
    return f"background {name(c['background'])}, brand colour {name(c['primary'])}, dark {name(c['secondary'])}, accent {name(c['accent'])}"


ARC = {
    "brand intro": "hook (who we serve and the tension) → what we do → why we are different → proof → call to action",
    "product launch": "hook (the problem, felt in one image) → the product arrives → what it does → proof it works → call to action",
    "feature launch": "hook (life before the feature) → the feature reveal → how it works, in one clean visual → the outcome it gives the user → call to action",
    "topic video": "hook (the subject, stated as a tension) → context in one image → the idea → how the product handles it → call to action",
}


def manifest(brand, n, ask="", past=None):
    prompt = f"""
    You are the creative director of a short LAUNCH video for a software product — fast, confident,
    professional marketing quality, the kind of spot a SaaS company would put on its homepage. NOT an
    explainer. Each scene is one designed, full-colour frame the viewer takes in within 2-3 seconds,
    one idea per scene. The frame is drawn as a flat vector illustration and then animated by a
    vectoriser, so it is built from ELEMENTS, not text.

    Product: {brand['name']} — {brand['tagline']}
    What it is: {brand['description']}
    Audience: {brand['audience']}
    Products: {json.dumps(brand.get('products', []))[:1500]}
    Proof points: {json.dumps(brand.get('proof', []))[:1500]}
    Site facts:
    {brand['site'][:4000]}

    The user's request for this video: {ask or "a launch video for the product"}
    The video is about exactly what the request asks for; its story is built for this request.

    Work in this order:

    STEP 1 — video type. From the request, pick exactly one: "brand intro", "product launch",
    "feature launch", or "topic video".

    STEP 2 — story. Tell the story for that type on its fixed arc:
{chr(10).join(f'    - {t}: {a}' for t, a in ARC.items())}
    Write EXACTLY {n} scenes; scale the arc to {n} by merging middle beats — never drop the hook or the
    call to action. Each scene advances the story; a scene never restates the one before it.
{past_block(past)}
    STEP 3 — facts. Every number and claim comes from the request or the site facts, shown the way it
    is stated there (a count stays a count; never turn it into a percentage). At most TWO numbers in
    the whole video — pick the ones the audience repeats afterwards. No internal jargon (model names,
    pipeline stages, parameter counts) unless the request names it.

    STEP 4 — scenes. For each scene write a composition spec:
    - "focal": ONE focal element — the single thing the eye lands on. The brand colour goes on the
      focal, nowhere else is loud.
    - "supporting": at most TWO supporting elements, clearly separated from the focal. Nothing else.
    - "layout": where focal and supporting sit in the 16:9 frame (e.g. "focal centred, support left and
      right"), with at least 40% of the frame empty — generous margins; elements breathe and sit aligned.
    - "labels": the exact short texts on the image — the headline (at most 5 words) plus at most 3
      labels of 1-3 words. Never sentences, never paragraphs.
    - "shows_logo": true only for scenes that feature the brand's mark.

    Craft rules, always:
    - Every element is clean software-company geometry: {CAN_USE}.
    - Never draw: {CANNOT_DRAW}.
    - {BANNED_LOOKS}. Visual metaphors are calm and precise — one clean symbol carries the idea.
    - Scene 1 introduces the brand: its logo and name and nothing else but at most one short line.
    - The final scene is the call to action.
    - Wherever the logo appears, write only "the brand's logo" — never describe or redesign it; the
      real logo file is supplied.

    OUTPUT (JSON ONLY):
    {{"video_type": "brand intro|product launch|feature launch|topic video", "story": "the story in one sentence", "scenes": [{{"scene_id": 1, "headline": "...", "focal": "...", "supporting": "...", "layout": "...", "labels": ["...", "..."], "shows_logo": true}}]}}
    """
    resp = requests.post(
        "https://openrouter.ai/api/v1/chat/completions",
        headers={"Authorization": f"Bearer {OPENROUTER_API_KEY}", "Content-Type": "application/json"},
        json={"model": MANIFEST_MODEL, "messages": [{"role": "user", "content": prompt}], "response_format": {"type": "json_object"}},
        timeout=120,
    )
    resp.raise_for_status()
    content = resp.json()["choices"][0]["message"]["content"]
    if "```json" in content:
        content = content.split("```json")[1].split("```")[0]
    m = json.loads(content)

    # The image prompt is composed in code from the spec, so the image model gets layout only —
    # never the narrative prose it would otherwise paint as a headline.
    cw = colour_words(brand)
    for s in m.get("scenes", []):
        text_parts = [f'headline "{s.get("headline", "")}"']
        labels = [l for l in (s.get("labels") or []) if l][:3]
        if labels:
            text_parts.append("labels: " + "; ".join(f'"{l}"' for l in labels))
        s["elements"] = f"{s.get('focal', '')} · {s.get('supporting', '')} · {s.get('layout', '')}"
        s["image_prompt"] = (
            f"Flat vector illustration, 16:9 landscape. Focal element (the eye lands here first, in the "
            f"brand colour): {s.get('focal', '')}. Supporting elements, clearly separated: "
            f"{s.get('supporting', 'none')}. Placement: {s.get('layout', 'focal centred, generous empty space')}. "
            f"Text on the image: {'. '.join(text_parts)}. "
            f"Colours: {cw}; only these colours, no other hues. "
            f"All text set in the {brand['fonts']['heading']} typeface, clean modern sans-serif, spelled exactly as given. "
            f"{BANNED_LOOKS[0].capitalize()}{BANNED_LOOKS[1:]}. Do not draw: {CANNOT_DRAW}."
        )
    return m


STYLE = (
    ", a frame from a modern software launch video, clean flat vector illustration in full colour,"
    " crisp geometric shapes, bold solid colour fills with clean dark outlines, generous spacing,"
    " large and clearly legible, correctly spelled short text, few words, landscape 16:9, no gradients, no shadows,"
    " no photo, no 3d, no texture"
)


def _decode_image(url, out_path):
    data = base64.b64decode(url.split(",", 1)[1]) if url.startswith("data:") else requests.get(url, timeout=60).content
    with open(out_path, "wb") as f:
        f.write(data)


def draw_openrouter(prompt, logo, out_path):
    """GPT Image 2 via OpenRouter chat completions; returns True on success."""
    if not OPENROUTER_API_KEY:
        return False
    parts = []
    if logo.startswith("data:image"):
        parts.append({"type": "image_url", "image_url": {"url": logo}})
        prompt = f"Use the attached image as the brand's exact logo, unchanged. {prompt}"
    parts.append({"type": "text", "text": prompt})
    resp = requests.post(
        "https://openrouter.ai/api/v1/chat/completions",
        headers={"Authorization": f"Bearer {OPENROUTER_API_KEY}", "Content-Type": "application/json"},
        json={
            "model": IMAGE_MODEL,
            "messages": [{"role": "user", "content": parts}],
            "modalities": ["image", "text"],
        },
        timeout=300,
    )
    if not resp.ok:
        log(f"OpenRouter {IMAGE_MODEL} {resp.status_code}: {resp.text[:300]}")
        return False
    message = resp.json().get("choices", [{}])[0].get("message", {})
    first = next((i["image_url"]["url"] for i in message.get("images", []) if i.get("type") == "image_url" and i.get("image_url", {}).get("url")), None)
    if not first:
        log(f"OpenRouter {IMAGE_MODEL} returned no image")
        return False
    _decode_image(first, out_path)
    return True


def draw_fal(prompt, logo, out_path):
    """Fal nano-banana, the fallback."""
    payload = {"prompt": prompt, "aspect_ratio": "16:9", "num_images": 1}
    url = "https://fal.run/fal-ai/nano-banana"
    if logo.startswith("data:image"):
        url = "https://fal.run/fal-ai/nano-banana/edit"
        payload["image_urls"] = [logo]
        payload["prompt"] = f"Use the attached image as the brand's exact logo, unchanged. {prompt}"
    resp = requests.post(url, headers={"Authorization": f"Key {FAL_KEY}", "Content-Type": "application/json"}, json=payload, timeout=180)
    if not resp.ok:
        resp = requests.post(url, headers={"Authorization": f"Key {FAL_KEY}", "Content-Type": "application/json"}, json=payload, timeout=180)
    if not resp.ok:
        raise RuntimeError(f"Fal {resp.status_code}: {resp.text[:500]}")
    img_url = resp.json()["images"][0]["url"]
    _decode_image(img_url, out_path)


def draw(scene, brand, out_path):
    prompt = scene["image_prompt"] + STYLE
    logo = brand.get("logo") or ""
    if not draw_openrouter(prompt, logo, out_path):
        draw_fal(prompt, logo, out_path)
    crop_bars(out_path)
    return out_path


def crop_bars(path):
    # the image model sometimes letterboxes the frame with black bars: cut them off
    import cv2
    import numpy as np
    img = cv2.imread(path)
    g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    rows = np.where(g.mean(axis=1) > 12)[0]
    cols = np.where(g.mean(axis=0) > 12)[0]
    if len(rows) and len(cols):
        y0, y1, x0, x1 = rows[0], rows[-1] + 1, cols[0], cols[-1] + 1
        if (y1 - y0) < img.shape[0] - 4 or (x1 - x0) < img.shape[1] - 4:
            cv2.imwrite(path, img[y0:y1, x0:x1])


def main():
    """usage: scene_images.py <job.json>  — job: {brand, out_dir, scenes, ask, history, only?}"""
    job = json.load(open(sys.argv[1]))
    brand, out_dir, n = job["brand"], job["out_dir"], int(job.get("scenes", 6))
    only = set(job.get("only") or [])
    os.makedirs(out_dir, exist_ok=True)
    past = []
    if job.get("history") and os.path.exists(job["history"]):
        past = json.load(open(job["history"]))
    log(f"manifest ({MANIFEST_MODEL}) for {brand['name']}, {n} scenes, ask: {job.get('ask', '')[:80]}")
    m = manifest(brand, n, job.get("ask", ""), past)
    scenes = m.get("scenes", [])[:n]
    json.dump(m, open(os.path.join(out_dir, "manifest.json"), "w"), indent=2)
    if only:
        scenes = [s for s in scenes if int(s.get("scene_id", 0)) in only]
    for s in scenes:
        log(f"scene {s.get('scene_id')}: {s.get('headline')} | {s.get('elements')}")
    with ThreadPoolExecutor(max_workers=len(scenes) or 1) as ex:
        paths = list(ex.map(lambda s: draw(s, brand, os.path.join(out_dir, f"scene_{s['scene_id']}.png")), scenes))
    log(f"images ready: {', '.join(paths)} — opening for review")
    if sys.platform == "darwin":
        subprocess.run(["open"] + [p for p in paths if os.path.exists(p)], check=False)
    if job.get("history") and not only:
        past.append({"ask": job.get("ask", ""), "story": m.get("story", ""), "layouts": [s.get("elements", "") for s in scenes]})
        os.makedirs(os.path.dirname(job["history"]), exist_ok=True)
        json.dump(past[-20:], open(job["history"], "w"), indent=2)
    print(json.dumps({"story": m.get("story", ""), "video_type": m.get("video_type", ""), "images": paths, "scenes": [{"id": s.get("scene_id"), "layout": s.get("elements", ""), "headline": s.get("headline")} for s in scenes]}))


if __name__ == "__main__":
    main()
