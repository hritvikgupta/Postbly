import cv2
import numpy as np
from moviepy.editor import VideoClip
import os

class DoodleVideoGeneratorV10_1:
    """
    V10: V8 base + consistent-thickness progressive reveal.

    Fix vs V8: V8 drew the partial active contour as a 12-px polylines outline,
    then snapped to a filled drawContours once the contour completed. This made
    every glyph visibly fatten then collapse mid-stroke. V10 pre-computes each
    glyph's filled mask and progressively reveals it by ANDing a swept brush
    mask with the glyph fill — so revealed pixels are always at the glyph's
    true thickness throughout the animation.
    """

    BRUSH_THICKNESS_MAX = 56   # brush cap for the active-contour sweep
    BRUSH_THICKNESS_MIN = 6    # brush floor (so very thin contours still draw)

    def __init__(self, image_path, output_path, segments=None, duration=5.0, fps=24, style='normal'):
        self.image_path = image_path
        self.output_path = output_path
        self.segments = segments if segments else []
        self.duration = duration
        self.fps = fps
        self.style = style
        self.width = 1920
        self.height = 1080
        self.is_dark_bg = False

    def _get_cleaned_image(self, img_bgr):
        gray = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2GRAY)
        mean_brightness = np.mean(gray)
        self.is_dark_bg = (mean_brightness < 127)
        thresh_type = cv2.THRESH_BINARY if self.is_dark_bg else cv2.THRESH_BINARY_INV

        if self.style == 'solid':
            blurred = cv2.GaussianBlur(gray, (3, 3), 0)
            _, binary = cv2.threshold(blurred, 0, 255, thresh_type + cv2.THRESH_OTSU)
            return binary
        else:
            binary_sketch = cv2.adaptiveThreshold(
                gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, thresh_type, 11, 2
            )
            # Adaptive threshold only keeps the EDGES of large filled regions, which
            # hollows out big/bold text (e.g. the title) into outlines. OR in a
            # global threshold so genuinely solid dark (or bright, on dark bg)
            # regions stay fully filled.
            if self.is_dark_bg:
                _, solid = cv2.threshold(gray, 145, 255, cv2.THRESH_BINARY)
            else:
                _, solid = cv2.threshold(gray, 110, 255, cv2.THRESH_BINARY_INV)
            combined = cv2.bitwise_or(binary_sketch, solid)
            kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (2, 2))
            return cv2.morphologyEx(combined, cv2.MORPH_OPEN, kernel)

    def _cluster_glyphs_into_lines(self, glyphs):
        if not glyphs:
            return []
        y_sorted = sorted(glyphs, key=lambda g: g['y'])
        lines = []
        for g in y_sorted:
            best_line_idx = -1
            g_cy = g['center'][1]
            g_h = g['h']
            for idx, line in enumerate(lines):
                l_avg_cy = sum(item['center'][1] for item in line) / len(line)
                l_avg_h = sum(item['h'] for item in line) / len(line)
                if abs(g_cy - l_avg_cy) < (max(g_h, l_avg_h) * 0.5):
                    best_line_idx = idx
                    break
            if best_line_idx != -1:
                lines[best_line_idx].append(g)
            else:
                lines.append([g])
        lines.sort(key=lambda line: sum(item['y'] for item in line) / len(line))
        return lines

    def _merge_words_in_line(self, sorted_line):
        if not sorted_line:
            return []
        merged = []
        current_meta = sorted_line[0]
        for next_g in sorted_line[1:]:
            h1 = current_meta['h']
            h2 = next_g['h']
            avg_h = (h1 + h2) / 2
            r1 = current_meta['x'] + current_meta['w']
            l2 = next_g['x']
            gap = l2 - r1
            horizontal_match = gap < (avg_h * 1.2) and gap > -(avg_h * 0.5)
            if horizontal_match:
                new_x = min(current_meta['x'], next_g['x'])
                new_y = min(current_meta['y'], next_g['y'])
                new_r = max(current_meta['x'] + current_meta['w'], next_g['x'] + next_g['w'])
                new_b = max(current_meta['y'] + current_meta['h'], next_g['y'] + next_g['h'])
                current_meta['x'] = new_x
                current_meta['y'] = new_y
                current_meta['w'] = new_r - new_x
                current_meta['h'] = new_b - new_y
                current_meta['area'] += next_g['area']
                current_meta['center'] = (new_x + current_meta['w'] / 2, new_y + current_meta['h'] / 2)
                current_meta['contours'].extend(next_g['contours'])
                current_meta['total_len'] += next_g['total_len']
                current_meta['fill_mask'] = cv2.bitwise_or(current_meta['fill_mask'], next_g['fill_mask'])
            else:
                merged.append(current_meta)
                current_meta = next_g
        merged.append(current_meta)
        return merged

    def generate(self):
        print(f"🎬 Processing Doodle V10.1 ({self.style}, consistent-thickness reveal) for: {self.image_path}")

        if not os.path.exists(self.image_path):
            raise FileNotFoundError(f"Image not found: {self.image_path}")

        original_img = cv2.imread(self.image_path)
        h, w = original_img.shape[:2]
        scale = min(self.width / w, self.height / h)
        new_w, new_h = int(w * scale), int(h * scale)
        original_resized = cv2.resize(original_img, (new_w, new_h))

        y_offset = (self.height - new_h) // 2
        x_offset = (self.width - new_w) // 2

        ink_map = self._get_cleaned_image(original_resized)

        num_labels, labels, stats, centroids = cv2.connectedComponentsWithStats(ink_map, connectivity=8)
        glyphs = []
        for i in range(1, num_labels):
            x, y, w_bb, h_bb, area = stats[i]
            cx, cy = x + w_bb / 2, y + h_bb / 2
            if area > 10:
                component_mask = (labels == i).astype(np.uint8) * 255
                contours, _ = cv2.findContours(component_mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
                if contours:
                    shifted_contours = []
                    total_p = 0
                    # Pre-compute the glyph's filled mask at full canvas size — this is
                    # the "true shape" we AND the brush sweep against.
                    fill_mask = np.zeros((self.height, self.width), dtype=np.uint8)
                    for cnt in contours:
                        cnt_shift = cnt.copy()
                        cnt_shift[:, 0, 0] += x_offset
                        cnt_shift[:, 0, 1] += y_offset
                        p = cv2.arcLength(cnt_shift, True)
                        shifted_contours.append({'pts': cnt_shift, 'len': p})
                        total_p += p
                        cv2.drawContours(fill_mask, [cnt_shift], -1, 255, -1)
                    # Also fill any small connected-component pixels not in the external
                    # contours (e.g. internal holes/strokes) so the visible result matches v8.
                    comp_full = np.zeros((self.height, self.width), dtype=np.uint8)
                    comp_full[y_offset:y_offset + new_h, x_offset:x_offset + new_w] = component_mask
                    fill_mask = cv2.bitwise_or(fill_mask, comp_full)

                    glyphs.append({
                        'id': i, 'x': x, 'y': y, 'w': w_bb, 'h': h_bb,
                        'area': area,
                        'contours': shifted_contours,
                        'total_len': total_p,
                        'center': (cx, cy),
                        'fill_mask': fill_mask,
                    })

        # Merge first, then section. If we sectioned individual letters first,
        # a word straddling a section boundary (e.g. "vaccines" with "vacc" on
        # the left and "ines" on the right) would get split — the two halves
        # would draw at different segment times with unrelated elements in
        # between. Doing merge → section keeps each word a single atom that
        # always draws to completion before the renderer moves on.

        # 1. Cluster ALL glyphs into visual lines (across the whole canvas).
        all_lines = self._cluster_glyphs_into_lines(glyphs)

        # 2. Merge words within each line (left-to-right kerning-based grouping).
        merged_atoms = []
        for line in all_lines:
            line.sort(key=lambda g: g['x'])
            merged_atoms.extend(self._merge_words_in_line(line))

        # 3. Assign each merged atom to a section based on its center. The
        # center is now the center of the WORD (or icon), not a stray letter,
        # so the whole word lands in one section. Insertion order from steps
        # 1-2 is already top-to-bottom-then-left-to-right, which is exactly
        # the draw order we want inside each section.
        num_sections = len(self.segments) if self.segments else 1
        section_width = new_w / num_sections

        glyph_sections = {}
        for atom in merged_atoms:
            atom_cx = atom['x'] + atom['w'] / 2
            section_idx = min(int(atom_cx / section_width), num_sections - 1)
            glyph_sections.setdefault(section_idx, []).append(atom)

        if self.is_dark_bg:
            full_canvas_ref = np.zeros((self.height, self.width, 3), dtype=np.uint8)
        else:
            full_canvas_ref = np.full((self.height, self.width, 3), 255, dtype=np.uint8)

        ink_display = full_canvas_ref[y_offset:y_offset + new_h, x_offset:x_offset + new_w].copy()
        mask_bool = (ink_map > 0)
        ink_display[mask_bool] = original_resized[mask_bool]
        full_canvas_ref[y_offset:y_offset + new_h, x_offset:x_offset + new_w] = ink_display

        segment_times = []
        if self.segments:
            sorted_segments = sorted(self.segments, key=lambda s: s.get('position', 0))
            current_time = 0.0
            for seq_idx, seg in enumerate(sorted_segments):
                seg_duration = seg.get('duration', 3.0)
                segment_times.append({
                    'section_idx': seq_idx,
                    'start': current_time,
                    'end': current_time + seg_duration,
                })
                current_time += seg_duration

        brush_min = self.BRUSH_THICKNESS_MIN
        brush_max = self.BRUSH_THICKNESS_MAX

        # Pre-compute per-glyph time weights (sqrt(total_len) compresses the
        # dynamic range — small glyphs get more visual time than pure linear,
        # big glyphs less). Also pre-compute per-glyph brush thickness, scaled
        # to glyph height so a 5-px dot doesn't get instantly covered by a 56-px
        # brush. These two together make reveal pacing feel uniform across
        # glyphs of very different sizes.
        for sec_idx, glist in glyph_sections.items():
            for g in glist:
                # Force left-to-right reveal within the atom: sort contours by
                # their leftmost x. This guards against the merge step storing
                # contours in a non-positional order (e.g. when a glyph
                # contributes multiple contours, or when component extraction
                # iterates by label-id rather than position).
                g['contours'].sort(key=lambda c: int(c['pts'][:, 0, 0].min()))

                g['time_weight'] = max(4.0, g['total_len']) ** 0.5
                bt = int(np.clip(g['h'] * 0.45, brush_min, brush_max))
                if bt % 2 == 0:
                    bt += 1
                g['brush'] = bt

        def make_frame(t):
            if self.is_dark_bg:
                frame = np.zeros((self.height, self.width, 3), dtype=np.uint8)
            else:
                frame = np.full((self.height, self.width, 3), 255, dtype=np.uint8)

            reveal_mask = np.zeros((self.height, self.width), dtype=np.uint8)

            if self.segments and segment_times:
                for seg_info in segment_times:
                    sec_idx = seg_info['section_idx']
                    seg_start = seg_info['start']
                    seg_end = seg_info['end']

                    if sec_idx not in glyph_sections:
                        continue
                    glyphs_in_section = glyph_sections[sec_idx]
                    if not glyphs_in_section:
                        continue

                    if t < seg_start:
                        continue
                    elif t >= seg_end:
                        for glyph in glyphs_in_section:
                            reveal_mask = cv2.bitwise_or(reveal_mask, glyph['fill_mask'])
                    else:
                        # Uniform-pacing reveal: walk a cumulative *weight* axis
                        # (sqrt of contour length, floored), not raw arc length.
                        # Each glyph gets a visually similar time slice, and
                        # within each glyph the brush size is scaled to the
                        # glyph's height so small glyphs don't pop in.
                        seg_progress = (t - seg_start) / (seg_end - seg_start)
                        total_weight = sum(g['time_weight'] for g in glyphs_in_section)
                        if total_weight <= 0:
                            continue
                        target_total_w = total_weight * seg_progress

                        cum_w = 0.0
                        active_idx = -1
                        intra_progress = 0.0
                        for idx, g in enumerate(glyphs_in_section):
                            gw = g['time_weight']
                            if cum_w + gw >= target_total_w:
                                active_idx = idx
                                intra_progress = (target_total_w - cum_w) / gw if gw > 0 else 1.0
                                break
                            cum_w += gw
                            reveal_mask = cv2.bitwise_or(reveal_mask, g['fill_mask'])

                        if active_idx == -1:
                            continue

                        active_glyph = glyphs_in_section[active_idx]
                        within_glyph_len = active_glyph['total_len'] * intra_progress
                        active_brush = active_glyph['brush']

                        brush_sweep = np.zeros((self.height, self.width), dtype=np.uint8)
                        current_len = 0.0
                        for c in active_glyph['contours']:
                            c_len = c['len']
                            if current_len + c_len <= within_glyph_len:
                                cv2.drawContours(brush_sweep, [c['pts']], -1, 255, -1)
                                cv2.polylines(brush_sweep, [c['pts']], True, 255, active_brush)
                                current_len += c_len
                            else:
                                # Active (partially-drawn) contour. v10 traced the
                                # contour BOUNDARY in findContours order — for a
                                # WIDE connected word-chunk that walks the outline
                                # loop (across the top of every letter, then back
                                # along the bottom), so letters appear top-then-
                                # bottom and look randomized. Fix: for a wide chunk,
                                # reveal its boundary points in LEFT-TO-RIGHT (x)
                                # order as marker dabs, so the chunk writes left to
                                # right. Compact/tall shapes (icons, single letters)
                                # keep v10's exact perimeter brush stroke.
                                needed = within_glyph_len - current_len
                                if needed > 0 and c_len > 0:
                                    pts = c['pts']
                                    xs = pts[:, 0, 0]
                                    cw = int(xs.max() - xs.min())
                                    chh = int(pts[:, 0, 1].max() - pts[:, 0, 1].min())
                                    frac = needed / c_len
                                    if cw > 150 and cw > chh * 2.2:
                                        order = np.argsort(xs)
                                        k = max(1, int(frac * len(order)))
                                        r = max(2, active_brush // 2)
                                        for px, py in pts[order[:k]][:, 0, :]:
                                            cv2.circle(brush_sweep, (int(px), int(py)), r, 255, -1)
                                    else:
                                        num_pts = len(pts)
                                        pts_to_draw = max(2, int(frac * num_pts))
                                        cv2.polylines(
                                            brush_sweep, [pts[:pts_to_draw]],
                                            False, 255, active_brush,
                                        )
                                break

                        partial = cv2.bitwise_and(brush_sweep, active_glyph['fill_mask'])
                        # Solid-fill the active glyph LEFT-TO-RIGHT up to the write
                        # head. The brush band alone is thinner than large/bold glyph
                        # bodies, so big text (e.g. the title) would otherwise read as
                        # a hollow outline. This fills each glyph in as it's drawn and
                        # guarantees solid letters by the time the sweep completes.
                        fm = active_glyph['fill_mask']
                        xext = active_glyph.get('x_extent')
                        if xext is None:
                            cols = np.where(fm.any(axis=0))[0]
                            xext = (int(cols[0]), int(cols[-1])) if len(cols) else None
                            active_glyph['x_extent'] = xext
                        if xext is not None:
                            x0, x1 = xext
                            cut = x0 + int((x1 - x0 + 1) * max(0.0, min(1.0, intra_progress)))
                            if cut > x0:
                                col = np.zeros((self.height, self.width), dtype=np.uint8)
                                col[:, x0:cut] = 255
                                partial = cv2.bitwise_or(partial, cv2.bitwise_and(fm, col))
                        reveal_mask = cv2.bitwise_or(reveal_mask, partial)
            else:
                reveal_mask[:] = 255

            mask_bool = (reveal_mask > 0)
            frame[mask_bool] = full_canvas_ref[mask_bool]
            return frame[:, :, ::-1]

        clip = VideoClip(make_frame, duration=self.duration)
        clip.write_videofile(
            self.output_path, fps=self.fps, codec='libx264',
            preset='ultrafast', audio_codec='aac', threads=4, logger=None,
        )
        print(f"✅ Created V10.1 Video (Style={self.style}): {self.output_path}")


if __name__ == "__main__":
    import sys
    if len(sys.argv) > 2:
        dur = 5.0
        style = 'normal'
        if len(sys.argv) > 3:
            try:
                dur = float(sys.argv[3])
                if len(sys.argv) > 4:
                    style = sys.argv[4]
            except ValueError:
                style = sys.argv[3]
        gen = DoodleVideoGeneratorV10_1(sys.argv[1], sys.argv[2], duration=dur, style=style)
        gen.generate()
