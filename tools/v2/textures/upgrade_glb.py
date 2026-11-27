#!/usr/bin/env python3
# Full-resolution textures for a shipped GLB (Nov 25): every texture a converter shrank is traced back to the
# user's original file (tools/v2/textures/src_index.py thumbnails), rebuilt from it at up to --max px, and written
# as GPU-compressed KTX2 (KHR_texture_basisu) with mipmaps. Geometry, materials and every other byte of the GLB stay
# as they were: only the image buffers and the texture records change.
#
#   python3 tools/v2/textures/upgrade_glb.py --index <srcindex.npz> [--max 2048] [--color uastc|etc1s]
#       [--dry] [--report out.json] [--list glbs.txt] [<in.glb> ...]
#
# How a texture is traced back:
#   1. its 64 px thumbnail is compared with every indexed source of the same aspect ratio (as is, and flipped);
#   2. if no source matches as a whole, each channel is matched on its own against every source channel (packed
#      metal / roughness / occlusion maps, alpha from a separate file), with a fitted gain and offset (tinted copies);
#   3. the best match is checked again at the shipped resolution before it is used.
# Textures with no match (hand-painted, baked, recolored) keep their pixels and are only compressed.
# Encoding (codec_for): normal maps UASTC, roughness / metal / occlusion ETC1S, color --color (UASTC + light RDO).
# Mips are generated.
import argparse
import json
import os
import re
import struct
import subprocess
import sys
import tempfile

import cv2
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from src_index import read_any  # noqa: E402

KTX = os.path.expanduser('~/.local/ktx/bin/ktx')
THUMB = 64
WHOLE_RMSE = 0.06  # thumbnail match as a whole (0..1 units)
CHANNEL_CORR = 0.985  # per-channel match (Pearson correlation of the thumbnails)
VERIFY_RMSE = 0.05  # check at the shipped resolution
COLOR_SLOTS = ('baseColorTexture', 'emissiveTexture', 'specularColorTexture', 'sheenColorTexture',
               'diffuseTexture', 'specularGlossinessTexture')


# ---------------------------------------------------------------------------------------------- GLB read / write
def read_glb(path):
    with open(path, 'rb') as f:
        data = f.read()
    if data[:4] != b'glTF':
        raise ValueError('not a GLB: ' + path)
    off = 12
    js = None
    binc = b''
    while off < len(data):
        ln, typ = struct.unpack_from('<II', data, off)
        chunk = data[off + 8: off + 8 + ln]
        if typ == 0x4E4F534A:
            js = json.loads(chunk)
        elif typ == 0x004E4942:
            binc = chunk
        off += 8 + ln
    return js, binc


def view_bytes(js, binc, vi):
    bv = js['bufferViews'][vi]
    o = bv.get('byteOffset', 0)
    return binc[o: o + bv['byteLength']]


def write_glb(path, js, binc, replaced):
    """rebuild the BIN chunk: every buffer view is copied (4-byte aligned), image views get their new bytes"""
    views = js['bufferViews']
    out = bytearray()
    for vi, bv in enumerate(views):
        b = replaced.get(vi)
        if b is None:
            b = view_bytes(js, binc, vi)
        while len(out) % 4:
            out.append(0)
        bv['byteOffset'] = len(out)
        bv['byteLength'] = len(b)
        out += b
    while len(out) % 4:
        out.append(0)
    js['buffers'][0]['byteLength'] = len(out)
    jb = json.dumps(js, separators=(',', ':')).encode()
    while len(jb) % 4:
        jb += b' '
    total = 12 + 8 + len(jb) + 8 + len(out)
    tmp = path + '.tmp'
    with open(tmp, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total))
        f.write(struct.pack('<II', len(jb), 0x4E4F534A))
        f.write(jb)
        f.write(struct.pack('<II', len(out), 0x004E4942))
        f.write(out)
    os.replace(tmp, path)


def texture_source(tex):
    """the image a texture samples (webp / basisu extension first, then the core source)"""
    ext = tex.get('extensions', {})
    for k in ('KHR_texture_basisu', 'EXT_texture_webp', 'EXT_texture_avif'):
        if k in ext:
            return ext[k]['source']
    return tex.get('source')


def image_roles(js):
    """image index -> set of roles ('color', 'normal', 'data') from the material slots that use it"""
    tex_role = {}

    def walk(node, color):
        if isinstance(node, dict):
            for k, v in node.items():
                if isinstance(v, dict) and 'index' in v and k.endswith('Texture'):
                    role = 'normal' if k in ('normalTexture', 'clearcoatNormalTexture') else (
                        'color' if k in COLOR_SLOTS else 'data')
                    tex_role.setdefault(v['index'], set()).add(role)
                walk(v, color)
        elif isinstance(node, list):
            for v in node:
                walk(v, color)

    for m in js.get('materials', []):
        walk(m, False)
    roles = {}
    for ti, rs in tex_role.items():
        src = texture_source(js['textures'][ti])
        if src is not None:
            roles.setdefault(src, set()).update(rs)
    return roles


# ---------------------------------------------------------------------------------------------- matching
class Index:
    def __init__(self, path):
        z = np.load(path, allow_pickle=True)
        self.paths = [str(k).split('|')[0] for k in z['keys']]
        self.pos = {p: i for i, p in enumerate(self.paths)}
        self.folders = np.array([model_folder(p) for p in self.paths])
        self.w = z['w']
        self.h = z['h']
        t = z['thumbs'].astype(np.float32) / 255.0
        self.rgb = t[..., :3]
        # channel planes: R, G, B, A and luminance of every source, normalized for correlation
        lum = t[..., :3] @ np.array([0.299, 0.587, 0.114], np.float32)
        planes = np.concatenate([t, lum[..., None]], axis=-1)  # N, 64, 64, 5
        planes = planes.transpose(0, 3, 1, 2).reshape(len(t), 5, -1)
        self.plane_std = planes.std(axis=-1)
        self.planes_n = normalize(planes)

    def size_of(self, path):
        i = self.pos[path]
        return int(self.w[i]), int(self.h[i])

    def candidates(self, w, h):
        """sources of the same aspect ratio that are bigger than the shipped image"""
        ar = w / h
        sar = self.w / self.h
        ok = (np.abs(sar - ar) < 0.02 * max(ar, 1)) & (np.maximum(self.w, self.h) > max(w, h))
        return np.nonzero(ok)[0]


def normalize(x):
    m = x.mean(axis=-1, keepdims=True)
    d = x - m
    n = np.sqrt((d * d).sum(axis=-1, keepdims=True)) + 1e-6
    return d / n


def thumb(im):
    return cv2.resize(im, (THUMB, THUMB), interpolation=cv2.INTER_AREA).astype(np.float32) / 255.0


def match_whole(idx, cand, t, limit=WHOLE_RMSE):
    """-> (source index, flipped, rmse) of the best whole-image RGB match, or None"""
    if len(cand) == 0:
        return None
    best = None
    for flip in (False, True):
        q = t[::-1] if flip else t
        d = idx.rgb[cand] - q[None, ..., :3]
        rmse = np.sqrt((d * d).mean(axis=(1, 2, 3)))
        i = int(np.argmin(rmse))
        if best is None or rmse[i] < best[2]:
            best = (int(cand[i]), flip, float(rmse[i]))
    return best if best[2] < limit else None


def match_channel(idx, cand, plane, limit=CHANNEL_CORR):
    """-> (source index, source plane 0..4, flipped, corr) for one shipped channel, or None"""
    if len(cand) == 0:
        return None
    best = None
    for flip in (False, True):
        q = plane[::-1] if flip else plane
        qn = normalize(q.reshape(1, 1, -1))
        corr = (idx.planes_n[cand] * qn).sum(axis=-1)  # n, 5
        flat = int(np.argmax(corr))
        i, p = divmod(flat, 5)
        c = float(corr[i, p])
        if best is None or c > best[3]:
            best = (int(cand[i]), p, flip, c)
    return best if best[3] > limit else None


def fit_affine(src, dst):
    """gain / offset that maps src values onto dst (least squares, clamped to a sane range)"""
    a = src.reshape(-1)
    b = dst.reshape(-1)
    va = a.var()
    if va < 1e-6:
        return 1.0, float(b.mean() - a.mean())
    g = float(((a - a.mean()) * (b - b.mean())).mean() / va)
    g = min(max(g, 0.25), 4.0)
    return g, float(b.mean() - g * a.mean())


def plane_of(im, p):
    """float plane 0..1 of an RGBA uint8 image: 0..3 channels, 4 luminance"""
    f = im.astype(np.float32) / 255.0
    if p < 4:
        return f[..., p]
    return f[..., :3] @ np.array([0.299, 0.587, 0.114], np.float32)


_src_cache = {}


def load_source(path):
    if path not in _src_cache:
        if len(_src_cache) > 6:
            _src_cache.clear()
        _src_cache[path] = read_any(path)
    return _src_cache[path]


def rebuild(idx, shipped, max_px, cand, loose=False):
    """-> (hi-res RGBA uint8 image, description) built from the matched sources, or (None, reason).
    loose: candidates are already limited to this model's own source folders, so weaker matches are trusted"""
    sh, sw = shipped.shape[:2]
    t = thumb(shipped)
    if len(cand) == 0:
        return None, 'no bigger source of this shape'
    whole_limit = 0.12 if loose else WHOLE_RMSE
    corr_limit = 0.95 if loose else CHANNEL_CORR
    has_alpha = shipped[..., 3].min() < 250
    whole = match_whole(idx, cand, t, whole_limit)
    plan = []  # per output channel: ('src', path, plane, flip, gain, off) or ('const', value) or ('up', ch)
    if whole:
        si, flip, _ = whole
        for c in range(3):
            plan.append(('src', idx.paths[si], c, flip, 1.0, 0.0))
    else:
        for c in range(3):
            pl = t[..., c]
            if pl.std() < 0.004:
                plan.append(('const', float(pl.mean())))
                continue
            m = match_channel(idx, cand, pl, corr_limit)
            if not m:
                return None, 'no source for channel %d' % c
            si, p, flip, _ = m
            plan.append(('src', idx.paths[si], p, flip, None, None))
    if has_alpha:
        pl = t[..., 3]
        src_alpha = whole and idx.plane_std[whole[0], 3] > 0.004
        if src_alpha:
            plan.append(('src', idx.paths[whole[0]], 3, whole[1], 1.0, 0.0))
        else:
            m = match_channel(idx, cand, pl, corr_limit)
            plan.append(('src', idx.paths[m[0]], m[1], m[2], None, None) if m else ('up', 3))
    else:
        plan.append(('const', 1.0))
    # the target follows the matched sources: up to their size, never past max_px
    used = [step[1] for step in plan if step[0] == 'src']
    if not used:
        return None, 'flat map (no source needed)'
    src_long = max(max(idx.size_of(u)) for u in used)
    long_side = min(max_px, src_long)
    if long_side <= max(sw, sh):
        return None, 'source not bigger than the shipped map'
    k = long_side / max(sw, sh)
    tgt_w = round4(sw * k)
    tgt_h = round4(sh * k)
    # build at the shipped size first (verify), then at the target size
    out_small = np.zeros((sh, sw, 4), np.float32)
    out_big = np.zeros((tgt_h, tgt_w, 4), np.float32)
    ref = shipped.astype(np.float32) / 255.0
    names = set()
    for c, step in enumerate(plan):
        if step[0] == 'const':
            out_small[..., c] = step[1]
            out_big[..., c] = step[1]
            continue
        if step[0] == 'up':
            out_small[..., c] = ref[..., c]
            out_big[..., c] = cv2.resize(ref[..., c], (tgt_w, tgt_h), interpolation=cv2.INTER_CUBIC)
            continue
        _, path, p, flip, gain, off = step
        src = load_source(path)
        if src is None:
            return None, 'unreadable source ' + path
        names.add(os.path.relpath(path, os.getcwd()) if path.startswith(os.getcwd()) else path)
        pl = plane_of(src, p)
        if flip:
            pl = pl[::-1]
        small = cv2.resize(pl, (sw, sh), interpolation=cv2.INTER_AREA)
        if gain is None:
            gain, off = fit_affine(small, ref[..., c])
        out_small[..., c] = small * gain + off
        big = cv2.resize(pl, (tgt_w, tgt_h), interpolation=cv2.INTER_AREA)
        out_big[..., c] = big * gain + off
    nch = 4 if has_alpha else 3
    err = float(np.sqrt(((np.clip(out_small, 0, 1) - ref) ** 2)[..., :nch].mean()))
    # the error must also be small against the texture's own contrast: flat maps (normals, roughness) look
    # alike everywhere, so an unrelated flat map from another model would otherwise pass
    ref_std = float(ref[..., :nch].reshape(-1, nch).std(axis=0).mean())
    limit = min(VERIFY_RMSE, max(0.012, 0.35 * ref_std))
    if err > limit:
        return None, 'verify failed (rmse %.3f, limit %.3f)' % (err, limit)
    img = (np.clip(out_big, 0, 1) * 255 + 0.5).astype(np.uint8)
    info = {'sources': sorted(names), 'rmse': round(err, 4), 'whole': bool(whole)}
    info['folders'] = sorted({model_folder(u) for u in used})
    return img, info


# ---------------------------------------------------------------------------------------------- encoding
def round4(v):
    return max(4, int(round(v / 4.0)) * 4)


def encode_ktx2(img, role, codec, tmpdir):
    """RGBA uint8 image -> KTX2 bytes, mips generated. codec: 'uastc' (UASTC + zstd), 'uastc-rdo' (UASTC with a
    light rate-distortion pass, ~13 % smaller files) or 'etc1s' (BasisLZ, ~5x smaller, softer)"""
    alpha = img[..., 3].min() < 255
    chans = 4 if alpha else 3
    srgb = role == 'color'
    fmt = ('R8G8B8A8' if alpha else 'R8G8B8') + ('_SRGB' if srgb else '_UNORM')
    png = os.path.join(tmpdir, 'in.png')
    out = os.path.join(tmpdir, 'out.ktx2')
    bgr = cv2.cvtColor(img, cv2.COLOR_RGBA2BGRA) if chans == 4 else cv2.cvtColor(img, cv2.COLOR_RGBA2BGR)
    cv2.imwrite(png, bgr, [cv2.IMWRITE_PNG_COMPRESSION, 1])
    cmd = [KTX, 'create', '--format', fmt, '--assign-tf', 'srgb' if srgb else 'linear',
           '--generate-mipmap', '--threads', '4']
    if codec == 'etc1s':
        cmd += ['--encode', 'basis-lz', '--clevel', '2', '--qlevel', '192']
    elif codec == 'uastc-rdo':
        cmd += ['--encode', 'uastc', '--uastc-quality', '2', '--uastc-rdo', '--uastc-rdo-l', '2', '--zstd', '18']
    else:
        cmd += ['--encode', 'uastc', '--uastc-quality', '2', '--zstd', '18']
    cmd += [png, out]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    with open(out, 'rb') as f:
        return f.read()


def codec_for(role, color):
    """normal maps: UASTC (ETC1S bands and blocks them); roughness / metal / occlusion: ETC1S (smooth data, a fifth
    of the file size); color: --color (default UASTC with the light RDO pass)"""
    if role == 'normal':
        return 'uastc'
    if role == 'data':
        return 'etc1s'
    return color


def gpu_bytes(w, h, codec, alpha):
    """transcoded size on this GPU with mips (UASTC -> ASTC 4x4, ETC1S -> ETC2 RGB / RGBA)"""
    bpp = 1.0 if codec != 'etc1s' or alpha else 0.5
    return int(w * h * bpp * 4 / 3)


# ---------------------------------------------------------------------------------------------- one GLB
def decode_image(raw):
    """GLB image bytes -> RGBA uint8, or None"""
    im = cv2.imdecode(np.frombuffer(raw, np.uint8), cv2.IMREAD_UNCHANGED)
    if im is None:
        return None
    if im.dtype != np.uint8:
        im = (im >> 8).astype(np.uint8)
    if im.ndim == 2:
        return cv2.cvtColor(im, cv2.COLOR_GRAY2RGBA)
    if im.shape[2] == 3:
        return cv2.cvtColor(im, cv2.COLOR_BGR2RGBA)
    return cv2.cvtColor(im, cv2.COLOR_BGRA2RGBA)


# far LODs / impostors keep their resolution (full resolution is for what is seen up close): compressed only
FAR_FILE = re.compile(r'(_lod\d+|_far|_low|_lo|impostor)(\.|_|$)', re.I)


def upgrade(path, idx, args, tmpdir):
    js, binc = read_glb(path)
    far = bool(FAR_FILE.search(os.path.basename(path)))
    images = js.get('images', [])
    if not images:
        return {'glb': path, 'images': []}
    roles = image_roles(js)
    work = []
    for ii, im in enumerate(images):
        if 'bufferView' not in im or im.get('mimeType') == 'image/ktx2':
            continue
        shipped = decode_image(view_bytes(js, binc, im['bufferView']))
        if shipped is None:
            continue
        rs = roles.get(ii, {'color'})
        role = 'normal' if 'normal' in rs else ('color' if 'color' in rs else 'data')
        sh, sw = shipped.shape[:2]
        entry = {'image': ii, 'name': im.get('name', ''), 'role': role, 'shipped': [sw, sh]}
        work.append([ii, shipped, entry, None, 'small'])
    # pass 1: every source in the index, strict; pass 2: only this model's own source folders, looser
    folders = set()
    for pass_no in (1, 2):
        for w in work:
            ii, shipped, entry, img, info = w
            sh, sw = shipped.shape[:2]
            if img is not None or far or max(sw, sh) < 64 or max(sw, sh) >= args.max:
                if far:
                    w[4] = 'far LOD: kept'
                continue
            cand = idx.candidates(sw, sh)
            if pass_no == 2:
                if not folders:
                    break
                cand = cand[np.isin(idx.folders[cand], list(folders))]
            img, info = rebuild(idx, shipped, args.max, cand, loose=pass_no == 2)
            if img is not None:
                folders.update(info.pop('folders'))
                info['pass'] = pass_no
            w[3] = img
            w[4] = info
    replaced = {}
    rep = []
    before_gpu = 0
    after_gpu = 0
    for ii, shipped, entry, img, info in work:
        sh, sw = shipped.shape[:2]
        before_gpu += int(sw * sh * 4 * 4 / 3)
        if img is None:
            entry['kept'] = info
            img = shipped
            # never shrink: a texture already at or past the cap is only compressed
            if sw % 4 or sh % 4:
                img = cv2.resize(img, (round4(sw), round4(sh)), interpolation=cv2.INTER_AREA)
        else:
            entry.update(info)
        h, w = img.shape[:2]
        role = entry['role']
        codec = codec_for(role, args.color)
        alpha = img[..., 3].min() < 255
        entry['out'] = [w, h]
        entry['codec'] = codec
        after_gpu += gpu_bytes(w, h, codec, alpha)
        if not args.dry:
            data = encode_ktx2(img, role, codec, tmpdir)
            im = images[ii]
            replaced[im['bufferView']] = data
            entry['bytes'] = len(data)
            im['mimeType'] = 'image/ktx2'
            im.pop('uri', None)
        rep.append(entry)
    if not args.dry and replaced:
        retarget_textures(js)
        write_glb(args.out_of(path), js, binc, replaced)
    return {
        'glb': path,
        'gpuBeforeMB': round(before_gpu / 1048576, 1),
        'gpuAfterMB': round(after_gpu / 1048576, 1),
        'folders': sorted(folders),
        'images': rep,
    }


def model_folder(path):
    """the model folder a source file belongs to (Models/<kind>/<model>, or the unpacked inbox zip)"""
    parts = path.split('/')
    for key, depth in (('Models', 2), ('inbox_img', 1)):
        if key in parts:
            i = parts.index(key)
            return '/'.join(parts[: i + 1 + depth])
    return os.path.dirname(path)


def retarget_textures(js):
    """textures whose image is now KTX2 sample it through KHR_texture_basisu; unused fallback images are dropped"""
    images = js['images']
    for tex in js.get('textures', []):
        src = texture_source(tex)
        if src is None or images[src].get('mimeType') != 'image/ktx2':
            continue
        ext = tex.setdefault('extensions', {})
        ext.pop('EXT_texture_webp', None)
        ext['KHR_texture_basisu'] = {'source': src}
        tex.pop('source', None)
    used = set()
    for tex in js.get('textures', []):
        s = texture_source(tex)
        if s is not None:
            used.add(s)
        if 'source' in tex:
            used.add(tex['source'])
    keep = [i for i in range(len(images)) if i in used]
    if len(keep) != len(images):
        remap = {o: n for n, o in enumerate(keep)}
        dropped_views = {images[i]['bufferView'] for i in range(len(images)) if i not in used and 'bufferView' in images[i]}
        js['images'] = [images[i] for i in keep]
        for tex in js.get('textures', []):
            if 'source' in tex:
                tex['source'] = remap[tex['source']]
            for k, v in tex.get('extensions', {}).items():
                if 'source' in v:
                    v['source'] = remap[v['source']]
        drop_views(js, dropped_views)
    exts = set(js.get('extensionsUsed', []))
    exts.add('KHR_texture_basisu')
    webp_left = any('EXT_texture_webp' in t.get('extensions', {}) for t in js.get('textures', []))
    if not webp_left:
        exts.discard('EXT_texture_webp')
    js['extensionsUsed'] = sorted(exts)
    req = set(js.get('extensionsRequired', []))
    req.add('KHR_texture_basisu')
    if not webp_left:
        req.discard('EXT_texture_webp')
    js['extensionsRequired'] = sorted(req)


def drop_views(js, views):
    """remove buffer views nothing references any more and renumber every reference to the rest"""
    if not views:
        return
    keep = [i for i in range(len(js['bufferViews'])) if i not in views]
    remap = {o: n for n, o in enumerate(keep)}
    js['bufferViews'] = [js['bufferViews'][i] for i in keep]

    def fix(node):
        if isinstance(node, dict):
            for k, v in node.items():
                if k == 'bufferView' and isinstance(v, int):
                    node[k] = remap[v]
                else:
                    fix(v)
        elif isinstance(node, list):
            for v in node:
                fix(v)

    for key in ('accessors', 'images', 'meshes', 'extensions'):
        if key in js:
            fix(js[key])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--index', required=True)
    ap.add_argument('--max', type=int, default=2048)
    ap.add_argument('--color', default='uastc-rdo', choices=('uastc', 'uastc-rdo', 'etc1s'))
    ap.add_argument('--dry', action='store_true')
    ap.add_argument('--report')
    ap.add_argument('--outdir', help='write here instead of in place')
    ap.add_argument('--list', help='a text file with one GLB path per line')
    ap.add_argument('glbs', nargs='*')
    args = ap.parse_args()
    if args.list:
        with open(args.list) as f:
            args.glbs += [ln.strip() for ln in f if ln.strip()]
    args.out_of = (lambda p: os.path.join(args.outdir, os.path.basename(p))) if args.outdir else (lambda p: p)
    idx = Index(args.index)
    reps = []
    with tempfile.TemporaryDirectory() as tmp:
        for g in args.glbs:
            try:
                r = upgrade(g, idx, args, tmp)
            except Exception as e:
                r = {'glb': g, 'error': repr(e)}
            reps.append(r)
            up = sum(1 for e in r.get('images', []) if 'sources' in e)
            n = len(r.get('images', []))
            print(f"[upgrade] {g}: {up}/{n} from originals, gpu {r.get('gpuBeforeMB')} -> {r.get('gpuAfterMB')} MB"
                  + (f" ERROR {r['error']}" if 'error' in r else ''), flush=True)
    if args.report:
        with open(args.report, 'w') as f:
            json.dump(reps, f, indent=1)


if __name__ == '__main__':
    main()
