"""Procedural city model generator (original layout, no external assets).

Builds a block grid with roads, buildings of varied height, a harbor strip
with water, and street trees. Writes assets/models/city.glb and
previews/city.png.

Usage:  python make_city.py
Requires: tools/requirements.txt (in a venv)
"""
import os
import numpy as np
import trimesh
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from mpl_toolkits.mplot3d.art3d import Poly3DCollection

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT_GLB = os.path.join(ROOT, "assets", "models", "city.glb")
OUT_PNG = os.path.join(ROOT, "previews", "city.png")

RNG = np.random.default_rng(42)
GRID = 4            # blocks each side: -GRID..GRID-1
BLOCK = 46.0        # block size (m)
ROAD = 14.0         # road width (m)
PITCH = BLOCK + ROAD
HARBOR_X = -(GRID + 0.5) * PITCH  # west edge of the city

PALETTE = [
    (0.78, 0.74, 0.68), (0.62, 0.66, 0.72), (0.84, 0.82, 0.76),
    (0.55, 0.58, 0.62), (0.70, 0.62, 0.56), (0.66, 0.74, 0.70),
]
ROAD_C = (0.22, 0.23, 0.25)
GROUND_C = (0.45, 0.55, 0.40)
WATER_C = (0.20, 0.42, 0.55)
GLASS_C = (0.30, 0.40, 0.50)
TREE_C = (0.25, 0.48, 0.25)
TRUNK_C = (0.36, 0.26, 0.18)


def box(x0, x1, y0, y1, z0, z1, color):
    m = trimesh.creation.box(extents=[x1 - x0, y1 - y0, z1 - z0])
    m.apply_translation([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2])
    m.visual.face_colors = np.array([*(np.array(color) * 255).astype(int), 255])
    return m


def tree(x, z, color=TREE_C):
    trunk = trimesh.creation.cylinder(radius=0.25, height=2.6, sections=8)
    trunk.apply_translation([x, 1.3, z])
    trunk.visual.face_colors = np.array([*(np.array(TRUNK_C) * 255).astype(int), 255])
    crown = trimesh.creation.icosphere(subdivisions=1, radius=1.9)
    p = crown.vertices
    crown.vertices = p + RNG.normal(0, 0.12, p.shape)  # slightly irregular
    crown.apply_translation([x, 4.2, z])
    crown.visual.face_colors = np.array([*(np.array(color) * 255).astype(int), 255])
    return [trunk, crown]


def build_city():
    parts = []
    span = GRID * PITCH + BLOCK / 2 + ROAD / 2
    # ground and roads
    parts.append(box(-span - 40, span + 40, -0.2, 0.0, -span - 40, span + 40, GROUND_C))
    parts.append(box(-span, span, 0.0, 0.05, -span, span, ROAD_C))
    # harbor water on the west side
    parts.append(box(-span - 220, HARBOR_X - ROAD / 2, -0.6, -0.1,
                     -span - 40, span + 40, WATER_C))

    for i in range(-GRID, GRID):
        for j in range(-GRID, GRID):
            x0, x1 = i * PITCH, i * PITCH + BLOCK
            z0, z1 = j * PITCH, j * PITCH + BLOCK
            # centre is roughly the middle of the block
            mx, mz = (x0 + x1) / 2, (z0 + z1) / 2
            dist = np.hypot(mx, mz)
            # central blocks are taller (downtown); outer blocks lower
            base_h = max(8.0, 70.0 - dist * 0.9)
            # sidewalk slab
            parts.append(box(x0 - 1.5, x1 + 1.5, 0.0, 0.25, z0 - 1.5, z1 + 1.5, (0.72, 0.72, 0.70)))
            # a central park in some blocks
            if (i + j) % 5 == 0:
                parts.append(box(x0 + 4, x1 - 4, 0.25, 0.45, z0 + 4, z1 - 4, (0.40, 0.62, 0.34)))
                for k in range(4):
                    tx = RNG.uniform(x0 + 8, x1 - 8)
                    tz = RNG.uniform(z0 + 8, z1 - 8)
                    parts.extend(tree(tx, tz))
                continue
            # 2x2 buildings per block, with gaps
            cols, rows = 2, 2
            cw = (BLOCK - 4) / cols
            for a in range(cols):
                for b in range(rows):
                    if RNG.random() < 0.08:
                        continue  # small open lot
                    bx0 = x0 + 2 + a * cw + 1
                    bx1 = bx0 + cw - 2
                    bz0 = z0 + 2 + b * cw + 1
                    bz1 = bz0 + cw - 2
                    h = base_h * RNG.uniform(0.6, 1.25)
                    col = PALETTE[RNG.integers(len(PALETTE))]
                    parts.append(box(bx0, bx1, 0.25, h, bz0, bz1, col))
                    # glass band near the top
                    parts.append(box(bx0 - 0.02, bx1 + 0.02, h - 6, h - 4, bz0 - 0.02, bz1 + 0.02, GLASS_C))
                    # rooftop box
                    if RNG.random() < 0.5:
                        parts.append(box(bx0 + 2, bx0 + 5, h, h + 2.2, bz0 + 2, bz0 + 5, (0.6, 0.6, 0.62)))
            # street trees along the sidewalk edge
            for t in range(3):
                tx = x0 + (t + 0.5) * BLOCK / 3
                parts.extend(tree(tx, z1 + 3.0))
    return parts


def save_glb(parts):
    os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
    scene = trimesh.util.concatenate(parts)
    scene.export(OUT_GLB)
    return scene


def _rasterize(parts, W=1100, H=760):
    """Minimal z-buffer renderer (numpy). Perspective-correct depth, flat shading."""
    tris, cols, nrm = [], [], []
    for part in parts:
        tris.append(part.vertices[part.faces])
        nrm.append(part.face_normals)
        cols.append(part.visual.face_colors[:, :3] / 255.0)
    T = np.concatenate(tris)          # (N,3,3) world coords, Y up
    N = np.concatenate(nrm)
    C = np.concatenate(cols)
    lo, hi = T.reshape(-1, 3).min(0), T.reshape(-1, 3).max(0)
    center = (lo + hi) / 2
    D = np.linalg.norm(hi - lo)
    eye = center + np.array([-0.55, 0.62, 0.75]) * D * 0.75
    fwd = center - eye
    fwd /= np.linalg.norm(fwd)
    right = np.cross(fwd, [0, 1, 0]); right /= np.linalg.norm(right)
    up = np.cross(right, fwd)
    focal = W * 0.9

    rel = T - eye
    xc = rel @ right
    yc = rel @ up
    zc = rel @ fwd
    ok = (zc > 1.0).all(axis=1)
    sx = W / 2 + focal * xc / np.where(zc > 1e-6, zc, 1e-6)
    sy = H / 2 - focal * yc / np.where(zc > 1e-6, zc, 1e-6)

    # sky gradient background
    img = np.zeros((H, W, 3))
    t = np.linspace(0, 1, H)[:, None]
    img[:] = (np.array([0.62, 0.76, 0.92]) * (1 - t) + np.array([0.93, 0.95, 0.98]) * t)[:, None, :].reshape(H, 1, 3)
    depth = np.full((H, W), -np.inf)

    light = np.array([0.45, 0.85, 0.35]); light /= np.linalg.norm(light)
    shade = np.clip(np.abs(N @ light), 0.4, 1.0)
    idx = np.where(ok)[0]
    for k in idx:
        x = sx[k]; y = sy[k]; iz = 1.0 / zc[k]
        x0 = max(int(np.floor(x.min())), 0); x1 = min(int(np.ceil(x.max())), W - 1)
        y0 = max(int(np.floor(y.min())), 0); y1 = min(int(np.ceil(y.max())), H - 1)
        if x0 > x1 or y0 > y1:
            continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        d = (y[1] - y[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (y[0] - y[2])
        if abs(d) < 1e-9:
            continue
        b0 = ((y[1] - y[2]) * (gx - x[2]) + (x[2] - x[1]) * (gy - y[2])) / d
        b1 = ((y[2] - y[0]) * (gx - x[2]) + (x[0] - x[2]) * (gy - y[2])) / d
        b2 = 1 - b0 - b1
        inside = (b0 >= -1e-6) & (b1 >= -1e-6) & (b2 >= -1e-6)
        if not inside.any():
            continue
        # perspective-correct depth: 1/z interpolated linearly in screen space
        dz = b0 * iz[0] + b1 * iz[1] + b2 * iz[2]
        m = inside & (dz > depth[y0:y1 + 1, x0:x1 + 1])
        if not m.any():
            continue
        sub_d = depth[y0:y1 + 1, x0:x1 + 1]
        sub_d[m] = dz[m]
        sub_i = img[y0:y1 + 1, x0:x1 + 1]
        sub_i[m] = C[k] * shade[k]
    # slight gamma for readability
    img = np.clip(img, 0, 1) ** (1 / 1.1)
    return img


def preview(parts):
    os.makedirs(os.path.dirname(OUT_PNG), exist_ok=True)
    img = _rasterize(parts)
    plt.imsave(OUT_PNG, img)


if __name__ == "__main__":
    parts = build_city()
    scene = save_glb(parts)
    preview(parts)
    print("wrote", OUT_GLB, "faces:", len(scene.faces))
