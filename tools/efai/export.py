"""Efai's black hole for Pagae, from the one Blender source shared with the website.

    python tools/efai/export.py [path of efeerzurum-site]

Main source: efeerzurum-site/blender/gargantua.blend (build_gargantua.py). It is only read. The textures below were baked from
that scene (bake_plasma, bake_sky, export_glb), so the site and Pagae show the same plasma, the same sky and the same falling
matter. source.json keeps the hash of the .blend: after the scene is baked again, run this and commit the new files.
"""
import hashlib, json, math, os, struct, sys
from array import array

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', '..', '..', 'efeerzurum-site')
OUT = os.path.join(HERE, '..', '..', 'web', 'assets', 'efai')
POINTS = 800                       # the order in the file is random, so any first part of it is an even sample


def sha(path):
    with open(path, 'rb') as f: return hashlib.sha256(f.read()).hexdigest()


def glb(path):
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); data = b[28 + n:]; o = {}
    for k, i in j['meshes'][0]['primitives'][0]['attributes'].items():
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; c = {'SCALAR': 1, 'VEC3': 3}[a['type']]
        o[k] = array('f', data[v['byteOffset']:v['byteOffset'] + 4 * c * a['count']])
    return o


def main():
    os.makedirs(OUT, exist_ok=True); space = os.path.join(SITE, 'public', 'space'); files = {}
    for f in ('plasma.webp', 'sky.webp'):
        with open(os.path.join(space, f), 'rb') as r, open(os.path.join(OUT, f), 'wb') as w: w.write(r.read())
    # falling matter: radius, angle, height / radius, seed, size as 16-bit numbers (r / 32, turn, (h + 1) / 2, seed, size / 0.1)
    m = glb(os.path.join(space, 'matter.glb')); p = m['POSITION']; q = array('H')
    for i in range(POINTS):
        x, y, z = p[3 * i:3 * i + 3]; r = math.hypot(x, z)
        for v in (r / 32, (math.atan2(-z, x) / (2 * math.pi)) % 1.0, (y / r + 1) / 2, m['_SEED'][i], m['_SIZE'][i] / 0.1): q.append(max(0, min(65535, round(v * 65535))))
    with open(os.path.join(OUT, 'matter.bin'), 'wb') as f: f.write(q.tobytes())
    for f in ('plasma.webp', 'sky.webp', 'matter.bin'): files[f] = {'bytes': os.path.getsize(os.path.join(OUT, f)), 'sha256': sha(os.path.join(OUT, f))}
    json.dump({'source': 'efeerzurum-site/blender/gargantua.blend', 'source_sha256': sha(os.path.join(SITE, 'blender', 'gargantua.blend')), 'files': files}, open(os.path.join(OUT, 'source.json'), 'w'), indent=1)
    print(json.dumps(files, indent=1))


main()
