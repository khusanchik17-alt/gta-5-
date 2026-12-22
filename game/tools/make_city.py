"""Procedural city model generator (original layout, no external assets).

Builds a wide block grid with roads, dense buildings of varied height, a
harbor strip with water, parks and street trees. Renders three views with a
small numpy z-buffer rasterizer:
  previews/city_top.png     - top-down
  previews/city_street.png  - street level, looking down an avenue
  previews/city_maket.png   - oblique model (maquette) view
and writes assets/models/city.glb.

Usage:  python make_city.py
Requires: tools/requirements.txt (install in a venv)
"""
import os
import numpy as np
import trimesh
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT_GLB = os.path.join(ROOT, "assets", "models", "city.glb")
PREV_DIR = os.path.join(ROOT, "previews")

RNG = np.random.default_rng(42)
GRID_MIN, GRID_MAX = -7, 6   # block indices (14 x 14 blocks)
BLOCK = 46.0                 # block size (m)
ROAD = 14.0                  # road width (m)
PITCH = BLOCK + ROAD
SIDEWALK = 1.5

PALETTE = [
    (0.78, 0.74, 0.68), (0.62, 0.66, 0.72), (0.84, 0.82, 0.76),
    (0.55, 0.58, 0.62), (0.70, 0.62, 0.56), (0.66, 0.74, 0.70),
    (0.80, 0.70, 0.60), (0.48, 0.52, 0.58),
]
ROAD_C = (0.22, 0.23, 0.25)
GROUND_C = (0.45, 0.55, 0.40)
WATER_C = (0.20, 0.42, 0.55)
GLASS_C = (0.30, 0.40, 0.50)
TREE_C = (0.25, 0.48, 0.25)
TRUNK_C = (0.36, 0.26, 0.18)
SIDEWALK_C = (0.72, 0.72, 0.70)
PARK_C = (0.40, 0.62, 0.34)
ROOF_C = (0.60, 0.60, 0.62)


def _color(c):
    return np.array([*(np.array(c) * 255).astype(int), 255], dtype=np.uint8)


def box(x0, x1, y0, y1, z0, z1, color):
    m = trimesh.creation.box(extents=[x1 - x0, y1 - y0, z1 - z0])
    m.apply_translation([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2])
    m.visual.face_colors = _color(color)
    return m


def tree(x, z):
    trunk = trimesh.creation.cylinder(radius=0.25, height=2.6, sections=6)
    trunk.apply_translation([x, 1.3, z])
    trunk.visual.face_colors = _color(TRUNK_C)
    crown = trimesh.creation.icosphere(subdivisions=0, radius=1.9)
    crown.vertices = crown.vertices + RNG.normal(0, 0.10, crown.vertices.shape)
    crown.apply_translation([x, 4.2, z])
    crown.visual.face_colors = _color(TREE_C)
    return [trunk, crown]


def build_city():
    parts = []
    lo = GRID_MIN * PITCH
    hi = (GRID_MAX + 1) * PITCH - ROAD
    # ground, roads, harbor water on the west side
    parts.append(box(lo - 90, hi + 90, -0.2, 0.0, lo - 90, hi + 90, GROUND_C))
    parts.append(box(lo - 6, hi + 6, 0.0, 0.05, lo - 6, hi + 6, ROAD_C))
    parts.append(box(lo - 260, lo - 14, -0.6, -0.1, lo - 90, hi + 90, WATER_C))

    for i in range(GRID_MIN, GRID_MAX + 1):
        for j in range(GRID_MIN, GRID_MAX + 1):
            x0, z0 = i * PITCH, j * PITCH
            x1, z1 = x0 + BLOCK, z0 + BLOCK
            mx, mz = (x0 + x1) / 2, (z0 + z1) / 2
            dist = np.hypot(mx, mz)
            # downtown in the middle: taller towers, lower toward the edges
            base_h = max(10.0, 95.0 - dist * 0.22)

            parts.append(box(x0 - SIDEWALK, x1 + SIDEWALK, 0.0, 0.25,
                             z0 - SIDEWALK, z1 + SIDEWALK, SIDEWALK_C))

            if (i * 3 + j * 5) % 7 == 0:  # park block
                parts.append(box(x0 + 4, x1 - 4, 0.25, 0.45, z0 + 4, z1 - 4, PARK_C))
                for _ in range(5):
                    parts.extend(tree(RNG.uniform(x0 + 8, x1 - 8), RNG.uniform(z0 + 8, z1 - 8)))
                continue

            cols = rows = 3
            cw = (BLOCK - 4) / cols
            for a in range(cols):
                for b in range(rows):
                    if RNG.random() < 0.06:
                        continue  # small open lot
                    bx0 = x0 + 2 + a * cw + 1
                    bx1 = bx0 + cw - 2.5
                    bz0 = z0 + 2 + b * cw + 1
                    bz1 = bz0 + cw - 2.5
                    h = base_h * RNG.uniform(0.55, 1.25)
                    col = PALETTE[RNG.integers(len(PALETTE))]
                    parts.append(box(bx0, bx1, 0.25, h, bz0, bz1, col))
                    # glass band near the top
                    parts.append(box(bx0 - 0.02, bx1 + 0.02, h - 6, h - 4,
                                     bz0 - 0.02, bz1 + 0.02, GLASS_C))
                    if RNG.random() < 0.5:  # rooftop unit
                        parts.append(box(bx0 + 2, bx0 + 5, h, h + 2.2,
                                         bz0 + 2, bz0 + 5, ROOF_C))

            for t in range(3):  # street trees along the south sidewalk
                parts.extend(tree(x0 + (t + 0.5) * BLOCK / 3, z1 + 3.0))
    return parts


# ---------------------------------------------------------------- rendering

def _rasterize(parts, eye, target, W, H, focal_ratio=0.9,
               fog=None, near=0.5, sky_top=(0.62, 0.76, 0.92), sky_bot=(0.93, 0.95, 0.98)):
    """Numpy z-buffer renderer: perspective-correct depth, near-plane clipping,
    flat shading, optional distance fog as (start, end) in metres."""
    tris, cols, nrm = [], [], []
    for part in parts:
        tris.append(part.vertices[part.faces])
        nrm.append(part.face_normals)
        cols.append(part.visual.face_colors[:, :3] / 255.0)
    T = np.concatenate(tris)
    N = np.concatenate(nrm)
    C = np.concatenate(cols)

    fwd = target - eye
    fwd = fwd / np.linalg.norm(fwd)
    hint = np.array([0.0, 1.0, 0.0]) if abs(fwd[1]) < 0.99 else np.array([0.0, 0.0, -1.0])
    right = np.cross(fwd, hint)
    right /= np.linalg.norm(right)
    up = np.cross(right, fwd)
    f = W * focal_ratio

    # sky gradient
    t = np.linspace(0, 1, H)[:, None]
    sky = np.array(sky_top) * (1 - t) + np.array(sky_bot) * t
    img = np.repeat(sky[:, None, :], W, axis=1)
    depth = np.full((H, W), -np.inf)

    light = np.array([0.45, 0.85, 0.35]); light /= np.linalg.norm(light)
    shade = np.clip(np.abs(N @ light), 0.4, 1.0)

    # cull whole triangles that are far outside the view bounding volume (cheap)
    cam_pts = (T.reshape(-1, 3) - eye) @ np.stack([right, up, fwd], axis=1)
    cam_pts = cam_pts.reshape(-1, 3, 3)
    keep = (cam_pts[:, :, 2] > -1e4).any(axis=1)

    for k in np.where(keep)[0]:
        v = cam_pts[k]
        # Sutherland-Hodgman against z >= near
        poly = []
        for a_i in range(3):
            a = v[a_i]; b = v[(a_i + 1) % 3]
            ain = a[2] >= near; bin_ = b[2] >= near
            if ain:
                poly.append(a)
            if ain != bin_:
                tt = (near - a[2]) / (b[2] - a[2])
                poly.append(a + tt * (b - a))
        if len(poly) < 3:
            continue
        base_col = C[k] * shade[k]
        zmean = float(np.mean([p[2] for p in poly]))
        col = base_col
        if fog is not None:
            fa = np.clip((zmean - fog[0]) / (fog[1] - fog[0]), 0, 1)
            col = base_col * (1 - fa) + np.array(sky_bot) * fa
        for q in range(1, len(poly) - 1):
            tri = np.array([poly[0], poly[q], poly[q + 1]])
            zc = tri[:, 2]
            x = W / 2 + f * tri[:, 0] / zc
            y = H / 2 - f * tri[:, 1] / zc
            iz = 1.0 / zc
            x0 = max(int(np.floor(x.min())), 0); x1 = min(int(np.ceil(x.max())), W - 1)
            y0 = max(int(np.floor(y.min())), 0); y1 = min(int(np.ceil(y.max())), H - 1)
            if x0 > x1 or y0 > y1:
                continue
            d = (y[1] - y[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (y[0] - y[2])
            if abs(d) < 1e-9:
                continue
            gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
            b0 = ((y[1] - y[2]) * (gx - x[2]) + (x[2] - x[1]) * (gy - y[2])) / d
            b1 = ((y[2] - y[0]) * (gx - x[2]) + (x[0] - x[2]) * (gy - y[2])) / d
            b2 = 1 - b0 - b1
            inside = (b0 >= -1e-6) & (b1 >= -1e-6) & (b2 >= -1e-6)
            if not inside.any():
                continue
            dz = b0 * iz[0] + b1 * iz[1] + b2 * iz[2]
            sub_d = depth[y0:y1 + 1, x0:x1 + 1]
            m = inside & (dz > sub_d)
            if not m.any():
                continue
            sub_d[m] = dz[m]
            img[y0:y1 + 1, x0:x1 + 1][m] = col
    return np.clip(img, 0, 1) ** (1 / 1.1)


def render_views(parts):
    os.makedirs(PREV_DIR, exist_ok=True)
    W, H = 1100, 760
    all_v = np.concatenate([p.vertices for p in parts])
    lo, hi = all_v.min(0), all_v.max(0)
    center = (lo + hi) / 2
    D = np.linalg.norm(hi - lo)

    # 1. top-down (slightly off-vertical so the basis stays well defined)
    top_eye = center + np.array([0.0, D * 0.9, D * 0.02])
    img = _rasterize(parts, top_eye, center, W, H, focal_ratio=0.85)
    plt.imsave(os.path.join(PREV_DIR, "city_top.png"), img)
    print("top done", flush=True)

    # 2. street level: standing on the avenue between block columns 0 and 1,
    #    looking down the avenue toward the downtown core
    road_x = 0 * PITCH + BLOCK + ROAD / 2
    street_eye = np.array([road_x, 1.8, -330.0])
    street_tgt = np.array([road_x - 6.0, 14.0, 60.0])
    img = _rasterize(parts, street_eye, street_tgt, W, H, focal_ratio=0.95,
                     fog=(220.0, 620.0), near=0.3)
    plt.imsave(os.path.join(PREV_DIR, "city_street.png"), img)
    print("street done", flush=True)

    # 3. maquette: oblique model view from the south-east, looking at the core
    maket_eye = center + np.array([-0.75, 0.62, 0.85]) * D * 0.42
    img = _rasterize(parts, maket_eye, center, W, H, focal_ratio=0.9)
    plt.imsave(os.path.join(PREV_DIR, "city_maket.png"), img)
    print("maket done", flush=True)


def save_glb(parts):
    os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
    scene = trimesh.util.concatenate(parts)
    scene.export(OUT_GLB)
    return scene


if __name__ == "__main__":
    parts = build_city()
    scene = save_glb(parts)
    print("wrote", OUT_GLB, "faces:", len(scene.faces), flush=True)
    render_views(parts)
