"""Shared helpers for the Pagae sample models: distance fields -> meshes, materials, a small studio, rendering and GLB export.
Everything is computed here; no outside asset is used. Run inside Blender 5.3 (it brings numpy and openvdb)."""
import bpy, os, sys, math, json, struct
import numpy as np
import openvdb as vdb
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'media'); os.makedirs(OUT, exist_ok=True)
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.fps = 24; return s

# ---- distance fields -------------------------------------------------------------------------------------------------------------
class Grid:
    """a box of sample points; f holds the distance (negative inside)"""
    def __init__(self, lo, hi, step):
        self.lo = np.array(lo, float); self.step = step; n = np.ceil((np.array(hi, float) - self.lo) / step).astype(int) + 1
        ax = [self.lo[i] + np.arange(n[i]) * step for i in range(3)]; self.X, self.Y, self.Z = np.meshgrid(*ax, indexing='ij'); self.f = np.full(self.X.shape, 1e3)
    def both(self):
        """the same grid seen through |x|: what is added on the right side also appears on the left"""
        m = Grid.__new__(Grid); m.X, m.Y, m.Z, m.lo, m.step, m.f, m.mirror = np.abs(self.X), self.Y, self.Z, self.lo, self.step, self.f, True; return m
    def ell(self, c, r, rot=None):
        x, y, z = self.X - c[0], self.Y - c[1], self.Z - c[2]
        if rot is not None:   # degrees about x, y, z: the field is turned the other way
            for a, k in zip(rot, 'xyz'):
                if not a: continue
                co, si = math.cos(-math.radians(a)), math.sin(-math.radians(a))
                if k == 'x': y, z = co * y - si * z, si * y + co * z
                elif k == 'y': x, z = co * x + si * z, -si * x + co * z
                else: x, y = co * x - si * y, si * x + co * y
        k0 = np.sqrt((x / r[0]) ** 2 + (y / r[1]) ** 2 + (z / r[2]) ** 2) + 1e-9; k1 = np.sqrt((x / r[0] ** 2) ** 2 + (y / r[1] ** 2) ** 2 + (z / r[2] ** 2) ** 2) + 1e-9
        return k0 * (k0 - 1) / k1
    def cap(self, a, b, ra, rb=None):
        rb = ra if rb is None else rb; a, b = np.array(a, float), np.array(b, float); d = b - a; L = max(1e-9, d @ d)
        t = np.clip(((self.X - a[0]) * d[0] + (self.Y - a[1]) * d[1] + (self.Z - a[2]) * d[2]) / L, 0, 1)
        return np.sqrt((self.X - a[0] - t * d[0]) ** 2 + (self.Y - a[1] - t * d[1]) ** 2 + (self.Z - a[2] - t * d[2]) ** 2) - (ra + (rb - ra) * t)
    def tube(self, pts, r):
        """a tube through pts with radius r (a number or one per point); computed only near itself"""
        r = [r] * len(pts) if np.isscalar(r) else r; out = np.full(self.f.shape, 1e3)
        for i in range(len(pts) - 1):
            a, b, m = np.array(pts[i], float), np.array(pts[i + 1], float), max(r[i], r[i + 1]) + 1.6
            lo = np.maximum(0, np.floor((np.minimum(a, b) - m - self.lo) / self.step).astype(int)); hi = np.minimum(self.f.shape, np.ceil((np.maximum(a, b) + m - self.lo) / self.step).astype(int) + 1)
            if getattr(self, 'mirror', False): lo[0], hi[0] = 0, self.f.shape[0]   # the field of |x|: both sides
            if (hi <= lo).any(): continue
            s = tuple(slice(l, h) for l, h in zip(lo, hi)); d = b - a; L = max(1e-9, d @ d); X, Y, Z = self.X[s], self.Y[s], self.Z[s]
            t = np.clip(((X - a[0]) * d[0] + (Y - a[1]) * d[1] + (Z - a[2]) * d[2]) / L, 0, 1); out[s] = np.minimum(out[s], np.sqrt((X - a[0] - t * d[0]) ** 2 + (Y - a[1] - t * d[1]) ** 2 + (Z - a[2] - t * d[2]) ** 2) - (r[i] + (r[i + 1] - r[i]) * t))
        return out
    def add(self, d, k=0.0): self.f = smin(self.f, d, k); return self
    def cut(self, d, k=0.0): self.f = -smin(-self.f, d, k); return self
    def noise(self, amp, size, seed=1):
        r = np.random.default_rng(seed)
        for _ in range(6):
            v = r.normal(size=3); v /= np.linalg.norm(v); w = 2 * math.pi / (size * r.uniform(0.7, 1.4)); self.f = self.f + amp / 6 * 1.6 * np.sin((self.X * v[0] + self.Y * v[1] + self.Z * v[2]) * w + r.uniform(0, 6.3))
        return self
    def mesh(self, name, tris=None, iso=0.0, smooth=0):
        f = np.clip(self.f, -3 * self.step, 3 * self.step).astype(np.float32); f = np.pad(f, 1, constant_values=3 * self.step)
        g = vdb.FloatGrid(3 * self.step); g.copyFromArray(f); p, t, q = g.convertToPolygons(isovalue=iso, adaptivity=0.0); p = (p - 1) * self.step + self.lo
        me = bpy.data.meshes.new(name); me.from_pydata(p.tolist(), [], [list(map(int, x))[::-1] for x in list(q) + list(t)]); me.update(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
        if smooth: m = o.modifiers.new('s', 'SMOOTH'); m.factor = 0.5; m.iterations = smooth
        if tris: thin(o, tris)
        bake(o); shade(o); return o

def smin(a, b, k):
    if k <= 0: return np.minimum(a, b)
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)

# ---- meshes ------------------------------------------------------------------------------------------------------------------------
def count(o): o.data.calc_loop_triangles(); return len(o.data.loop_triangles)
def bake(o):
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); old = o.data; o.data = me; me.name = o.name
    if old.users == 0: bpy.data.meshes.remove(old)
def thin(o, tris):
    n = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if n > tris: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = tris / n; m.use_collapse_triangulate = True
def shade(o, on=True):
    o.data.polygons.foreach_set('use_smooth', [on] * len(o.data.polygons)); o.data.update()
def new(name, verts, faces, smooth=True):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(map(float, v)) for v in verts], [], faces); me.update(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); shade(o, smooth); return o
def sweep(name, pts, rad, n=8, flat=1.0, up=(0, 0, 1), closed=False):
    """a tube along pts; rad a number or one per point; flat squeezes it along the second axis"""
    P = np.array(pts, float); m = len(P); R = np.full(m, rad) if np.isscalar(rad) else np.array(rad, float); V, F = [], []; up = np.array(up, float); prev = None
    for i in range(m):
        t = P[(i + 1) % m if closed else min(i + 1, m - 1)] - P[(i - 1) % m if closed else max(i - 1, 0)]; t /= np.linalg.norm(t) + 1e-9
        a = np.cross(up if prev is None else prev, t) if prev is None else prev - t * (prev @ t)
        if np.linalg.norm(a) < 1e-6: a = np.cross((1, 0, 0), t)
        a /= np.linalg.norm(a); prev = a; b = np.cross(t, a)
        for j in range(n): w = 2 * math.pi * j / n; V.append(P[i] + R[i] * (math.cos(w) * a * flat + math.sin(w) * b))
    for i in range(m if closed else m - 1):
        for j in range(n): F.append([i * n + j, i * n + (j + 1) % n, ((i + 1) % m) * n + (j + 1) % n, ((i + 1) % m) * n + j])
    if not closed: F.append(list(range(n))[::-1]); F.append([(m - 1) * n + j for j in range(n)])
    return new(name, V, F)
def spline(pts, n=8):
    P = [np.array(p, float) for p in pts]; out = []
    for i in range(len(P) - 1):
        a, b, c, d = P[max(i - 1, 0)], P[i], P[i + 1], P[min(i + 2, len(P) - 1)]
        for s in range(n): t = s / n; out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    out.append(P[-1]); return out
def join(name, objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = name; o.data.name = name; return o
def pivot(o, c):
    c = Vector(c); o.data.transform(__import__('mathutils').Matrix.Translation(-c)); o.location = c
def mat(name, color, rough=0.5, metal=0.0, alpha=1.0, emit=None, power=1.0, coat=0.0, sss=0.0, double=False, vcol=True):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; c = tuple(lin(color)) + (1,)
    b.inputs['Base Color'].default_value = c; b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; b.inputs['Alpha'].default_value = alpha
    if coat: b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = 0.25
    if sss: b.inputs['Subsurface Weight'].default_value = sss; b.inputs['Subsurface Radius'].default_value = (1.0, 0.35, 0.2); b.inputs['Subsurface Scale'].default_value = 0.6
    if emit: b.inputs['Emission Color'].default_value = tuple(lin(emit)) + (1,); b.inputs['Emission Strength'].default_value = power
    m.use_backface_culling = not double
    if alpha < 1: m.surface_render_method = 'BLENDED'
    return m
def lin(h): v = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]; return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in v]
def put(o, m): o.data.materials.clear(); o.data.materials.append(m); return o
def tint(o, amp=0.12, size=2.0, seed=3, ao=0.35, reach=2.5, samples=24):
    """colour by point: slow mottling and baked ambient light, so that the shape reads in any viewer"""
    from mathutils.bvhtree import BVHTree
    me = o.data; n = len(me.vertices); co = np.empty(n * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); no = np.empty(n * 3); me.vertices.foreach_get('normal', no); no = no.reshape(-1, 3); r = np.random.default_rng(seed); v = np.zeros(n)
    for _ in range(5): d = r.normal(size=3); d /= np.linalg.norm(d); v += np.sin(co @ d * 2 * math.pi / (size * r.uniform(0.6, 1.6)) + r.uniform(0, 6.3)) / 5
    val = 1 + amp * v * 1.6
    if ao:
        tree = BVHTree.FromPolygons(co.tolist(), [tuple(p.vertices) for p in me.polygons]); dirs = r.normal(size=(samples, 3)); dirs /= np.linalg.norm(dirs, axis=1)[:, None]; occ = np.zeros(n)
        for i in range(n):
            a, N = co[i] + no[i] * 0.04, no[i]; h = w = 0
            for d in dirs:
                k = d @ N
                if k < 0: d, k = -d, -k
                w += k; q = tree.ray_cast(a.tolist(), d.tolist(), reach)
                if q[0] is not None: h += k * (1 - q[3] / reach)
            occ[i] = h / max(w, 1e-6)
        val *= 1 - ao * 1.7 * np.clip(occ, 0, 0.55)
    ca = me.color_attributes.new('Col', 'BYTE_COLOR', 'POINT'); c = np.ones((n, 4)); val = np.clip(val, 0.15, 1.0 if val.max() <= 1 else val.max()) / max(1.0, val.max()); c[:, 0] = val; c[:, 1] = val ** 1.12; c[:, 2] = val ** 1.12; ca.data.foreach_set('color', c.ravel()); me.color_attributes.active_color = ca; me.color_attributes.render_color_index = 0; return o
def wire_tint(m):
    """the point colours multiply the base colour (in Blender and in the exported file)"""
    t = m.node_tree; b = t.nodes['Principled BSDF']; a = t.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'; x = t.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs['Factor'].default_value = 1; x.inputs[6].default_value = b.inputs['Base Color'].default_value; t.links.new(a.outputs['Color'], x.inputs[7]); t.links.new(x.outputs[2], b.inputs['Base Color'])

# ---- pictures ---------------------------------------------------------------------------------------------------------------------
def gpu(samples=96, engine='CYCLES'):
    s = bpy.context.scene; s.render.engine = engine
    if engine == 'CYCLES':
        p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
        for d in p.devices: d.use = d.type == 'OPTIX'
        s.cycles.device = 'GPU'; s.cycles.samples = samples; s.cycles.use_denoising = True; s.cycles.denoiser = 'OPTIX'; s.render.use_persistent_data = True; s.cycles.max_bounces = 8; s.cycles.transparent_max_bounces = 24
    s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; return s
def light(name, loc, target, size, power, color='#ffffff'):
    d = bpy.data.lights.new(name, 'AREA'); d.size = size; d.energy = power; d.color = lin(color); o = bpy.data.objects.new(name, d); o.location = loc; aim(o, target); bpy.context.scene.collection.objects.link(o); return o
def aim(o, t): o.rotation_euler = (Vector(t) - Vector(o.location)).to_track_quat('-Z', 'Y').to_euler()
def camera(loc, target, lens=70):
    d = bpy.data.cameras.new('Cam'); d.lens = lens; d.clip_end = 5000; o = bpy.data.objects.new('Cam', d); o.location = loc; aim(o, target); bpy.context.scene.collection.objects.link(o); bpy.context.scene.camera = o; return o
def world(color='#000000', power=1.0):
    w = bpy.data.worlds.new('W'); w.use_nodes = True; b = w.node_tree.nodes['Background']; b.inputs[0].default_value = tuple(lin(color)) + (1,); b.inputs[1].default_value = power; bpy.context.scene.world = w; return w
def shot(path, w, h, alpha=False, fmt='PNG', q=88):
    s = bpy.context.scene; s.render.resolution_x = w; s.render.resolution_y = h; s.render.resolution_percentage = 100; s.render.film_transparent = alpha; i = s.render.image_settings; i.media_type = 'IMAGE'; i.file_format = fmt; i.color_mode = 'RGBA' if alpha else 'RGB'; i.quality = q; s.render.filepath = path; bpy.ops.render.render(write_still=True)
def film(path, w, h, a, b, kbps=1500):
    s = bpy.context.scene; s.render.resolution_x = w; s.render.resolution_y = h; s.render.film_transparent = False; i = s.render.image_settings; i.media_type = 'VIDEO'; i.file_format = 'FFMPEG'; f = s.render.ffmpeg; f.format = 'MPEG4'; f.codec = 'H264'; f.constant_rate_factor = 'NONE'; f.video_bitrate = kbps; f.maxrate = int(kbps * 1.6); f.minrate = 0; f.gopsize = 24; f.audio_codec = 'NONE'; s.frame_start = a; s.frame_end = b; s.render.use_file_extension = False; s.render.filepath = path; bpy.ops.render.render(animation=True)

# ---- GLB ---------------------------------------------------------------------------------------------------------------------------
def glb(path, objs, anim=True, dim=None):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=False, export_animations=anim, export_animation_mode='NLA_TRACKS' if anim else 'ACTIONS', export_optimize_animation_size=True, export_vertex_color='MATERIAL', export_image_format='AUTO', export_extras=False, export_materials='EXPORT', export_morph=False, export_skins=False)
    pack(path, dim or {})
def pack(path, dim):
    """normals as signed bytes and point colours as bytes (KHR_mesh_quantization, read by every glTF 2 viewer); identical data is kept once"""
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); bin_ = b[20 + n + 8:]; views, acc = j['bufferViews'], j['accessors']; norm, col = set(), set()
    for m in j['meshes']:
        for p in m['primitives']:
            for k, a in p['attributes'].items(): (norm if k == 'NORMAL' else col if k.startswith('COLOR') else set()).add(a)
    size = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}; cnt = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}; dt = {5123: '<u2', 5126: '<f4', 5121: 'u1'}; out = bytearray(); nv = []; seen = {}
    img = {i['bufferView'] for i in j.get('images', []) if 'bufferView' in i}
    def add(data, target=None, stride=None):
        key = (bytes(data), target, stride)
        if key in seen: return seen[key]
        while len(out) % 4: out.append(0)
        v = {'buffer': 0, 'byteOffset': len(out), 'byteLength': len(data)}
        if target: v['target'] = target
        if stride: v['byteStride'] = stride
        out.extend(data); nv.append(v); seen[key] = len(nv) - 1; return seen[key]
    for i, a in enumerate(acc):
        v = views[a['bufferView']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); L = a['count'] * cnt[a['type']] * size[a['componentType']]; raw = bin_[o:o + L]; a.pop('byteOffset', None)
        if i in norm: x = np.frombuffer(raw, '<f4').reshape(-1, 3); y = np.zeros((len(x), 4), 'i1'); y[:, :3] = np.round(np.clip(x, -1, 1) * 127); a.update(componentType=5120, normalized=True); a['bufferView'] = add(y.tobytes(), 34962, 4)
        elif i in col:
            x = np.frombuffer(raw, dt[a['componentType']]).reshape(a['count'], -1).astype(float)
            if a['componentType'] == 5123: x /= 65535
            elif a['componentType'] == 5121: x /= 255
            y = np.full((len(x), 4), 255, 'u1'); y[:, :x.shape[1]] = np.round(np.clip(x, 0, 1) * 255); a.update(componentType=5121, normalized=True, type='VEC4'); a.pop('min', None); a.pop('max', None); a['bufferView'] = add(y.tobytes(), 34962, 4)
        else: a['bufferView'] = add(raw, v.get('target'))
    for i in j.get('images', []):
        if 'bufferView' in i: v = views[i['bufferView']]; i['bufferView'] = add(bin_[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']])
    if norm or col:
        for k in ('extensionsUsed', 'extensionsRequired'): j[k] = sorted(set(j.get(k, [])) | {'KHR_mesh_quantization'})
    for m in j.get('materials', []):   # colours a little darker where the reader's bright room light would wash them out
        if m['name'] in dim: q = m['pbrMetallicRoughness']; f = q.get('baseColorFactor', [1, 1, 1, 1]); q['baseColorFactor'] = [c * dim[m['name']] for c in f[:3]] + [f[3]]
    while len(out) % 4: out.append(0)
    j['bufferViews'] = nv; j['buffers'] = [{'byteLength': len(out)}]; j['asset']['copyright'] = 'Pagae sample model, made for Pagae'; js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    open(path, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(out)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(out), b'BIN\0') + bytes(out))
    print('GLB', os.path.basename(path), round(os.path.getsize(path) / 1024), 'KB', 'clips', [a.get('name') for a in j.get('animations', [])], 'nodes', [x.get('name') for x in j['nodes']])
def track(o, clip, keys, prop):
    """keys: [(frame, value)] for one property, as the clip [clip] (tracks of the same name become one clip in the file)"""
    ad = o.animation_data_create(); tr = next((t for t in ad.nla_tracks if t.name == clip), None); ad.action = tr.strips[0].action if tr else bpy.data.actions.new(clip + '_' + o.name)
    if tr: ad.action_slot = tr.strips[0].action_slot
    for f, v in keys: setattr(o, prop, v); o.keyframe_insert(prop, frame=f)
    act, slot = ad.action, ad.action_slot; ad.action = None
    if not tr: tr = ad.nla_tracks.new(); tr.name = clip; st = tr.strips.new(clip, 1, act); st.action_slot = slot; st.name = clip
    else: st = tr.strips[0]
    st.action_frame_start, st.action_frame_end = act.frame_range; st.frame_end = st.frame_start + act.frame_range[1] - act.frame_range[0]
