#!/usr/bin/env python3
"""
Generate Topic Video V10 (V8 base + box-free prompts + consistent-thickness reveal)

Fixes vs V8:
1. Manifest LLM rules + Fal prompt suffix/negative reworked so generated images
   are loose floating icons connected by arrows / whitespace — not boxed labels
   or flowchart containers (these previously made the doodle renderer trace
   rectangles and look unprofessional).
2. Imports DoodleVideoGeneratorV10 which draws every glyph at its true thickness.
"""

import os
import sys
import json
import argparse
import requests
from moviepy.editor import VideoFileClip, AudioFileClip, concatenate_videoclips, concatenate_audioclips
from dotenv import load_dotenv

load_dotenv()
sys.path.append(os.path.dirname(os.path.abspath(__file__)))
from create_doodle_video_v10_1 import DoodleVideoGeneratorV10_1

# New animated "elements" (charts, diagrams, camera) live in generators/elements/.
_ELEMENTS_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "elements")
sys.path.append(_ELEMENTS_DIR)
from scene_animations import is_animated_scene, render_scene_to_file  # noqa: E402
from camera import apply_camera  # noqa: E402

OPENROUTER_API_KEY = os.environ.get("OPENROUTER_API_KEY")
FAL_KEY = os.environ.get("FAL_KEY")
ELEVEN_LABS_KEY = os.environ.get("ELEVEN_LABS_API_KEY")

GROK_MODEL = os.environ.get("MANIFEST_LLM_MODEL", "qwen/qwen3.6-flash")
DEFAULT_ELEVEN_MODEL = "eleven_turbo_v2"


def fetch_elevenlabs_voices():
    if not ELEVEN_LABS_KEY:
        return {}
    url = "https://api.elevenlabs.io/v1/voices"
    headers = {"xi-api-key": ELEVEN_LABS_KEY}
    try:
        resp = requests.get(url, headers=headers, timeout=15)
        resp.raise_for_status()
        data = resp.json()
        voices = {}
        for voice in data.get("voices", []):
            name = voice.get("name", "").lower()
            voice_id = voice.get("voice_id")
            if name and voice_id:
                voices[name] = voice_id
        return voices
    except Exception as e:
        print(f"[TopicVideoV10] ⚠️ Could not fetch voices: {e}")
        return {}


_VOICES_CACHE = None


def get_voices():
    global _VOICES_CACHE
    if _VOICES_CACHE is None:
        _VOICES_CACHE = fetch_elevenlabs_voices()
    return _VOICES_CACHE


def get_voice_id(voice_name_or_id):
    voices = get_voices()
    if not voice_name_or_id:
        if voices:
            return list(voices.values())[0]
        return None
    if voices:
        lower_name = voice_name_or_id.lower()
        if lower_name in voices:
            return voices[lower_name]
    return voice_name_or_id


def log(msg):
    print(f"[TopicVideoV10] {msg}", flush=True)


def ensure_keys():
    if not all([OPENROUTER_API_KEY, FAL_KEY, ELEVEN_LABS_KEY]):
        log("❌ Missing API Keys (OpenRouter, Fal, or ElevenLabs)")
        sys.exit(1)


def generate_beat_manifest(topic, language=None, num_scenes=0):
    log(f"🧠 Generating V10 Manifest for: {topic}...")

    language_instruction = ""
    if language and language.lower() not in ['en', 'en-us', 'en-gb']:
        lang_map = {
            'hi': 'Hindi (हिन्दी)', 'es': 'Spanish (Español)',
            'de': 'German (Deutsch)', 'fr': 'French (Français)',
            'ja': 'Japanese (日本語)', 'zh': 'Chinese (中文)',
            'ko': 'Korean (한국어)', 'pt': 'Portuguese (Português)',
            'it': 'Italian (Italiano)', 'ar': 'Arabic (العربية)',
            'ru': 'Russian (Русский)',
        }
        lang_name = lang_map.get(language.lower(), language)
        language_instruction = f"""
    ### CRITICAL: LANGUAGE
    Write ALL "audio_script" text primarily in {lang_name}, BUT keep key technical terms,
    scientific words, and important jargon in English. This hybrid approach (like Hinglish)
    helps users understand complex concepts better.

    Keep "image_prompt" and "visual_desc" in English (for image generation).
    """
        log(f"   📝 Script language: {lang_name}")

    scene_instruction = ""
    if num_scenes > 0:
        scene_instruction = f"""
    ### CRITICAL: EXACT SCENE COUNT
    You MUST generate EXACTLY {num_scenes} beats (scenes). No more, no less.
    Distribute the content evenly — the topic must be FULLY covered and concluded by the last scene.
    """

    prompt = f"""
    You are a script expert for fast, punchy LAUNCH videos of new software product features (SaaS, AI,
    developer tools) — a product launch film, NOT an explanation or tutorial.
    Create a launch video script for: "{topic}".
    Each beat is one bold moment of the launch: short, confident, exciting. audio_script lines are short
    launch lines (at most 12 words per part), never teaching or explaining at length.

    ### CRITICAL: THE LOOK OF EVERY BEAT (A MODERN PRODUCT LAUNCH FILM)
    Every beat is ONE clean frame of a modern product launch film, like the launch videos of leading
    software companies: a white canvas, lots of empty space, one idea per frame, built from:
      • one bold headline in a large modern sans-serif (near-black), with ONE key word in the brand colour;
      • and ONE supporting element that carries the beat: a huge hero number with a short label under it
        (e.g. "11,204 cases"), OR a short column of 2-4 plain labels each with a small coloured status pill
        beside it (e.g. "send_email — LOCKED"), OR 2-4 simple flat icons joined by arrows, OR a simple flat
        chart, OR (last beat) the brand wordmark with its tagline and a pill-shaped call-to-action button.
    Every word and number comes from the topic text; never invent one.

    ### FORBIDDEN IN EVERY FRAME (never ask for these)
    chat boxes, chat bubbles, message windows, code editors, code windows, terminals, command lines,
    app screens, browser windows, phone or mobile screens, dashboards, UI windows of any kind, mouse
    cursors, hand-drawn doodles of people, whiteboard sketches.

    ### EVERY BEAT IS AN IMAGE
    Every beat has an "image_prompt" (never a scene_type). image_prompt describes the frame exactly:
    the headline text and which word is in the brand colour, the one supporting element and its exact
    text, where each sits, and "white background, generous empty space".

    ### CRITICAL: START WITH THE LAUNCH INTRO
    The FIRST beat (Beat 1) MUST ALWAYS be the launch intro.
    - Visual: the product name large + the new feature's name + simple iconic imagery.
    - Audio: announce it (e.g. "Introducing ...").

    ### CRITICAL: STRUCTURE WITH PARTS
    Each beat MUST have a "parts" array. Parts are visual sections of the diagram.

    ### FLEXIBLE SEGMENTATION (SMART LAYOUT)
    Choose 1, 2, or 3 parts based on content:
    [1 PART] Single concept, one main idea, or complex unified diagram.
    [2 PARTS] Comparisons (A vs B), before/after, cause/effect.
    [3 PARTS] Step-by-step flows, processes, sequences.

    ### PARTS STRUCTURE
    - "position": 0=Left, 1=Center, 2=Right
    - "audio_script": 1-2 sentences explaining THIS part
    - "visual_desc": What's drawn in this section

    ### CRITICAL: HOW TO WRITE image_prompt
    image_prompt should describe a hand-drawn whiteboard scene that explains the
    concept mainly through ICONS and curved arrows — NOT through lots of text.

    ### CRITICAL: KEEP TEXT IN THE IMAGE MINIMAL (avoids misspellings)
    The image generator draws text poorly and frequently MISSPELLS long or
    numerous words. So:
    - Describe a scene with simple ICONS connected by curved arrows.
    - Ask for only 2-4 SHORT labels max, each a single common 1-2 word term
      (e.g. "Sun", "Water", "Energy") spelled simply. Never request sentences,
      paragraphs, numbers-as-text, or many labels in the image.
    - The DETAILED explanation lives in "audio_script" (voiceover), not in the
      drawing. The picture is illustration; the narration carries the meaning.
    - If a beat is fundamentally about WORDS/lists/steps/definitions/data, do
      NOT make it a doodle image — use a scene_type (bullet_list, title_card,
      process_flow, timeline, a chart, etc.). Those render text perfectly.

    Aim for a clean scene of 3-5 ICONS (with few short labels), not a wall of text.

    Style words to USE freely: "hand-drawn whiteboard diagram", "simple icons",
    "a few short clear labels", "curved arrows showing flow",
    "natural flow", "minimal clean lines", "educational illustration".

    THE ONE HARD CONSTRAINT — NO CONTAINERS AROUND LABELS:
    - NEVER ask for boxes, rectangles, frames, panels, callout boxes, labeled
      boxes, flowchart shapes, table cells, or any closed container that
      surrounds a text label. The doodle renderer traces every closed shape, so
      label containers come out as ugly rectangles around every word.
    - Labels must be written directly on the whiteboard NEXT TO their icon,
      never inside a shape.
    - You may use the word "diagram" (the scene IS a diagram), but never
      "flowchart" or "infographic" or "boxed labels".

    ### CRITICAL: CLEAN VISUAL RULES (MUST FOLLOW)
    - DO NOT use dashed lines.
    - DO NOT use dotted lines.
    - DO NOT request boxes/rectangles/frames around labels (see above).
    - Avoid unrelated decoration, but DO include enough relevant icons and
      labels to make the scene feel like a complete explanation.

    ### CHOOSING DOODLE vs ANIMATED ELEMENT (V10.1) — READ CAREFULLY
    The DEFAULT for EVERY beat is a hand-drawn doodle (image_prompt). Only switch a
    beat to an animated element when its CORE is data, an explicit structure, or a
    text list — those render crisper as animation than as a shaky drawing. There is
    NO quota: a video may have zero element beats or several. Use an element ONLY
    where it genuinely fits; NEVER force one to hit a ratio.

    Set "scene_type" + "scene" (and OMIT image_prompt) ONLY if the beat clearly
    matches ONE trigger below:
      • REAL NUMBERS the narration actually states → bar_chart / ranking_bars /
        line_graph / donut_chart / stat_counter / comparison / pictograph.
        If the script has no real numbers, do NOT invent a chart — make it a doodle.
      • EXPLICIT STRUCTURE → ordered steps = process_flow; dated events = timeline;
        a repeating loop = cycle; a hierarchy/narrowing = pyramid/funnel;
        overlap of 2-3 ideas = venn.
      • PURE TEXT → a short enumerated list = bullet_list; do/don't or pros/cons =
        checklist; ONLY the opening or the final takeaway = title_card (≤1 each).

    Keep it a DOODLE (image_prompt) when the beat:
      • explains HOW something physically works/moves (mechanisms; flow of
        electrons, water, air, force; cause→effect you can picture),
      • is conceptual, narrative, emotional, or sets a scene,
      • has no real numbers AND no rigid ordered/dated/looping/hierarchical structure.
    A "how X works" mechanism beat is almost always a DOODLE, never a process_flow.

    SELF-CHECK before choosing an element: "Does this beat contain real numbers, an
    explicit ordered/dated/looping/hierarchical structure, or a literal list?" If
    NO → it is a doodle. Don't chain element beats back-to-back; interleave with
    doodles, and never repeat the same element type in one video.

    ELEMENT SCHEMAS (use the one matching the trigger above):
    - bar_chart    → USE WHEN comparing a few quantities side by side.
                     scene: {{"type":"bar_chart","title":"..","unit":"M|%|$","bars":[{{"label":"..","value":N}}, 2-6]}}
    - ranking_bars → USE WHEN showing a ranked leaderboard / "top N" (long labels ok).
                     scene: {{"type":"ranking_bars","title":"..","unit":"..","items":[{{"label":"..","value":N}}, 4-7]}}
    - line_graph   → USE WHEN showing a trend over time / growth.
                     scene: {{"type":"line_graph","title":"..","points":[{{"x":"..","y":N}}, 3-8]}}
    - donut_chart  → USE WHEN showing share / parts of a whole / market split.
                     scene: {{"type":"donut_chart","title":"..","slices":[{{"label":"..","value":N}}, 2-6]}}
    - stat_counter → USE WHEN ONE big number is the whole point (counts up).
                     scene: {{"type":"stat_counter","title":"context","value":N,"unit":"M|B|%","prefix":"$|","caption":".."}}
    - comparison   → USE WHEN two things go head-to-head (before/after, A vs B).
                     scene: {{"type":"comparison","title":"..","left":{{"label":"..","value":N,"unit":".."}},"right":{{"label":"..","value":N,"unit":".."}}}}
    - process_flow → USE WHEN explaining sequential steps 1→2→3 (a how-to).
                     scene: {{"type":"process_flow","title":"..","steps":[{{"label":".."}}, 2-5]}}
    - timeline     → USE WHEN showing events across dates/history.
                     scene: {{"type":"timeline","title":"..","events":[{{"date":"..","label":".."}}, 3-6]}}
    - cycle        → USE WHEN explaining a repeating loop (e.g. water cycle, feedback).
                     scene: {{"type":"cycle","title":"..","steps":[{{"label":".."}}, 3-6]}}
    - pyramid / funnel → USE WHEN showing a hierarchy (pyramid) or a narrowing funnel.
                     scene: {{"type":"pyramid","title":"..","levels":[{{"label":".."}}, 2-5]}}  ("funnel" narrows top→bottom)
    - venn         → USE WHEN showing overlap between 2-3 concepts.
                     scene: {{"type":"venn","title":"..","sets":[{{"label":".."}}, 2-3],"overlap_label":".."}}
    - pictograph   → USE WHEN showing a proportion of people/things ("7 in 10").
                     scene: {{"type":"pictograph","title":"..","total":10,"filled":7,"caption":".."}}
    - bullet_list  → USE WHEN listing 2-6 short key points.
                     scene: {{"type":"bullet_list","title":"..","bullets":["..",".."]}}
    - checklist    → USE WHEN showing do/don't or pros/cons.
                     scene: {{"type":"checklist","title":"..","items":[{{"text":"..","good":true|false}}]}}
    - title_card   → USE WHEN a clean section title / key takeaway is best.
                     scene: {{"type":"title_card","title":"..","subtitle":".."}}

    GUIDANCE: When you DO use a data element, use REAL, plausible numbers that
    match the narration — never fabricate a chart just to add variety. Most beats
    should stay hand-drawn doodles for warmth; reach for an element only when the
    self-check above says yes. You may add "camera": {{"kind":"ken_burns"}} to a
    visually rich DOODLE beat for a slow cinematic zoom (use sparingly).

    ### OUTPUT (JSON ONLY)
    {{
      "topic": "{topic}",
      "beats": [
        {{
          "beat_id": 1,
          "image_prompt": "...",
          "parts": [
            {{"position": 0, "visual_desc": "...", "audio_script": "..."}}
          ]
        }},
        {{
          "beat_id": 2,
          "scene_type": "bar_chart",
          "scene": {{"type": "bar_chart", "title": "Example", "unit": "M",
                     "bars": [{{"label": "A", "value": 3}}, {{"label": "B", "value": 7}}]}},
          "parts": [
            {{"position": 0, "visual_desc": "animated bar chart", "audio_script": "..."}}
          ]
        }}
      ]
    }}
    """

    headers = {
        "Authorization": f"Bearer {OPENROUTER_API_KEY}",
        "Content-Type": "application/json",
        "HTTP-Referer": "https://learning-software.local",
    }
    payload = {
        "model": GROK_MODEL,
        "messages": [{"role": "user", "content": prompt}],
        "response_format": {"type": "json_object"},
    }

    models = [GROK_MODEL]
    for model in models:
        try:
            payload["model"] = model
            log(f"   Trying model: {model}")
            resp = requests.post(
                "https://openrouter.ai/api/v1/chat/completions",
                headers=headers, json=payload, timeout=60,
            )
            resp.raise_for_status()
            content = resp.json()['choices'][0]['message']['content']
            if "```json" in content:
                content = content.split("```json")[1].split("```")[0]
            return json.loads(content)
        except Exception as e:
            log(f"❌ Manifest Error with {model}: {e}")
            if model == models[-1]:
                return None
            log(f"   Retrying with fallback model...")


def generate_image_fal(prompt, output_path, style="normal"):
    # V10 (rebalanced): brings back v8's richness language — "diagram",
    # "simple icons", "clear text labels", "natural flow" — so the scene
    # feels dense and educational, while still explicitly forbidding boxed
    # labels and flowchart containers in the negative prompt to keep the
    # doodle renderer happy.
    if style == "pencil":
        style_suffix = (
            ", detailed hand-drawn whiteboard sketch, graphite pencil on white paper,"
            " mostly simple icons, with only a FEW short, correctly-spelled, clearly"
            " legible labels (1-2 common English words each) next to the key icons,"
            " icons connected by curved arrows where helpful, natural flow,"
            " minimal clean lines, hand-drawn style, technical drawing feel,"
            " no boxes around labels, no rectangular frames, open composition,"
            " shading where appropriate, educational"
        )
        negative_prompt = (
            "color, ink, marker, heavy solid black, photo, realistic, 3d, digital art,"
            " boxes around labels, rectangular frames, framed panels, callout boxes,"
            " labeled containers, flowchart shapes, table cells, grid lines, dividers,"
            " borders around text,"
            " misspelled text, gibberish text, garbled letters, nonsense words,"
            " jumbled letters, distorted text, fake words, long sentences, paragraphs of text"
        )
    elif style == "normal" or style == "sketch":
        style_suffix = (
            ", a frame from a modern software product launch film, clean flat vector graphic design,"
            " pure white background, generous empty space, bold modern sans-serif typography in near-black"
            " with one key word in vivid crimson red, crisp solid flat shapes and clean lines, sharp and"
            " minimal, correctly-spelled short text exactly as given, landscape 16:9"
        )
        negative_prompt = (
            "chat box, chat bubble, message window, code editor, code, terminal, command line,"
            " app screen, browser window, phone, mobile screen, dashboard, UI window, mouse cursor,"
            " hand-drawn, doodle, whiteboard, sketch, people, characters, photo, realistic, 3d,"
            " gradients, shadows, texture, dark background, clutter,"
            " misspelled text, gibberish text, garbled letters, nonsense words,"
            " jumbled letters, distorted text, fake words, long sentences, paragraphs of text"
        )
    else:
        style_suffix = (
            ", colorful hand-drawn whiteboard diagram on pure white background,"
            " mostly simple icons in vivid marker colors, with only a FEW short,"
            " correctly-spelled, clearly legible labels (1-2 common English words each)"
            " beside the key icons, icons connected by curved arrows, natural flow,"
            " fine colored lines, technical illustration feel, elegant clean composition,"
            " a few key educational elements,"
            " no boxes around labels, no rectangular frames, open composition,"
            " labels float next to icons (never inside a shape)"
        )
        negative_prompt = (
            "grayscale, black and white, monochrome, dark background, heavy fills,"
            " painting, realistic, photo, 3d, gradient, blurry, messy, sketch, pencil,"
            " boxes around labels, rectangular frames, framed panels, callout boxes,"
            " labeled containers, flowchart shapes, table cells, grid lines, dividers,"
            " misspelled text, gibberish text, garbled letters, nonsense words,"
            " jumbled letters, distorted text, fake words, long sentences, paragraphs of text"
        )

    full_prompt = prompt + style_suffix

    log(f"🎨 Generating Image ({style}): {prompt[:40]}...")
    url = "https://fal.run/fal-ai/nano-banana"
    headers = {"Authorization": f"Key {FAL_KEY}", "Content-Type": "application/json"}
    payload = {
        "prompt": full_prompt,
        "negative_prompt": negative_prompt,
        "aspect_ratio": "16:9",
        "num_inference_steps": 8,
        "enable_safety_checker": False,
    }
    try:
        resp = requests.post(url, headers=headers, json=payload, timeout=60)
        resp.raise_for_status()
        result = resp.json()
        if 'images' in result and len(result['images']) > 0:
            img_url = result['images'][0]['url']
            with open(output_path, "wb") as f:
                f.write(requests.get(img_url).content)
            return True
        return False
    except Exception as e:
        log(f"❌ Fal Error: {e}")
        return False


def generate_audio_part(text, output_path, voice=None, language_code=None):
    voice_id = get_voice_id(voice)
    if not voice_id:
        log("❌ No voice available. Check your ElevenLabs API key.")
        return False
    url = f"https://api.elevenlabs.io/v1/text-to-speech/{voice_id}"
    headers = {"xi-api-key": ELEVEN_LABS_KEY, "Content-Type": "application/json"}
    if language_code and language_code.lower() not in ['en', 'en-us', 'en-gb']:
        model_id = "eleven_multilingual_v2"
    else:
        model_id = DEFAULT_ELEVEN_MODEL
    payload = {
        "text": text,
        "model_id": model_id,
        "voice_settings": {"stability": 0.5, "similarity_boost": 0.75},
    }
    if language_code:
        payload["language_code"] = language_code
    try:
        resp = requests.post(url, headers=headers, json=payload, timeout=30)
        resp.raise_for_status()
        with open(output_path, 'wb') as f:
            f.write(resp.content)
        return True
    except Exception as e:
        log(f"❌ Audio Error: {e}")
        return False


def _beat_scene_spec(beat):
    """Return the animated-scene spec for a beat, or None if it's a doodle beat."""
    stype = beat.get("scene_type")
    if not stype or not is_animated_scene(stype):
        return None
    scene = dict(beat.get("scene") or {})
    scene.setdefault("type", stype)
    return scene


def _beat_camera(beat):
    """Return a camera directive dict for a beat, or None."""
    cam = beat.get("camera")
    if isinstance(cam, str):
        return {"kind": cam}
    if isinstance(cam, dict) and cam.get("kind"):
        return cam
    return None


def process_video_request(topic, style="normal", voice=None, language=None, max_beats=0):
    try:
        ensure_keys()

        import uuid
        unique_id = str(uuid.uuid4())[:8]

        safe_topic = topic.lower().replace(" ", "_")
        folder_name = f"{safe_topic}_{unique_id}"
        output_base = os.path.join(os.getcwd(), "topic_videos_v10_1")
        work_dir = os.path.join(output_base, folder_name)
        os.makedirs(work_dir, exist_ok=True)

        manifest = generate_beat_manifest(topic, language=language, num_scenes=max_beats)
        if not manifest:
            return None

        raw_beats = manifest.get("beats", [])
        # Keep doodle beats (image_prompt) AND animated-scene beats (scene_type).
        beats = [b for b in raw_beats
                 if isinstance(b, dict) and ("image_prompt" in b or _beat_scene_spec(b))]
        if max_beats > 0:
            beats = beats[:max_beats]

        if not beats:
            log(f"❌ No valid beats found in manifest. Raw beats count: {len(raw_beats)}")
            return None

        final_clips = []
        assets = []
        thumbnail_path = None

        log("\n🚀 Generating assets for all beats in parallel...")
        from concurrent.futures import ThreadPoolExecutor

        image_futures = {}
        audio_futures = {}

        with ThreadPoolExecutor(max_workers=min(len(beats) * 4, 16)) as executor:
            for i, beat in enumerate(beats):
                beat_id = i + 1
                base_name = f"beat_{beat_id}"
                image_path = os.path.join(work_dir, f"{base_name}.png")

                # Scene beats need no AI image — skip Fal for them.
                if not _beat_scene_spec(beat) and beat.get("image_prompt") and not os.path.exists(image_path):
                    image_futures[i] = executor.submit(
                        generate_image_fal, beat["image_prompt"], image_path, style
                    )

                parts = beat.get("parts", [])
                if not parts:
                    narrator_script = beat.get("narrator_script", "")
                    if narrator_script:
                        parts = [{"position": 0, "audio_script": narrator_script, "visual_desc": "full"}]

                for p_idx, part in enumerate(parts):
                    p_audio_path = os.path.join(work_dir, f"{base_name}_part_{p_idx}.mp3")
                    p_script = part.get("audio_script", "")
                    if p_script and not os.path.exists(p_audio_path):
                        audio_futures[(i, p_idx)] = executor.submit(
                            generate_audio_part, p_script, p_audio_path, voice, language
                        )

            for idx, future in image_futures.items():
                try:
                    future.result()
                except Exception as e:
                    log(f"❌ Image gen failed for beat {idx + 1}: {e}")

            for (idx, p_idx), future in audio_futures.items():
                try:
                    future.result()
                except Exception as e:
                    log(f"❌ Audio gen failed for beat {idx + 1} part {p_idx}: {e}")

        log("✅ All API calls done.")

        beat_audio_data = {}
        for i, beat in enumerate(beats):
            beat_id = i + 1
            base_name = f"beat_{beat_id}"
            image_path = os.path.join(work_dir, f"{base_name}.png")
            scene_spec = _beat_scene_spec(beat)

            # Doodle beats require their image; scene beats don't.
            if not scene_spec and not os.path.exists(image_path):
                continue

            if os.path.exists(image_path):
                assets.append({"type": "image", "path": image_path, "beat": beat_id})
                if not thumbnail_path:
                    thumbnail_path = image_path

            parts = beat.get("parts", [])
            if not parts:
                narrator_script = beat.get("narrator_script", "")
                if narrator_script:
                    parts = [{"position": 0, "audio_script": narrator_script, "visual_desc": "full"}]
                else:
                    continue

            audio_clips = []
            segments = []
            for p_idx, part in enumerate(parts):
                p_audio_path = os.path.join(work_dir, f"{base_name}_part_{p_idx}.mp3")
                p_position = part.get("position", p_idx)
                if os.path.exists(p_audio_path):
                    assets.append({"type": "audio", "path": p_audio_path, "beat": beat_id, "part": p_idx})
                    try:
                        ac = AudioFileClip(p_audio_path)
                        audio_clips.append(ac)
                        segments.append({
                            "position": p_position,
                            "duration": ac.duration + 0.3,
                        })
                        log(f"   🎙️ Beat {beat_id} Part {p_idx} (pos={p_position}): {ac.duration:.1f}s")
                    except Exception as e:
                        log(f"   ⚠️ Audio read error: {e}")

            if not audio_clips:
                continue

            full_audio = concatenate_audioclips(audio_clips)
            total_duration = full_audio.duration + 1.0
            log(f"   📊 Beat {beat_id}: {len(segments)} segments, total duration: {total_duration:.1f}s")
            beat_audio_data[i] = (full_audio, segments, total_duration)

        log("\n🎬 Generating all doodle videos in parallel...")

        def _generate_doodle(beat_idx):
            beat_id = beat_idx + 1
            base_name = f"beat_{beat_id}"
            img = os.path.join(work_dir, f"{base_name}.png")
            out = os.path.join(work_dir, f"{base_name}_doodle.mp4")
            _, segs, dur = beat_audio_data[beat_idx]
            if os.path.exists(out):
                return
            scene_spec = _beat_scene_spec(beats[beat_idx])
            if scene_spec:
                # Animated element rendered over the SAME narration length (dur),
                # so it stays in sync with the voiceover just like a doodle beat.
                log(f"   📈 Beat {beat_id}: animated {scene_spec.get('type')} scene ({dur:.1f}s)")
                try:
                    render_scene_to_file(scene_spec, out, duration=dur, style=style)
                    return
                except Exception as e:
                    log(f"   ⚠️ Scene render failed for beat {beat_id} ({e}); falling back to doodle.")
                    if not os.path.exists(img):
                        return
            gen = DoodleVideoGeneratorV10_1(img, out, segments=segs, duration=dur, style=style)
            gen.generate()

        with ThreadPoolExecutor(max_workers=min(len(beat_audio_data), 4)) as executor:
            doodle_futures = {
                executor.submit(_generate_doodle, i): i for i in beat_audio_data
            }
            for future in doodle_futures:
                idx = doodle_futures[future]
                try:
                    future.result()
                except Exception as e:
                    log(f"   ❌ Doodle Error for beat {idx + 1}: {e}")

        log("✅ All doodles done. Muxing...")

        for i in sorted(beat_audio_data.keys()):
            beat_id = i + 1
            base_name = f"beat_{beat_id}"
            final_beat_path = os.path.join(work_dir, f"{base_name}_doodle.mp4")
            full_audio = beat_audio_data[i][0]

            if not os.path.exists(final_beat_path):
                log(f"   ⚠️ No doodle for beat {beat_id}, skipping.")
                continue

            try:
                video_clip = VideoFileClip(final_beat_path)
                cam = _beat_camera(beats[i])
                if cam:
                    try:
                        kind = cam.pop("kind")
                        video_clip = apply_camera(video_clip, kind=kind, **cam)
                        log(f"   🎥 Beat {beat_id}: camera '{kind}'")
                    except Exception as e:
                        log(f"   ⚠️ Camera failed on beat {beat_id} ({e}).")
                video_clip = video_clip.set_audio(full_audio)
                final_clips.append(video_clip)

                muxed_beat_path = os.path.join(work_dir, f"beat_{beat_id}_muxed.mp4")
                video_clip.write_videofile(muxed_beat_path, codec="libx264", audio_codec="aac")
                assets.append({"type": "doodle_video", "path": muxed_beat_path, "beat": beat_id})
                log(f"   ✅ Beat {beat_id} ready.")
            except Exception as e:
                log(f"   ❌ Mux Error: {e}")

        if final_clips:
            log("\n🎞️ Stitching...")
            out_path = os.path.join(work_dir, f"video_{unique_id}_{style}_v10_1.mp4")
            concatenate_videoclips(final_clips).write_videofile(out_path, codec="libx264", audio_codec="aac")
            log(f"🎉 Done: {out_path}")

            return {
                "video_path": out_path,
                "thumbnail_path": thumbnail_path,
                "assets": assets,
                "manifest": {
                    "style": style,
                    "voice": voice,
                    "language": language,
                    "video_mode": "usual_v10_1",
                    "beats": beats,
                },
            }
        else:
            log("❌ No clips.")
            return None

    except Exception as e:
        log(f"❌ Critical Process Error: {e}")
        return None


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("topic", help="Topic")
    parser.add_argument("--output_dir", default="topic_videos_v10_1", help="Output dir")
    parser.add_argument("--max_beats", type=int, default=0)
    parser.add_argument("--style", default="normal", choices=["normal", "solid", "pencil"], help="Image/Doodle style")
    parser.add_argument("--voice", default=None,
                        help="Voice name (from your ElevenLabs account) or voice ID.")
    parser.add_argument("--language", default=None,
                        help="ISO 639-1 language code.")
    parser.add_argument("--list_voices", action="store_true")
    args = parser.parse_args()

    if args.list_voices:
        print("\n🎙️  Fetching voices from your ElevenLabs account...")
        voices = get_voices()
        if not voices:
            print("❌ Could not fetch voices.")
            sys.exit(1)
        print(f"\n✅ Found {len(voices)} voices:\n")
        for name, voice_id in sorted(voices.items()):
            print(f"    • {name} ({voice_id[:8]}...)")
        sys.exit(0)

    process_video_request(args.topic, style=args.style, voice=args.voice,
                          language=args.language, max_beats=args.max_beats)


if __name__ == "__main__":
    main()
