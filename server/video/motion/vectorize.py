#!/usr/bin/env python3
"""
Raster illustration -> SVG split into separate OBJECTS, so each object can move on its own.

Colour layers come from k-means, as Doodle AI's generate_vector.py does (extract_color_layers +
contours_to_svg_path). Unlike it, the foreground is also split into objects: pixels that touch
(after a small dilation, so one drawn thing stays one object) form one object, and each object
gets its own paths, one per colour.

usage: vectorize.py <image> <out.json> [max_colors]
out: { w, h, bg, objects: [ { id, bbox: [x, y, w, h], paths: [ { d, fill } ] } ] }  (reading order)
"""
import json
import sys

import cv2
import numpy as np


def color_layers(img, max_colors):
    h, w = img.shape[:2]
    pixels = img.reshape(-1, 3).astype(np.float32)
    k = min(max_colors, max(2, len(np.unique(pixels, axis=0))))
    criteria = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 20, 1.0)
    _, labels, centers = cv2.kmeans(pixels, k, None, criteria, 5, cv2.KMEANS_PP_CENTERS)
    labels = labels.reshape(h, w)
    centers = centers.astype(np.uint8)
    # background: the frequent colour along the border
    border = np.concatenate([labels[0, :], labels[-1, :], labels[:, 0], labels[:, -1]])
    bg = int(np.bincount(border, minlength=k).argmax())
    return labels, centers, bg


def path_d(contours, eps=0.6):
    parts = []
    for c in contours:
        if len(c) < 3 or cv2.contourArea(c) < 4:
            continue
        a = cv2.approxPolyDP(c, max(0.3, eps * cv2.arcLength(c, True) / 1000.0), True)
        if len(a) < 3:
            continue
        p = a.reshape(-1, 2)
        parts.append("M" + " L".join(f"{x},{y}" for x, y in p) + "Z")
    return " ".join(parts)


def main():
    src, out = sys.argv[1], sys.argv[2]
    max_colors = int(sys.argv[3]) if len(sys.argv) > 3 else 10
    img = cv2.imread(src)
    img = cv2.bilateralFilter(img, 7, 40, 40)  # flatten noise so colour regions stay clean
    h, w = img.shape[:2]
    labels, centers, bg = color_layers(img, max_colors)
    fg = (labels != bg).astype(np.uint8) * 255
    # one drawn thing = one object: join pieces that nearly touch
    r = max(3, int(min(w, h) / 90))
    joined = cv2.dilate(fg, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1)))
    n, comp, stats, _ = cv2.connectedComponentsWithStats(joined, connectivity=8)
    min_area = w * h * 0.0015
    objects = []
    for i in range(1, n):
        x, y, bw, bh, area = stats[i]
        if area < min_area:
            continue
        region = (comp == i).astype(np.uint8)
        paths = []
        for c in range(len(centers)):
            if c == bg:
                continue
            m = ((labels == c).astype(np.uint8) & region) * 255
            if cv2.countNonZero(m) < 12:
                continue
            cs, _ = cv2.findContours(m, cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)
            d = path_d(cs)
            if d:
                b, g, rr = (int(v) for v in centers[c])
                paths.append({"d": d, "fill": f"#{rr:02x}{g:02x}{b:02x}", "area": int(cv2.countNonZero(m))})
        if paths:
            # paint larger colour regions first so details sit on top
            paths.sort(key=lambda p: -p["area"])
            objects.append({"bbox": [int(x), int(y), int(bw), int(bh)], "paths": [{"d": p["d"], "fill": p["fill"]} for p in paths]})
    # reading order: top-to-bottom rows, left-to-right within a row
    objects.sort(key=lambda o: (round((o["bbox"][1] + o["bbox"][3] / 2) / (h / 3)), o["bbox"][0]))
    for i, o in enumerate(objects):
        o["id"] = i
    b, g, rr = (int(v) for v in centers[bg])
    json.dump({"w": w, "h": h, "bg": f"#{rr:02x}{g:02x}{b:02x}", "objects": objects}, open(out, "w"))
    print(json.dumps({"objects": len(objects), "paths": sum(len(o["paths"]) for o in objects), "bg": f"#{rr:02x}{g:02x}{b:02x}"}))


if __name__ == "__main__":
    main()
