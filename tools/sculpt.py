"""Sculpts the characters of the 3D bout and packs them for the browser.

Shapes are signed distance fields carved on a voxel grid, meshed, thinned and packed into one binary.
Everything in metres; faces look along +x, y is up, z is the side of the weapon hand.

    pip install numpy scipy scikit-image fast-simplification pillow
    python tools/sculpt.py            # writes src/lib/bout/assets/kit.bin and face-*.webp
    python tools/sculpt.py bug shoe   # sculpts only these again
"""
import json, struct, sys
from pathlib import Path
import numpy as np
from scipy.ndimage import map_coordinates, gaussian_filter
from skimage.measure import marching_cubes
import fast_simplification as fs
from PIL import Image

OUT = Path(__file__).resolve().parent.parent / "src/lib/bout/assets"
F = np.float32
rng = np.random.default_rng(7)


# ---------------------------------------------------------------- field tools
class Grid:
    def __init__(self, lo, hi, step):
        self.lo, self.step = np.array(lo, F), step
        n = np.ceil((np.array(hi) - lo) / step).astype(int) + 1
        ax = [np.arange(n[i], dtype=F) * step + lo[i] for i in range(3)]
        self.X, self.Y, self.Z = np.meshgrid(*ax, indexing="ij", sparse=False)
        self.shape = tuple(n)

    def at(self, f, p):
        q = (np.asarray(p) - self.lo) / self.step
        return map_coordinates(f, q.T, order=1, mode="nearest")


def ell(g, c, r, rot=None):
    x, y, z = g.X - c[0], g.Y - c[1], g.Z - c[2]
    if rot is not None:
        R = rot.T
        x, y, z = (R[0, 0] * x + R[0, 1] * y + R[0, 2] * z, R[1, 0] * x + R[1, 1] * y + R[1, 2] * z, R[2, 0] * x + R[2, 1] * y + R[2, 2] * z)
    a = np.sqrt((x / r[0]) ** 2 + (y / r[1]) ** 2 + (z / r[2]) ** 2)
    b = np.sqrt((x / r[0] ** 2) ** 2 + (y / r[1] ** 2) ** 2 + (z / r[2] ** 2) ** 2) + 1e-6
    return (a * (a - 1) / b).astype(F)


def cap(g, a, b, r0, r1=None, flat=None):
    r1 = r0 if r1 is None else r1
    a, b = np.array(a, F), np.array(b, F)
    d = b - a
    px, py, pz = g.X - a[0], g.Y - a[1], g.Z - a[2]
    t = np.clip((px * d[0] + py * d[1] + pz * d[2]) / (d @ d), 0, 1)
    return (np.sqrt((px - t * d[0]) ** 2 + (py - t * d[1]) ** 2 + (pz - t * d[2]) ** 2) - (r0 + (r1 - r0) * t)).astype(F)


def box(g, c, h, r):
    q = [np.abs(g.X - c[0]) - h[0] + r, np.abs(g.Y - c[1]) - h[1] + r, np.abs(g.Z - c[2]) - h[2] + r]
    o = np.sqrt(sum(np.maximum(v, 0) ** 2 for v in q))
    return (o + np.minimum(np.maximum(np.maximum(q[0], q[1]), q[2]), 0) - r).astype(F)


def su(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def ss(a, b, k):  # carve b out of a
    return -su(-a, b, k)


def si(a, b, k):
    return -su(-a, -b, k)


def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def rotz(a):
    c, s = np.cos(a), np.sin(a)
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]], F)


def roty(a):
    c, s = np.cos(a), np.sin(a)
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]], F)


def rotx(a):
    c, s = np.cos(a), np.sin(a)
    return np.array([[1, 0, 0], [0, c, -s], [0, s, c]], F)


def noise(shape, sigma, seed=0):
    n = gaussian_filter(np.random.default_rng(seed).standard_normal(shape).astype(F), sigma, mode="wrap")
    return n / n.std()


# ---------------------------------------------------------------- meshing
def mesh(g, f, tris):
    v, t, _, _ = marching_cubes(f, 0)
    v = v.astype(F) * g.step + g.lo
    t = t[:, ::-1].astype(np.int32) if f[0, 0, 0] > 0 else t.astype(np.int32)
    if len(t) > tris:
        v, t = fs.simplify(v, t, target_reduction=1 - tris / len(t), agg=4)
    e = g.step
    n = np.stack([g.at(f, v + d) - g.at(f, v - d) for d in np.eye(3, dtype=F) * e], 1)
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
    # faces must agree with the field's normals
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    if (fn * n[t[:, 0]]).sum() < 0:
        t = t[:, ::-1]
    return v.astype(F), n.astype(F), t.astype(np.uint32)


def occlusion(g, f, v, n, reach=0.03):
    o = np.zeros(len(v), F)
    for i in range(1, 6):
        d = reach * i / 5
        o += np.maximum(0, d - g.at(f, v + n * d)) / d * (0.6**i)
    return np.clip(1 - o * 1.15, 0.25, 1)


def shade(c, ao, cool=(0.55, 0.42, 0.62)):
    """Paint with creases: shadows go deep and slightly violet, never grey."""
    c = np.asarray(c, F)
    if c.ndim == 1:
        c = np.repeat(c[None], len(ao), 0)
    return c * (np.array(cool, F) + (1 - np.array(cool, F)) * ao[:, None])


def hexc(h):
    return np.array([int(h[i : i + 2], 16) / 255 for i in (1, 3, 5)], F)


PARTS = {}


def put(name, v, n, t, rgb=None, uv=None):
    PARTS[name] = (v, n, t, np.ones_like(v) if rgb is None else np.clip(rgb, 0, 1), np.zeros((len(v), 2), F) if uv is None else uv)
    print(f"{name:12s} {len(v):6d} v {len(t):6d} t")


# ---------------------------------------------------------------- heads
def beard_mask(p, x=None):
    """0 to 1 over the face: full on the chin and moustache, a shadow along the jaw."""
    X, Y, Z = p[..., 0], p[..., 1], np.abs(p[..., 2])
    # upper edge of the beard runs from the sideburn to the corner of the mouth
    edge = -0.082 + 0.085 * smooth(0.03, 0.083, Z) ** 1.6
    jaw = smooth(0.01, -0.014, Y - edge) * smooth(-0.045, -0.01, X) * smooth(-0.172, -0.142, Y + 0.25 * np.maximum(0, 0.05 - X) * 0.6)
    arch = Y + 0.0615 + 0.16 * np.maximum(0, Z - 0.012)
    tache = smooth(0.0058, 0.0028, np.abs(arch)) * smooth(0.043, 0.034, Z) * smooth(0.06, 0.075, X) * (1 - 0.45 * smooth(0.004, 0.0015, Z))
    side = smooth(0.0085, 0.003, np.abs(Z - 0.038)) * smooth(-0.112, -0.098, Y) * smooth(-0.064, -0.07, Y) * smooth(0.05, 0.065, X) * 0.85
    chin = smooth(-0.094, -0.108, Y + 0.05 * np.maximum(0, 0.02 - Z)) * smooth(0.06, 0.03, Z) * smooth(0.02, 0.055, X) * smooth(-0.165, -0.148, Y)
    patch = smooth(0.0125, 0.007, Z) * smooth(-0.086, -0.0885, Y) * smooth(0.06, 0.075, X)
    lips = smooth(0.0115, 0.009, np.abs(Y + 0.0775)) * smooth(0.033, 0.029, Z)
    dense = np.clip(np.maximum(np.maximum.reduce([tache, side, chin]) * (1 - lips * (1 - tache)), patch), 0, 1)
    return np.clip(jaw * 0.6 * (1 - lips), 0, 1), dense


def head(kind):
    me = kind == "panos"
    g = Grid((-0.14, -0.2, -0.118), (0.15, 0.17, 0.118), 0.0015)
    f = ell(g, (-0.014, 0.036, 0), (0.106, 0.104, 0.083))
    f = su(f, ell(g, (0.022, -0.028, 0), (0.079, 0.108, 0.0735)), 0.03)
    jw = 0.05 if me else 0.057
    f = su(f, ell(g, (0.03, -0.094, 0), (0.058, 0.044, jw)), 0.03)
    f = su(f, ell(g, (0.071, -0.122, 0), (0.024, 0.02, 0.027)), 0.022)  # chin
    for s in (-1, 1):
        f = su(f, ell(g, (0.052, -0.028, s * 0.048), (0.032, 0.022, 0.024)), 0.032)  # cheekbone
        f = su(f, cap(g, (-0.015, -0.082, s * 0.055), (0.05, -0.116, s * 0.032), 0.014, 0.014), 0.03)  # jaw line
        f = ss(f, ell(g, (0.078, -0.064, s * 0.081), (0.03, 0.03, 0.014)), 0.034)  # hollow below it
        f = su(f, cap(g, (0.088, 0.0195, s * 0.014), (0.067, 0.021, s * 0.058), 0.0105, 0.0085), 0.014)  # brow
        f = ss(f, ell(g, (0.104, -0.001, s * 0.036), (0.022, 0.0165, 0.024)), 0.012)  # socket
    # nose: bridge, tip, wings
    f = su(f, cap(g, (0.087, 0.014, 0), (0.1125, -0.036, 0), 0.0075, 0.0098), 0.012)
    f = su(f, ell(g, (0.1155, -0.0395, 0), (0.0125, 0.0105, 0.0118)), 0.007)
    for s in (-1, 1):
        f = su(f, ell(g, (0.1, -0.0435, s * 0.0135), (0.0125, 0.0083, 0.0078)), 0.006)
        f = ss(f, ell(g, (0.108, -0.0515, s * 0.0072), (0.007, 0.0045, 0.0036)), 0.003)
    # mouth
    f = su(f, ell(g, (0.086, -0.076, 0), (0.0185, 0.021, 0.034)), 0.014)
    f = su(f, ell(g, (0.0955, -0.0722, 0), (0.0092, 0.0042, 0.0225)), 0.005)
    f = su(f, ell(g, (0.0945, -0.0835, 0), (0.0098, 0.0054, 0.0195)), 0.005)
    smile = 0.0035 if me else 0.0
    f = ss(f, si(np.abs(g.Y + 0.0775 - smile * (g.Z / 0.03) ** 2) - 0.0008, ell(g, (0.105, -0.0775, 0), (0.018, 0.012, 0.0285)), 0.002), 0.0032)
    # lids around the eyeballs
    eye = (0.0765, 0.0, 0.036)
    for s in (-1, 1):
        lid = ell(g, (eye[0], eye[1], s * eye[2]), (0.0212, 0.0205, 0.0225))
        tilt = 0.07 * s * (g.Z - s * eye[2])
        opening = np.maximum(((g.Y - 0.0004 - tilt - 0.0056 * (1 - ((g.Z - s * eye[2]) / 0.0185) ** 2))), (-(g.Y + 0.0002 - tilt) - 0.0054 * (1 - ((g.Z - s * eye[2]) / 0.0185) ** 2)))
        lid = ss(lid, np.maximum(opening, 0.08 - g.X).astype(F), 0.0018)
        f = su(f, lid, 0.0045)
        f = ss(f, ell(g, (eye[0], eye[1], s * eye[2]), (0.0186, 0.0186, 0.0186)), 0.0008) if False else f
    # ears
    for s in (-1, 1):
        R = roty(-s * 0.42) @ rotz(0.16)
        c = (-0.012, -0.012, s * 0.09)
        e = ell(g, c, (0.021, 0.0335, 0.0085), R)
        e = ss(e, ell(g, (c[0] + 0.0025, c[1] + 0.005, c[2] + s * 0.0075), (0.0135, 0.0225, 0.0068), R), 0.004)
        e = su(e, ell(g, (0.003, -0.012, s * 0.0845), (0.006, 0.0085, 0.006)), 0.005)
        f = su(f, e, 0.007)
    f = su(f, cap(g, (-0.03, -0.075, 0), (-0.042, -0.2, 0), 0.05, 0.053), 0.03)
    P = np.stack([g.X, g.Y, g.Z], -1)
    if me:
        soft, dense = beard_mask(P)
        f = f - (0.0032 * dense + 0.0008 * soft) * (0.75 + 0.25 * np.clip(noise(g.shape, (1.2, 3, 1.2), 3), -1, 1))
        # brows stand proud of the skin
    browY = 0.0215 + 0.0035 * np.sin((np.abs(g.Z) - 0.012) / 0.05 * np.pi) - 0.004 * smooth(0.04, 0.062, np.abs(g.Z))
    brow = smooth(0.0068, 0.004, np.abs(g.Y - browY) + 0.0035 * smooth(0.035, 0.062, np.abs(g.Z))) * smooth(0.0105, 0.0145, np.abs(g.Z)) * smooth(0.063, 0.058, np.abs(g.Z)) * (g.X > 0.04)
    f = f - 0.0024 * brow.astype(F)
    f = f.astype(F)

    v, n, t = mesh(g, f, 15000)
    ao = occlusion(g, f, v, n)
    uv = np.stack([0.5 + np.arctan2(v[:, 2], v[:, 0] + 0.02) / (2 * np.pi), (v[:, 1] + 0.2) / 0.37], 1)
    # cut the seam at the back of the head: drop wrapping triangles behind the hair
    span = uv[t, 0].max(1) - uv[t, 0].min(1)
    t = t[span < 0.5]
    put(f"{kind}-head", v, n, t, np.repeat(ao[:, None], 3, 1), uv)

    # paint: walk outwards from the axis for every texel
    W, H = 1024, 768
    th = (np.arange(W) + 0.5) / W * 2 * np.pi - np.pi
    yy = (1 - (np.arange(H) + 0.5) / H) * 0.37 - 0.2
    TH, YY = np.meshgrid(th, yy)
    r = np.full(TH.shape, 0.0, F)
    for q in np.arange(0.02, 0.17, 0.0012):
        p = np.stack([np.cos(TH) * q - 0.02, YY, np.sin(TH) * q], -1).reshape(-1, 3)
        r = np.where(g.at(f, p).reshape(TH.shape) < 0, q, r)
    p = np.stack([np.cos(TH) * r - 0.02, YY, np.sin(TH) * r], -1).astype(F)
    X, Y, Z = p[..., 0], p[..., 1], p[..., 2]
    A = np.abs(Z)
    skin = hexc("#e0a883" if me else "#cf9670")
    c = np.ones(p.shape, F) * skin
    mix = lambda c, h, m: c + (hexc(h) - c) * np.clip(m, 0, 1)[..., None]
    c = mix(c, "#f0c19c", smooth(0.03, 0.07, Y) * smooth(0.02, 0.08, X) * 0.65)  # forehead catches light
    c = mix(c, "#d97f62", np.exp(-(((A - 0.05) / 0.02) ** 2 + ((Y + 0.03) / 0.016) ** 2)) * smooth(0, 0.04, X) * 0.5)
    c = mix(c, "#d97a5c", np.exp(-((Z / 0.013) ** 2 + ((Y + 0.041) / 0.013) ** 2)) * (X > 0.08) * 0.5)
    c = mix(c, "#cf6f55", smooth(0.078, 0.088, A) * 0.5)  # ears
    c = mix(c, "#a5694f", np.exp(-(((A - 0.036) / 0.024) ** 2 + ((Y - 0.0) / 0.013) ** 2)) * (X > 0.05) * 0.55)  # sockets
    c = mix(c, "#f3c7a4", np.exp(-((Z / 0.0045) ** 2)) * smooth(-0.036, -0.02, Y) * smooth(0.02, 0.008, Y) * (X > 0.08) * 0.6)
    # lips
    lip = smooth(1.0, 0.86, np.sqrt((Z / 0.026) ** 2 + ((Y + 0.0775) / 0.0098) ** 2)) * (X > 0.06)
    c = mix(c, "#c4715f" if me else "#b06a55", lip * 0.9)
    c = mix(c, "#6b2a28", lip * smooth(0.0016, 0.0006, np.abs(Y + 0.0775 - smile * (Z / 0.03) ** 2)))
    grain = noise((H, W), 0.9, 5) * 0.6 + noise((H, W), (1.8, 0.9), 6) * 0.4
    hair = "#191318" if me else "#8d8894"
    if me:
        soft, dense = beard_mask(p)
        c = mix(c, "#4a3432", soft * (0.66 + 0.16 * grain))
        c = mix(c, "#1c1418", dense * (0.95 + 0.1 * grain))
    else:
        soft, _ = beard_mask(p)
        c = mix(c, "#a08078", soft * 0.35)
    # brows, in strokes
    bY = 0.0215 + 0.0035 * np.sin((A - 0.012) / 0.05 * np.pi) - 0.004 * smooth(0.04, 0.062, A)
    b = smooth(0.0066, 0.0042, np.abs(Y - bY) + 0.0036 * smooth(0.03, 0.062, A)) * smooth(0.0095, 0.0145, A) * smooth(0.0645, 0.058, A) * (X > 0.04)
    c = mix(c, hair, b * (0.95 + 0.1 * grain))
    # lash line
    for s in (-1, 1):
        dz = Z - s * 0.036
        up = 0.0004 + 0.07 * s * dz + 0.0056 * (1 - (dz / 0.0185) ** 2)
        c = mix(c, "#22120f", smooth(0.0026, 0.0012, np.abs(Y - up - 0.0006)) * smooth(0.02, 0.0175, np.abs(dz)) * (X > 0.06))
    # sides of the hair: a fade that thins towards the ear and the sideburn
    front = 0.052 + 0.03 * smooth(0.02, 0.09, Y)  # where the temple line runs
    fade = smooth(0.012, -0.012, X - front + 0.02) * smooth(-0.03, 0.055, Y + 0.02 * smooth(-0.02, -0.08, X))
    burn = smooth(0.011, 0.005, np.abs(X - 0.018)) * smooth(-0.05, -0.02, Y) * (A > 0.05)
    back = smooth(-0.02, -0.05, X) * smooth(-0.09, -0.03, Y)
    m = np.clip(np.maximum.reduce([fade, burn * 0.85, back]), 0, 1) * (A < 0.0875)
    c = mix(c, hair, smooth(0.12, 0.85, m + 0.14 * grain * (m > 0.02)) * 0.97)
    c = mix(c, hair, smooth(0.092, 0.1, Y))
    Image.fromarray((np.clip(c, 0, 1) * 255).astype(np.uint8)).save(OUT / f"face-{kind}.webp", quality=90, method=6)

    # hair on top
    h = ell(g, (-0.014, 0.036, 0), (0.113, 0.1115, 0.089))
    if me:
        h = su(h, ell(g, (0.02, 0.106, 0.004), (0.08, 0.034, 0.068)), 0.03)
        h = su(h, ell(g, (0.062, 0.1, -0.006), (0.034, 0.025, 0.05)), 0.02)
        # locks: noise stretched along the way it is combed, up and back
        q = (g.X * 0.9 + g.Y * 0.35) / 0.03
        lock = np.sin(g.Z / 0.0088 + 1.6 * np.sin(q * 1.3) + 2.2 * noise(g.shape, (14, 8, 8), 11)) * 0.5 + 0.5
        top = smooth(0.05, 0.1, g.Y)
        h = h - (0.0078 * lock**0.7 - 0.0015) * top - 0.0013 * noise(g.shape, (5, 5, 2.2), 12) * smooth(0.02, 0.07, g.Y)
    else:
        h = h - 0.0014 * noise(g.shape, (3, 3, 3), 13)
    line = 0.082 if me else 0.09
    # hairline: across the forehead, down at the temples, short at the sides
    A3 = np.abs(g.Z)
    low = np.where(g.X > 0, line - 0.03 * smooth(0.045, 0.082, A3) - 0.055 * smooth(0.07, 0.01, g.X), 0.027 - 0.075 * smooth(0.0, -0.06, g.X))
    h = si(h, (low - g.Y).astype(F), 0.008)
    h = si(h, -(f + 0.004), 0.002) if False else h
    h = h.astype(F)
    hv, hn, ht = mesh(g, h, 9000 if me else 3500)
    hao = occlusion(g, h, hv, hn, 0.02)
    base = hexc("#17111a" if me else "#9a95a6")
    tip = hexc("#3a2c3a" if me else "#c4c0cf")
    k = (smooth(0.06, 0.15, hv[:, 1]) * hao)[:, None]
    put(f"{kind}-hair", hv, hn, ht, (base + (tip - base) * k * 0.6) * (0.35 + 0.65 * hao[:, None]))


# ---------------------------------------------------------------- hands
def finger(g, pts, r0, r1):
    f = None
    n = len(pts) - 1
    for i in range(n):
        c = cap(g, pts[i], pts[i + 1], r0 + (r1 - r0) * i / n, r0 + (r1 - r0) * (i + 1) / n)
        f = c if f is None else su(f, c, 0.004)
    return f


def fist(name, k, col, trim, fat=1.0):
    """Closed round a grip that runs along y; the wrist leaves towards -x."""
    g = Grid((-0.125, -0.1, -0.075), (0.065, 0.075, 0.075), 0.0013)
    f = ell(g, (-0.036, -0.026, 0.002), (0.034, 0.049, 0.039))
    f = su(f, cap(g, (-0.05, -0.03, 0), (-0.12, -0.034, 0), 0.034, 0.031), 0.02)
    count = 4 if fat == 1.0 else 3
    for i in range(count):
        y = 0.012 - i * 0.0235 * (4 / count)
        R = 0.031 - 0.001 * i
        ring = [(np.cos(a) * R * 1.05 - 0.004, y + 0.004 * np.sin(a * 2), -np.sin(a) * R * 1.05) for a in np.linspace(2.35, -1.75, 9)]
        fi = finger(g, ring, 0.0142 * fat, 0.0112 * fat)
        f = su(f, fi, 0.0045)
        f = su(f, ell(g, (-0.03, y, -0.03), (0.0135, 0.0115 * fat, 0.0125)), 0.006)  # knuckle
    f = su(f, finger(g, [(-0.05, -0.004, 0.03), (-0.026, 0.017, 0.039), (0.002, 0.027, 0.033), (0.02, 0.032, 0.018)], 0.0158 * fat, 0.0122 * fat), 0.006)
    # cloth pulled over the back of the hand
    f = f + 0.0011 * np.sin((g.X * 0.8 + g.Y * 0.6) / 0.0042) * smooth(-0.045, -0.075, g.X)
    v, n, t = mesh(g, f.astype(F), 4200)
    ao = occlusion(g, f.astype(F), v, n, 0.016)
    c = np.repeat(hexc(col)[None], len(v), 0)
    pad = smooth(0.4, 0.6, -n[:, 2]) * smooth(-0.075, -0.06, v[:, 0]) * smooth(0.0, -0.016, v[:, 0])
    c = c + (hexc(trim) - c) * (pad * (0.9 if trim != col else 0))[:, None]
    put(name, v * k, n, t, shade(c, ao))


def open_hand(name, k, col, fat=1.0):
    """Relaxed, hanging along +y with the palm towards +x and the thumb at +z."""
    g = Grid((-0.05, -0.05, -0.07), (0.1, 0.19, 0.085), 0.0013)
    f = ell(g, (0, 0.034, 0), (0.0195, 0.05, 0.041))
    f = su(f, cap(g, (0, -0.05, 0), (0, 0.01, 0), 0.026, 0.026), 0.02)
    n0 = 4 if fat == 1.0 else 3
    for i in range(n0):
        z = (-0.03 + i * 0.0205) if n0 == 4 else (-0.027 + i * 0.027)
        L = [0.066, 0.079, 0.075, 0.058][i] if n0 == 4 else [0.062, 0.07, 0.062][i]
        b = 0.3 + 0.1 * abs(i - 1.5)
        p = [np.array([0.0, 0.072, z])]
        a = b * 0.6
        for s in (0.45, 0.32, 0.23):
            p.append(p[-1] + L * s * np.array([np.sin(a), np.cos(a), 0.04 * (i - 1.5)]))
            a += b
        f = su(f, finger(g, p, 0.0118 * fat, 0.0088 * fat), 0.0055)
    f = su(f, finger(g, [(0.004, 0.012, 0.028), (0.014, 0.042, 0.05), (0.024, 0.07, 0.056), (0.034, 0.09, 0.052)], 0.0145 * fat, 0.0098 * fat), 0.007)
    v, n, t = mesh(g, f.astype(F), 3800)
    ao = occlusion(g, f.astype(F), v, n, 0.016)
    c = np.repeat(hexc(col)[None], len(v), 0)
    if fat == 1.0:
        c = c + (hexc("#d97a5c") - c) * (0.35 * smooth(0.1, 0.15, v[:, 1]))[:, None]
    put(name, v * k, n, t, shade(c, ao))


# ---------------------------------------------------------------- shoes
def shoe(name, upper, sole, stripe, k=(1, 1, 1), chunky=False):
    """Toe at +x, ankle over the origin."""
    g = Grid((-0.13, -0.004, -0.075), (0.225, 0.14, 0.075), 0.0016)
    w = 1 + 0.1 * smooth(0.03, 0.14, g.X)
    f = ell(g, (0.128, 0.026, 0.004), (0.074, 0.034, 0.045))
    f = su(f, ell(g, (0.055, 0.038, 0), (0.09, 0.046, 0.038)), 0.03)
    f = su(f, ell(g, (-0.045, 0.045, 0), (0.05, 0.052, 0.037)), 0.03)
    f = su(f, cap(g, (-0.022, 0.06, 0), (-0.03, 0.12, 0), 0.04, 0.041), 0.025)
    f = si(f, g.Y - 0.108 - 0.1 * np.maximum(0, -g.X - 0.02), 0.006)
    f = ss(f, cap(g, (-0.026, 0.1, 0), (-0.032, 0.17, 0), 0.034, 0.037), 0.003)
    f = f / w
    # tongue and laces
    ramp = 0.112 - 0.53 * np.maximum(0, g.X - 0.004)
    f = su(f, box(g, (0.04, 0.076, 0), (0.04, 0.03, 0.017), 0.008) + np.abs(g.Y - ramp) * 0.55, 0.008)
    for i in range(5):
        x = 0.016 + i * 0.017
        y = 0.105 - 0.5 * (x - 0.004)
        f = su(f, cap(g, (x, y, -0.02), (x + 0.006, y - 0.001, 0.02), 0.0033), 0.0022)
    f = si(f, 0.012 - g.Y, 0.004)
    # the sole is a slab that follows the outline
    out = np.sqrt(((g.X - 0.128) / 0.081) ** 2 + ((g.Z - 0.004) / 0.052) ** 2) - 1
    heel = np.sqrt(((g.X + 0.045) / 0.06) ** 2 + (g.Z / 0.043) ** 2) - 1
    mid = np.maximum(np.abs(g.X - 0.045) / 0.1 - 1, np.abs(g.Z) / 0.036 - 1)
    pl = su(su(out, heel, 0.3), mid, 0.3) * 0.045
    H = 0.024 + 0.008 * smooth(0.02, -0.08, g.X)
    s = si(si(pl, g.Y - H, 0.005), -g.Y, 0.004)
    s = s + 0.0012 * (np.abs(((g.Y / 0.008) % 1) - 0.5) < 0.12)
    full = np.minimum(f, s).astype(F)
    v, n, t = mesh(g, full, 9000 if stripe else 5000)
    ao = occlusion(g, full, v, n, 0.018)
    isSole = (g.at(s.astype(F), v) < g.at(f.astype(F), v))[:, None]
    c = np.where(isSole, hexc(sole), hexc(upper))
    if stripe:
        X, Y, Z = v.T
        toe = smooth(0.142, 0.15, X + 0.5 * (Y - 0.03))
        tab = smooth(-0.058, -0.064, X) * smooth(0.05, 0.056, Y)
        flank = smooth(0.011, 0.007, np.abs(X + Y * 0.9 - 0.082)) * smooth(0.075, 0.068, Y)
        k3 = np.clip(np.maximum.reduce([toe, tab, flank]), 0, 1)[:, None]
        c = np.where(isSole, c, c + (hexc(stripe) - c) * k3)
    inside = (g.at(cap(g, (-0.026, 0.1, 0), (-0.032, 0.17, 0), 0.036, 0.039), v) < 0)[:, None]
    c = np.where(inside, c * 0.35, c)
    put(name, v * np.array(k, F), n, t, shade(c, ao))


# ---------------------------------------------------------------- the Bug
def bug():
    """One piece of jelly from seat to crown. y is measured from the hips."""
    g = Grid((-0.4, -0.27, -0.4), (0.4, 0.93, 0.4), 0.0062)
    f = ell(g, (0.012, 0.05, 0), (0.33, 0.295, 0.33))
    f = su(f, ell(g, (0.008, 0.26, 0), (0.225, 0.2, 0.215)), 0.11)
    f = su(f, ell(g, (-0.012, 0.65, 0), (0.285, 0.262, 0.318)), 0.045)
    for s in (-1, 1):
        f = su(f, ell(g, (0.15, 0.565, s * 0.135), (0.085, 0.068, 0.085)), 0.05)  # cheeks
        f = su(f, ell(g, (0.045, -0.13, s * 0.15), (0.135, 0.14, 0.13)), 0.07)  # hips
        f = ss(f, ell(g, (0.285, 0.655, s * 0.1), (0.07, 0.095, 0.082)), 0.03)  # a dimple for each eye
    f = f.astype(F)
    v, n, t = mesh(g, f, 11000)
    ao = occlusion(g, f, v, n, 0.09)
    uv = np.stack([(np.arctan2(v[:, 0], v[:, 2]) / (2 * np.pi)) % 1, (v[:, 1] + 0.25) / 1.13], 1)
    # duplicate vertices along the seam so the texture does not run backwards there
    v, n, uv, ao, t = split_seam(v, n, uv, ao, t)
    put("bug-body", v, n, t, np.repeat(ao[:, None], 3, 1), uv)


def split_seam(v, n, uv, ao, t):
    v, n, uv, ao = [list(a) for a in (v, n, uv, ao)]
    t = t.copy()
    made = {}
    for k in np.where(np.ptp(np.array(uv)[t, 0], axis=1) > 0.5)[0]:
        for j in range(3):
            i = int(t[k, j])
            if uv[i][0] < 0.5:
                if i not in made:
                    made[i] = len(v)
                    v.append(v[i]); n.append(n[i]); ao.append(ao[i])
                    uv.append(np.array([uv[i][0] + 1, uv[i][1]]))
                t[k, j] = made[i]
    return np.array(v, F), np.array(n, F), np.array(uv, F), np.array(ao, F), t


# ---------------------------------------------------------------- packing
def pack():
    head_, blob = [], bytearray()
    for name, (v, n, t, c, uv) in PARTS.items():
        lo, hi = v.min(0), v.max(0)
        q = np.round((v - lo) / (hi - lo) * 65535).astype("<u2")
        nn = np.round(np.asarray(n) * 127).astype(np.int8)
        cc = np.round(np.asarray(c) * 255).astype(np.uint8)
        uvq = np.round(np.clip(uv, 0, 2) / 2 * 65535).astype("<u2")
        ix = t.reshape(-1).astype("<u2")
        assert len(v) < 65536
        entry = {"name": name, "v": len(v), "i": len(ix), "lo": [round(float(x), 6) for x in lo], "hi": [round(float(x), 6) for x in hi], "at": len(blob)}
        for a in (q, uvq, ix, nn, cc):  # two-byte arrays first, so they stay aligned
            blob += a.tobytes()
        while len(blob) % 4:
            blob += b"\0"
        head_.append(entry)
    h = json.dumps(head_, separators=(",", ":")).encode()
    h += b" " * (-len(h) % 4)
    (OUT / "kit.bin").write_bytes(struct.pack("<I", len(h)) + h + blob)
    print("kit.bin", (4 + len(h) + len(blob)) // 1024, "KB")


def unpack():
    """Reads the parts of the last run back, so one of them can be sculpted again on its own."""
    raw = (OUT / "kit.bin").read_bytes()
    n = struct.unpack_from("<I", raw)[0]
    for e in json.loads(raw[4 : 4 + n]):
        at, V = 4 + n + e["at"], e["v"]
        q = np.frombuffer(raw, "<u2", V * 3, at).reshape(V, 3); at += V * 6
        uv = np.frombuffer(raw, "<u2", V * 2, at).reshape(V, 2); at += V * 4
        t = np.frombuffer(raw, "<u2", e["i"], at).reshape(-1, 3).astype(np.int64); at += e["i"] * 2
        nn = np.frombuffer(raw, "i1", V * 3, at).reshape(V, 3); at += V * 3
        c = np.frombuffer(raw, "u1", V * 3, at).reshape(V, 3)
        lo, hi = np.array(e["lo"]), np.array(e["hi"])
        PARTS[e["name"]] = (lo + q / 65535 * (hi - lo), nn / 127, t, c / 255, uv / 65535 * 2)


SCULPT = {
    "panos": lambda: head("panos"),
    "referee": lambda: head("referee"),
    "glove": lambda: fist("glove", 1.06, "#ffffff", "#dfe4f4"),
    "bug-fist": lambda: fist("bug-fist", 1.5, "#fff6ea", "#fff6ea", 1.32),
    "hand": lambda: open_hand("hand", 1.08, "#e0a883"),
    "ref-hand": lambda: open_hand("ref-hand", 1.05, "#cf9670"),
    "bug-hand": lambda: open_hand("bug-hand", 1.45, "#fff6ea", 1.36),
    "shoe": lambda: shoe("shoe", "#f7f5fc", "#2f62e8", "#2f62e8"),
    "ref-shoe": lambda: shoe("ref-shoe", "#1d1a34", "#0b0a17", None),
    "bug-shoe": lambda: shoe("bug-shoe", "#ffc94a", "#fff6ea", "#ff9a2e", (1.1, 1.3, 1.35)),
    "bug": bug,
}

if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    only = sys.argv[1:]
    if only:
        unpack()
    for name in only or SCULPT:
        SCULPT[name]()
    pack()
