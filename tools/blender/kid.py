# «Ертегі әлемі»: бала кейіпкерінің 3D моделі (ұл мен қыз, бір қаңқа, қимылдар).
# Іске қосу:  python tools/blender/kid.py public/models/kid.glb
# (Blender-дің Python модулі керек: pip install bpy)
#
# Blender координаты: Z жоғары, бет −Y жаққа қарайды. glTF-ке шыққанда Y жоғары, бет +Z.
import math, sys
import bpy, bmesh
from mathutils import Vector, Matrix, Euler

OUT = sys.argv[-1] if sys.argv[-1].endswith('.glb') else 'kid.glb'
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 24

# ------------------------------------------------------------ Материалдар (түсін сайт өзі береді, мұнда тек атауы мен негізгі түсі)
MATS = {}
def mat(name, color):
    if name not in MATS:
        m = bpy.data.materials.new(name)
        m.diffuse_color = (*[(c / 255) ** 2.2 for c in color], 1)   # sRGB → сызықтық
        b = m.node_tree.nodes.get('Principled BSDF')
        if b:
            b.inputs['Base Color'].default_value = m.diffuse_color
            b.inputs['Roughness'].default_value = 0.8
            b.inputs['Metallic'].default_value = 0.0
        MATS[name] = m
    return MATS[name]
def hexc(h): return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))
for n, h in [('skin', '#E8B98F'), ('skin_dark', '#D9A57A'), ('hair', '#2A1A12'), ('coat', '#C4473A'), ('trim', '#F2C14E'), ('pants', '#2E3558'),
             ('boot', '#4A2E22'), ('boot_top', '#6B3E2A'), ('eye_white', '#FFFFFF'), ('eye_iris', '#4A2C1A'), ('eye_dark', '#140C12'),
             ('mouth', '#7A2632'), ('tongue', '#E86F72'), ('blush', '#F39A8A'), ('belt', '#8E2E25'), ('hat_main', '#1E2547'),
             ('felt', '#F7F0E3'), ('fur', '#7A5536'), ('black', '#1E2236'), ('red', '#C4473A'), ('feather', '#FFFFFF')]:
    mat(n, hexc(h))

# ------------------------------------------------------------ Пішін құралдары (bmesh)
def obj_from_bm(name, bm, material, smooth=True):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    if smooth:
        for p in me.polygons: p.use_smooth = True
    me.materials.append(MATS[material])
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    return o

def sphere_bm(center=(0, 0, 0), radii=(1, 1, 1), seg=24, rings=16, rot=None):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=1.0)
    m = Matrix.Translation(Vector(center)) @ ((rot if isinstance(rot, Matrix) else rot.to_matrix()).to_4x4() if rot else Matrix()) @ Matrix.Diagonal((*radii, 1))
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    return bm

def add(bm_dst, bm_src):
    me = bpy.data.meshes.new('tmp'); bm_src.to_mesh(me); bm_src.free()
    bm_dst.from_mesh(me); bpy.data.meshes.remove(me)
    return bm_dst

def lathe_bm(profile, seg=32, close_top=True, uv=True):
    """profile: [(r, z)] төменнен жоғары. u = айнала (алды −Y, u=0), v = биіктік бойы."""
    bm = bmesh.new()
    rings = []
    for (r, z) in profile:
        ring = []
        for i in range(seg):
            a = 2 * math.pi * i / seg
            ring.append(bm.verts.new((math.sin(a) * r, -math.cos(a) * r, z)))
        rings.append(ring)
    uvl = bm.loops.layers.uv.new('UVMap') if uv else None
    n = len(profile)
    for j in range(n - 1):
        for i in range(seg):
            i2 = (i + 1) % seg
            f = bm.faces.new((rings[j][i], rings[j][i2], rings[j + 1][i2], rings[j + 1][i]))
            if uv:
                us = [i / seg, (i + 1) / seg, (i + 1) / seg, i / seg]
                vs = [j / (n - 1), j / (n - 1), (j + 1) / (n - 1), (j + 1) / (n - 1)]
                for l, u, v in zip(f.loops, us, vs): l[uvl].uv = (u, v)
    if close_top:
        c = bm.verts.new((0, 0, profile[-1][1]))
        for i in range(seg):
            bm.faces.new((rings[-1][i], rings[-1][(i + 1) % seg], c))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm

def tube_bm(points, seg=14, cap=True):
    """points: [(x, y, z, r)] — бойымен сақиналар; ұштары жабылады."""
    bm = bmesh.new()
    P = [Vector(p[:3]) for p in points]; R = [p[3] for p in points]
    rings = []
    for k, (p, r) in enumerate(zip(P, R)):
        d = (P[min(k + 1, len(P) - 1)] - P[max(k - 1, 0)]).normalized()
        a = Vector((1, 0, 0)) if abs(d.x) < 0.9 else Vector((0, 1, 0))
        u = d.cross(a).normalized(); v = d.cross(u).normalized()
        rings.append([bm.verts.new(p + (u * math.cos(2 * math.pi * i / seg) + v * math.sin(2 * math.pi * i / seg)) * r) for i in range(seg)])
    for j in range(len(rings) - 1):
        for i in range(seg):
            bm.faces.new((rings[j][i], rings[j][(i + 1) % seg], rings[j + 1][(i + 1) % seg], rings[j + 1][i]))
    if cap:
        for ring, p, s in [(rings[0], P[0] - (P[1] - P[0]).normalized() * R[0] * 0.6, -1), (rings[-1], P[-1] + (P[-1] - P[-2]).normalized() * R[-1] * 0.6, 1)]:
            c = bm.verts.new(p)
            for i in range(seg): bm.faces.new((ring[i], ring[(i + 1) % seg], c))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm

def torus_bm(R, r, center=(0, 0, 0), seg=32, sseg=8, rot=None, arc=2 * math.pi):
    bm = bmesh.new()
    n = seg if arc >= 2 * math.pi - 1e-6 else seg + 1
    rings = []
    for i in range(n):
        a = arc * i / seg
        c = Vector((math.cos(a) * R, math.sin(a) * R, 0)); out = Vector((math.cos(a), math.sin(a), 0))
        rings.append([bm.verts.new(c + out * math.cos(2 * math.pi * j / sseg) * r + Vector((0, 0, math.sin(2 * math.pi * j / sseg) * r))) for j in range(sseg)])
    for i in range(seg if n == seg else seg):
        i2 = (i + 1) % n
        if n != seg and i == seg: break
        for j in range(sseg):
            bm.faces.new((rings[i][j], rings[i2][j], rings[i2][(j + 1) % sseg], rings[i][(j + 1) % sseg]))
    m = Matrix.Translation(Vector(center)) @ ((rot if isinstance(rot, Matrix) else rot.to_matrix()).to_4x4() if rot else Matrix())
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm

def box_bm(center, size):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.transform(bm, matrix=Matrix.Translation(Vector(center)) @ Matrix.Diagonal((*size, 1)), verts=bm.verts)
    return bm

def cone_bm(center, r1, r2, h, seg=12, rot=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r1, radius2=r2, depth=h)
    m = Matrix.Translation(Vector(center)) @ ((rot if isinstance(rot, Matrix) else rot.to_matrix()).to_4x4() if rot else Matrix())
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    return bm

def remeshed(name, bm, material, voxel=0.007, ratio=None, smooth_iter=2):
    """Бірнеше бөлшекті бір тегіс бетке біріктіреді (voxel remesh), кейін жеңілдетеді."""
    o = obj_from_bm(name + '_src', bm, material)
    md = o.modifiers.new('r', 'REMESH'); md.mode = 'VOXEL'; md.voxel_size = voxel; md.use_smooth_shade = True
    if smooth_iter:
        sm = o.modifiers.new('s', 'SMOOTH'); sm.iterations = smooth_iter; sm.factor = 0.5
    if ratio:
        dc = o.modifiers.new('d', 'DECIMATE'); dc.ratio = ratio
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    bpy.data.objects.remove(o)
    for p in me.polygons: p.use_smooth = True
    me.materials.clear(); me.materials.append(MATS[material])
    no = bpy.data.objects.new(name, me); scene.collection.objects.link(no)
    return no

def subdivided(o, levels=1):
    md = o.modifiers.new('sub', 'SUBSURF'); md.levels = levels; md.render_levels = levels
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    old = o.data; o.modifiers.clear(); o.data = me; bpy.data.meshes.remove(old)
    for p in me.polygons: p.use_smooth = True
    return o

PARTS = []   # (object, candidate bones, toggle group or None)
def part(o, bones, group=None):
    PARTS.append((o, bones, group)); o['ertegi_group'] = group or ''
    return o

# ------------------------------------------------------------ Өлшемдер (метр)
HIP = 0.50          # жамбас биіктігі
SH = 0.84           # иық
HEAD_Z, R = 1.06, 0.205
LEG_X = 0.075

# ------------------------------------------------------------ Бас: жұмыртқа тәрізді, ұрты толық
def head_point(v):
    x, y, z = v
    t = math.acos(max(-1, min(1, -z)))
    k = 1 + 0.07 * math.sin(2 * t)
    return Vector((x * k * 1.04 * R, y * k * R, z * 0.96 * R + HEAD_Z))
bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=40, v_segments=24, radius=1.0)
for v in bm.verts: v.co = head_point(v.co)
head_bm = bm
def surf_y(x, z):
    """Бас бетінің алдыңғы нүктесі (−Y жақ)."""
    lo, hi = 0.0, R * 1.5
    for _ in range(40):
        mid = (lo + hi) / 2
        # бас пішінін кері есептеу: нүкте ішінде ме
        px, py, pz = x / (1.04 * R), -mid / R, (z - HEAD_Z) / (0.96 * R)
        t = math.acos(max(-1, min(1, -pz))); k = 1 + 0.07 * math.sin(2 * t)
        if (px / k) ** 2 + (py / k) ** 2 + pz ** 2 < 1: lo = mid
        else: hi = mid
    return -lo
for s in (-1, 1):   # құлақ
    add(head_bm, sphere_bm((s * R * 1.02, 0.0, HEAD_Z - 0.01), (0.022, 0.034, 0.045), 16, 10))
add(head_bm, sphere_bm((0, surf_y(0, HEAD_Z - 0.03) - 0.004, HEAD_Z - 0.03), (0.022, 0.016, 0.017), 14, 10))   # мұрын
part(remeshed('skin_head', head_bm, 'skin', voxel=0.005, ratio=0.12, smooth_iter=3), ['head'])
part(obj_from_bm('skin_neck', tube_bm([(0, 0.005, SH - 0.02, 0.055), (0, 0.005, SH + 0.07, 0.052), (0, 0.01, HEAD_Z - 0.12, 0.05)], 14), 'skin'), ['neck', 'chest', 'head'])

# Көз: ақ, қоңыр қарашық, қара көз, екі жылтыр нүкте (eyes сүйегі жыпылықтатады)
EYE_Z = HEAD_Z + 0.008
eyes = {'eye_white': bmesh.new(), 'eye_iris': bmesh.new(), 'eye_dark': bmesh.new()}
lashes = bmesh.new()
for s in (-1, 1):
    ex = 0.078 * s; ey = surf_y(ex, EYE_Z)
    rot = Euler((0, 0, -0.25 * s))
    def P(lx, ly, lz, rot=rot, ex=ex, ey=ey):
        return tuple(Vector((ex, ey, EYE_Z)) + rot.to_matrix() @ Vector((lx, ly, lz)))
    add(eyes['eye_white'], sphere_bm(P(0, 0.006, 0), (0.038, 0.016, 0.047), 20, 14, rot))
    add(eyes['eye_iris'], sphere_bm(P(0, -0.004, -0.004), (0.028, 0.009, 0.036), 20, 14, rot))
    add(eyes['eye_dark'], sphere_bm(P(0, -0.0105, -0.004), (0.016, 0.005, 0.02), 16, 10, rot))
    add(eyes['eye_white'], sphere_bm(P(0.011 * s, -0.016, 0.014), (0.009, 0.004, 0.009), 10, 8, rot))
    add(eyes['eye_white'], sphere_bm(P(-0.008 * s, -0.015, -0.016), (0.0045, 0.003, 0.0045), 8, 6, rot))
    for j in (0, 1):   # қыздың кірпігі
        add(lashes, cone_bm(P((0.035 + j * 0.008) * s, -0.002, 0.034 - j * 0.012), 0.006, 0.0, 0.03, 6, Euler((0, s * (0.8 + j * 0.5), -0.25 * s))))
for n, b in eyes.items(): part(obj_from_bm(n, b, n), ['eyes'])
part(obj_from_bm('lashes', lashes, 'eye_dark'), ['eyes'], 'girl')

# Қас, ауыз, тіл, ұрт
brows = bmesh.new()
for s in (-1, 1):
    pts = []
    for i in range(7):
        a = -0.6 + 1.2 * i / 6
        x = 0.078 * s + math.sin(a) * 0.03; z = HEAD_Z + 0.072 + math.cos(a) * 0.012 - 0.012 - s * math.sin(a) * 0.004
        pts.append((x, surf_y(x, z) - 0.002, z, 0.0065 - abs(a) * 0.002))
    add(brows, tube_bm(pts, 8))
part(obj_from_bm('brows', brows, 'hair'), ['head'])
mouth = bmesh.new()
MZ = HEAD_Z - 0.072
pts = [mouth.verts.new((0, surf_y(0, MZ) - 0.0015, MZ + 0.004))]
ring = []
for i in range(17):
    a = math.pi * i / 16
    x = math.cos(a) * 0.034; z = MZ + 0.004 - math.sin(a) * 0.026
    ring.append(mouth.verts.new((x, surf_y(x, z) - 0.0015, z)))
for i in range(16): mouth.faces.new((pts[0], ring[i + 1], ring[i]))
bmesh.ops.recalc_face_normals(mouth, faces=mouth.faces)
part(obj_from_bm('mouth', mouth, 'mouth', smooth=False), ['head'])
tongue = bmesh.new(); c = tongue.verts.new((0, surf_y(0, MZ - 0.016) - 0.0025, MZ - 0.016)); tr = []
for i in range(14):
    a = 2 * math.pi * i / 14; x = math.cos(a) * 0.016; z = MZ - 0.016 + math.sin(a) * 0.007
    tr.append(tongue.verts.new((x, surf_y(x, z) - 0.0025, z)))
for i in range(14): tongue.faces.new((c, tr[i], tr[(i + 1) % 14]))
bmesh.ops.recalc_face_normals(tongue, faces=tongue.faces)
part(obj_from_bm('tongue', tongue, 'tongue', smooth=False), ['head'])
blush = bmesh.new()
for s in (-1, 1):
    x = 0.125 * s; z = HEAD_Z - 0.045
    add(blush, sphere_bm((x, surf_y(x, z) + 0.004, z), (0.03, 0.008, 0.018), 14, 8, Euler((0, 0, -0.55 * s))))
part(obj_from_bm('blush', blush, 'blush'), ['head'])

# ------------------------------------------------------------ Шаш
def hair_cap(bm):
    cap = sphere_bm((0, 0.012, HEAD_Z + 0.012), (R * 1.1, R * 1.08, R * 1.05), 32, 20)
    # маңдай мен бетті ашу: алдыңғы-төменгі жақтағы нүктелерді жою
    n = Vector((0, -0.62, -0.78)).normalized(); o = Vector((0, -R * 0.55, HEAD_Z + 0.06))
    bmesh.ops.delete(cap, geom=[v for v in cap.verts if (v.co - o).dot(n) > 0], context='VERTS')
    bmesh.ops.solidify(cap, geom=cap.faces[:], thickness=-0.025)   # тұйық көлем: voxel remesh үшін керек
    add(bm, cap)
    add(bm, sphere_bm((0, 0.05, HEAD_Z - 0.03), (R * 1.0, R * 0.85, R * 0.95), 24, 16))   # желке
boy = bmesh.new(); hair_cap(boy)
for i in range(6):   # бір жаққа қайырылған кекіл
    x = -0.12 + i * 0.048; z = HEAD_Z + 0.135 - abs(x + 0.02) * 0.35
    add(boy, sphere_bm((x, surf_y(x, z) + 0.012, z), (0.032, 0.022, 0.05), 14, 10, (Euler((0.5, 0.0, 0)).to_matrix() @ Euler((0, 0.6, 0)).to_matrix())))
for s in (-1, 1): add(boy, sphere_bm((s * R * 0.92, -0.03, HEAD_Z - 0.03), (0.022, 0.035, 0.05), 12, 8))
part(remeshed('hair_boy', boy, 'hair', voxel=0.004, ratio=0.07, smooth_iter=12), ['head'], 'boy')
girl = bmesh.new(); hair_cap(girl)
for s in (-1, 1):
    add(girl, sphere_bm((0.06 * s, surf_y(0.06 * s, HEAD_Z + 0.12) + 0.014, HEAD_Z + 0.12), (0.075, 0.03, 0.04), 14, 10, (Euler((0.45, 0, 0)).to_matrix() @ Euler((0, 0.38 * s, 0)).to_matrix())))
    add(girl, sphere_bm((s * R * 0.93, -0.06, HEAD_Z - 0.04), (0.025, 0.035, 0.075), 12, 8))
    # өрілген бұрым: кезектесіп ығысқан бунақтар
    for i in range(7):
        z = HEAD_Z - 0.08 - i * 0.05; x = s * (R * 0.95 + (i % 2) * 0.008); y = 0.08 - i * 0.012
        add(girl, sphere_bm((x, y, z), (0.032, 0.032, 0.036 - i * 0.002), 12, 8, Euler((0, (0.4 if i % 2 else -0.4) * s, 0))))
part(remeshed('hair_girl', girl, 'hair', voxel=0.004, ratio=0.07, smooth_iter=12), ['head', 'neck'], 'girl')
bows = bmesh.new(); coins = bmesh.new()
for s in (-1, 1):
    x = s * (R * 0.95); z = HEAD_Z - 0.08 - 7 * 0.05 + 0.005; y = 0.08 - 7 * 0.012
    for d in (-1, 1): add(bows, sphere_bm((x + d * 0.024, y, z), (0.024, 0.012, 0.016), 12, 8, Euler((0, d * 0.4, 0))))
    add(bows, sphere_bm((x, y, z), (0.012, 0.012, 0.012), 10, 8))
    add(coins, sphere_bm((x, y - 0.002, z - 0.035), (0.014, 0.005, 0.014), 14, 8))
part(obj_from_bm('bows', bows, 'red'), ['head', 'neck'], 'girl')
part(obj_from_bm('coins', coins, 'trim'), ['head', 'neck'], 'girl')

# ------------------------------------------------------------ Шапан, белбеу, жең
HEM = 0.30
coat = lathe_bm([(0.19, HEM), (0.178, HEM + 0.07), (0.15, HIP + 0.02), (0.138, HIP + 0.1), (0.142, HIP + 0.2), (0.135, SH - 0.06), (0.1, SH - 0.005), (0.055, SH + 0.025)], 36)
part(subdivided(obj_from_bm('coat', coat, 'coat')), ['hips', 'spine', 'chest', 'thigh.L', 'thigh.R'])
trim = bmesh.new()
add(trim, torus_bm(0.191, 0.011, (0, 0, HEM), 40, 8))
add(trim, tube_bm([(0, -0.15, HEM + 0.01, 0.009), (0, -0.142, HIP + 0.1, 0.009), (0, -0.142, HIP + 0.2, 0.009), (0, -0.12, SH - 0.04, 0.009)], 8))   # алдыңғы жиек
add(trim, lathe_bm([(0.062, SH + 0.0), (0.066, SH + 0.045), (0.062, SH + 0.05)], 24, close_top=False, uv=False))   # жаға
part(obj_from_bm('trim_body', trim, 'trim'), ['hips', 'spine', 'chest', 'neck', 'thigh.L', 'thigh.R'])
belt = torus_bm(0.141, 0.018, (0, 0, HIP + 0.115), 40, 8)
part(obj_from_bm('belt', belt, 'belt'), ['hips', 'spine'])
part(obj_from_bm('buckle', box_bm((0, -0.158, HIP + 0.115), (0.045, 0.014, 0.034)), 'trim', smooth=False), ['hips', 'spine'])
sh_bm = bmesh.new()
for s in (-1, 1): add(sh_bm, sphere_bm((s * 0.085, 0.0, SH - 0.04), (0.068, 0.062, 0.05), 18, 12))
part(obj_from_bm('shoulders', sh_bm, 'coat'), ['chest'])
SHO, ELB, WRI = {}, {}, {}
for s, side in ((1, 'L'), (-1, 'R')):
    SHO[side] = Vector((s * 0.115, 0.0, SH - 0.03)); ELB[side] = Vector((s * 0.175, 0.0, SH - 0.19)); WRI[side] = Vector((s * 0.19, -0.01, SH - 0.33))
    sl = tube_bm([(*SHO[side], 0.05), (*(SHO[side].lerp(ELB[side], 0.5)), 0.047), (*ELB[side], 0.045), (*(ELB[side].lerp(WRI[side], 0.5)), 0.048), (*WRI[side], 0.055)], 16, cap=True)
    part(obj_from_bm('sleeve.' + side, sl, 'coat'), ['upperarm.' + side, 'forearm.' + side, 'chest'])
    cuff = torus_bm(0.054, 0.012, tuple(WRI[side]), 24, 8, rot=Euler((0, 0, 0)))
    part(obj_from_bm('cuff.' + side, cuff, 'trim'), ['forearm.' + side])
    # қолғап тәрізді алақан + бас бармақ
    hb = sphere_bm(tuple(WRI[side] + Vector((s * 0.004, -0.004, -0.045))), (0.034, 0.03, 0.043), 16, 12)
    add(hb, sphere_bm(tuple(WRI[side] + Vector((-s * 0.02, -0.02, -0.03))), (0.014, 0.014, 0.022), 10, 8, Euler((0.3, 0, 0))))
    part(remeshed('hand.' + side, hb, 'skin', voxel=0.004, ratio=0.4, smooth_iter=2), ['hand.' + side])

# ------------------------------------------------------------ Шалбар мен етік
for s, side in ((1, 'L'), (-1, 'R')):
    x = s * LEG_X
    part(obj_from_bm('pants.' + side, tube_bm([(x, 0, HIP + 0.04, 0.058), (x, 0, HIP - 0.12, 0.054), (x, 0, 0.26, 0.05), (x, 0, 0.16, 0.048)], 14), 'pants'), ['thigh.' + side, 'shin.' + side, 'hips'])
    bt = tube_bm([(x, 0.0, 0.2, 0.052), (x, 0.0, 0.1, 0.05), (x, -0.005, 0.045, 0.05)], 14)
    add(bt, sphere_bm((x, -0.03, 0.035), (0.05, 0.075, 0.038), 16, 10))
    add(bt, cone_bm((x, -0.105, 0.05), 0.022, 0.004, 0.06, 10, Euler((-1.0, 0, 0))))   # қайқы ұшы
    part(remeshed('boot.' + side, bt, 'boot', voxel=0.005, ratio=0.18), ['shin.' + side, 'foot.' + side])
    part(obj_from_bm('boot_band.' + side, torus_bm(0.053, 0.008, (x, 0, 0.2), 20, 6), 'trim'), ['shin.' + side])

# ------------------------------------------------------------ Бас киімдер (әрқайсысы бөлек: сайт біреуін ғана көрсетеді)
HT = HEAD_Z + R * 0.8       # бас киімнің табаны
tilt = Euler((0.16, 0, 0))   # сәл артқа шалқайған
def hat_obj(name, bm, material, group):
    bmesh.ops.transform(bm, matrix=Matrix.Translation(Vector((0, 0.01, HT))) @ tilt.to_matrix().to_4x4() @ Matrix.Translation(Vector((0, 0, -HT))), verts=bm.verts)
    return part(obj_from_bm(name, bm, material), ['head'], group)
for kind in ('taqiya', 'uki'):
    side = lathe_bm([(0.158, HT - 0.012), (0.148, HT + 0.03), (0.138, HT + 0.085)], 36, close_top=False)
    hat_obj('hat_%s_band' % kind, side, 'hat_main', kind)
    top = lathe_bm([(0.136, HT + 0.084), (0.125, HT + 0.1), (0.09, HT + 0.112), (0.0, HT + 0.118)], 36, close_top=False, uv=False)
    hat_obj('hat_%s_top' % kind, top, 'hat_main', kind)
    deco = torus_bm(0.158, 0.008, (0, 0, HT - 0.01), 36, 6)
    add(deco, torus_bm(0.136, 0.006, (0, 0, HT + 0.085), 36, 6))
    for i in range(4):
        a = i * math.pi / 2 + math.pi / 4
        add(deco, sphere_bm((math.sin(a) * 0.065, math.cos(a) * 0.065, HT + 0.112), (0.032, 0.012, 0.006), 12, 6, Euler((0, 0, -a))))
    add(deco, sphere_bm((0, 0, HT + 0.12), (0.018, 0.018, 0.012), 12, 8))
    hat_obj('hat_%s_trim' % kind, deco, 'trim', kind)
    if kind == 'uki':
        pl = bmesh.new()
        for i in range(7):
            add(pl, sphere_bm(((i - 3) * 0.012, 0.012 + abs(i - 3) * 0.004, HT + 0.2), (0.012, 0.006, 0.085), 10, 8, Euler((0, (i - 3) * 0.2, 0))))
        add(pl, sphere_bm((0, 0.006, HT + 0.125), (0.022, 0.022, 0.02), 12, 8))
        hat_obj('hat_uki_plume', pl, 'feather', 'uki')
furb = torus_bm(0.15, 0.048, (0, 0, HT + 0.0), 36, 10)
for i in range(18):
    a = 2 * math.pi * i / 18
    add(furb, sphere_bm((math.sin(a) * 0.165, math.cos(a) * 0.165, HT + 0.01 + (i % 2) * 0.012), (0.034, 0.034, 0.034), 10, 8))
fur_o = remeshed('hat_borik_fur', furb, 'fur', voxel=0.006, ratio=0.15)
bmf = bmesh.new(); bmf.from_mesh(fur_o.data)
bmesh.ops.transform(bmf, matrix=Matrix.Translation(Vector((0, 0.01, HT))) @ tilt.to_matrix().to_4x4() @ Matrix.Translation(Vector((0, 0, -HT))), verts=bmf.verts)
bmf.to_mesh(fur_o.data); bmf.free(); part(fur_o, ['head'], 'borik')
crown = lathe_bm([(0.135, HT + 0.02), (0.138, HT + 0.07), (0.12, HT + 0.14), (0.07, HT + 0.185), (0.0, HT + 0.2)], 36, close_top=False)
hat_obj('hat_borik_crown', crown, 'hat_main', 'borik')
st = bmesh.new()
for r in (0, math.pi / 2):
    pts = []
    for i in range(13):
        a = -math.pi / 2 + math.pi * i / 12
        zz = HT + 0.02 + 0.18 * (1 - (abs(a) / (math.pi / 2)) ** 2) ** 0.5
        pts.append((math.sin(a) * 0.137 * math.cos(r), math.sin(a) * 0.137 * math.sin(r), zz, 0.005))
    add(st, tube_bm(pts, 6))
add(st, sphere_bm((0, 0, HT + 0.205), (0.02, 0.02, 0.02), 12, 8))
add(st, cone_bm((0, 0, HT + 0.235), 0.014, 0.0, 0.04, 8))
hat_obj('hat_borik_trim', st, 'trim', 'borik')
kal = lathe_bm([(0.155, HT - 0.015), (0.158, HT + 0.04), (0.135, HT + 0.17), (0.085, HT + 0.27), (0.03, HT + 0.31), (0.0, HT + 0.315)], 36, close_top=False, uv=False)
hat_obj('hat_kalpak_felt', kal, 'felt', 'kalpak')
brim = bmesh.new()
gap = 0.45
for half in (0, 1):   # алдында ашық екі қанат (кері бүгілген қара жиек)
    rings = []
    for k, (r, z) in enumerate([(0.152, HT - 0.012), (0.19, HT + 0.06)]):
        rr = []
        for i in range(13):
            a = (gap / 2 + (2 * math.pi - gap) / 2 * i / 12) * (1 if half else -1)
            rr.append(brim.verts.new((math.sin(a) * r, -math.cos(a) * r, z)))
        rings.append(rr)
    for i in range(12): brim.faces.new((rings[0][i], rings[0][i + 1], rings[1][i + 1], rings[1][i]))
bmesh.ops.solidify(brim, geom=brim.faces[:], thickness=0.008)
bmesh.ops.recalc_face_normals(brim, faces=brim.faces)
hat_obj('hat_kalpak_brim', brim, 'black', 'kalpak')
hat_obj('hat_kalpak_top', sphere_bm((0, 0, HT + 0.318), (0.02, 0.02, 0.016), 12, 8), 'black', 'kalpak')

# ------------------------------------------------------------ Қаңқа
arm = bpy.data.armatures.new('rig'); rig = bpy.data.objects.new('rig', arm); scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig; rig.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
B = {}
def bone(name, head, tail, parent=None, connect=False):
    b = arm.edit_bones.new(name); b.head = Vector(head); b.tail = Vector(tail); b.roll = 0
    if parent: b.parent = B[parent]; b.use_connect = connect
    B[name] = b; return b
bone('root', (0, 0, 0), (0, 0.12, 0))
bone('hips', (0, 0, HIP - 0.02), (0, 0, HIP + 0.1), 'root')
bone('spine', (0, 0, HIP + 0.1), (0, 0, HIP + 0.22), 'hips', True)
bone('chest', (0, 0, HIP + 0.22), (0, 0, SH), 'spine', True)
bone('neck', (0, 0.005, SH), (0, 0.008, HEAD_Z - 0.1), 'chest', True)
bone('head', (0, 0.008, HEAD_Z - 0.1), (0, 0.008, HEAD_Z + 0.2), 'neck', True)
bone('eyes', (0, -0.1, EYE_Z), (0, -0.1, EYE_Z + 0.05), 'head')
for s, side in ((1, 'L'), (-1, 'R')):
    bone('upperarm.' + side, SHO[side], ELB[side], 'chest')
    bone('forearm.' + side, ELB[side], WRI[side], 'upperarm.' + side, True)
    bone('hand.' + side, WRI[side], WRI[side] + Vector((0, -0.005, -0.08)), 'forearm.' + side, True)
    bone('thigh.' + side, (s * LEG_X, 0, HIP), (s * LEG_X, 0, 0.27), 'hips')
    bone('shin.' + side, (s * LEG_X, 0, 0.27), (s * LEG_X, 0, 0.06), 'thigh.' + side, True)
    bone('foot.' + side, (s * LEG_X, 0, 0.06), (s * LEG_X, -0.1, 0.02), 'shin.' + side, True)
SEG = {n: (b.head.copy(), b.tail.copy()) for n, b in arm.edit_bones.items()}
bpy.ops.object.mode_set(mode='OBJECT')

# Жеңілдету: телефонда бір ауылда 40-50 бала көрінеді, сондықтан әр бөлікке үшбұрыш шегі қойылады
CAP = {'hair_boy': 1500, 'hair_girl': 1800, 'skin_head': 1300, 'coat': 1100, 'hat_borik_fur': 600}
def tris_of(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)
for o, _, _ in PARTS:
    cap = CAP.get(o.name, 360); n = tris_of(o)
    if n > cap:
        md = o.modifiers.new('slim', 'DECIMATE'); md.ratio = cap / n
        dg = bpy.context.evaluated_depsgraph_get()
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
        old = o.data; o.modifiers.clear(); o.data = me; bpy.data.meshes.remove(old)
        for f in me.polygons: f.use_smooth = True

# Салмақ: әр бөлік тек өзіне рұқсат етілген сүйектерге, қашықтыққа қарай жұмсақ бөлінеді
def seg_dist(p, a, b):
    ab = b - a; t = max(0, min(1, (p - a).dot(ab) / ab.length_squared)); return (p - (a + ab * t)).length
for o, bones, grp in PARTS:
    o.parent = rig
    md = o.modifiers.new('rig', 'ARMATURE'); md.object = rig
    vgs = {n: o.vertex_groups.new(name=n) for n in bones}
    for v in o.data.vertices:
        p = v.co
        ws = []
        for n in bones:
            d = seg_dist(p, *SEG[n])
            if n.startswith('thigh'): d += 1.0 if p.z > HIP - 0.04 else 0.05   # шапан етегі ғана санға сәл ереді
            ws.append((n, 1 / (d + 0.012) ** 4))
        ws.sort(key=lambda t: -t[1]); ws = ws[:3]; tot = sum(w for _, w in ws)
        for n, w in ws:
            if w / tot > 0.02: vgs[n].add([v.index], w / tot, 'REPLACE')

# ------------------------------------------------------------ Қимылдар
pb = rig.pose.bones
for p in pb: p.rotation_mode = 'XYZ'
def pose(frame, rots, locs=None):
    for p in pb:
        p.rotation_euler = Euler([math.radians(a) for a in rots.get(p.name, (0, 0, 0))])
        p.location = Vector(locs.get(p.name, (0, 0, 0))) if locs else Vector((0, 0, 0))
        p.keyframe_insert('rotation_euler', frame=frame); p.keyframe_insert('location', frame=frame)
def action(name, keys):
    act = bpy.data.actions.new(name); act.use_fake_user = True
    rig.animation_data_create(); rig.animation_data.action = act
    for f, rots, *locs in keys: pose(f, rots, locs[0] if locs else None)
    tr = rig.animation_data.nla_tracks.new(); tr.name = name
    tr.strips.new(name, 1, act); rig.animation_data.action = None
    return act
A_DOWN = {'upperarm.L': (0, 0, -8), 'upperarm.R': (0, 0, 8)}
def merge(*ds):
    out = {}
    for d in ds: out.update(d)
    return out
# Демалып тұру: ақырын тыныс алу, сәл тербелу
action('idle', [(1, merge(A_DOWN, {'spine': (0, 0, 0), 'head': (0, 0, 0)})),
                (25, merge(A_DOWN, {'spine': (2, 0, 0), 'chest': (1.5, 0, 0), 'head': (-2, 0, 3), 'upperarm.L': (0, 0, -5), 'upperarm.R': (0, 0, 5)})),
                (49, merge(A_DOWN, {'spine': (0, 0, 0), 'head': (0, 0, 0)}))])
# Жүру
def walk(ph):
    s = math.sin(ph)
    return ({'thigh.L': (-28 * s, 0, 0), 'thigh.R': (28 * s, 0, 0), 'shin.L': (max(0, 35 * s), 0, 0), 'shin.R': (max(0, -35 * s), 0, 0),
             'upperarm.L': (24 * s, 0, -6), 'upperarm.R': (-24 * s, 0, 6), 'forearm.L': (-15, 0, 0), 'forearm.R': (-15, 0, 0),
             'spine': (4, 0, 5 * s), 'head': (-3, 0, -4 * s)}, {'hips': (0, 0, -0.012 * abs(math.cos(ph)))})
action('walk', [(1 + i * 6, *walk(i * math.pi / 2)) for i in range(5)])
# Малдас құрып отыру
SIT = merge({'thigh.L': (-80, 80, -45), 'thigh.R': (-80, -80, 45), 'shin.L': (120, 0, 0), 'shin.R': (120, 0, 0),
             'upperarm.L': (-25, 0, -10), 'upperarm.R': (-25, 0, 10), 'forearm.L': (-50, 0, 10), 'forearm.R': (-50, 0, -10), 'spine': (4, 0, 0)})
SIT_LOC = {'hips': (0, 0, -(HIP - 0.13))}
action('sit', [(1, SIT, SIT_LOC), (25, merge(SIT, {'head': (-3, 0, 4), 'chest': (2, 0, 0)}), SIT_LOC), (49, SIT, SIT_LOC)])
# Қол бұлғау
WAVE = lambda k: merge(A_DOWN, {'upperarm.R': (0, 0, 135), 'forearm.R': (0, 0, -30 + 35 * k), 'hand.R': (0, 0, -10 * k), 'head': (0, 0, 6)})
action('wave', [(1, A_DOWN), (7, WAVE(0)), (13, WAVE(1)), (19, WAVE(-0.2)), (25, WAVE(1)), (31, WAVE(0)), (37, A_DOWN)])
# Қуану: секіріп, екі қолын көтереді
UP = {'upperarm.L': (0, 0, -130), 'upperarm.R': (0, 0, 130), 'forearm.L': (0, 0, 20), 'forearm.R': (0, 0, -20), 'head': (-10, 0, 0)}
action('cheer', [(1, A_DOWN), (6, merge(UP, {'thigh.L': (-20, 0, 0), 'thigh.R': (-20, 0, 0), 'shin.L': (40, 0, 0), 'shin.R': (40, 0, 0)}), {'hips': (0, 0, -0.04)}),
                 (12, UP, {'root': (0, 0, 0.12)}), (18, merge(UP, {'thigh.L': (-15, 0, 0), 'thigh.R': (-15, 0, 0), 'shin.L': (30, 0, 0), 'shin.R': (30, 0, 0)}), {'hips': (0, 0, -0.03)}),
                 (26, A_DOWN)])
# Атқа міну: аяғы екі жаққа, қолы тізгінде
RIDE = {'thigh.L': (-70, 0, -30), 'thigh.R': (-70, 0, 30), 'shin.L': (80, 0, 0), 'shin.R': (80, 0, 0),
        'upperarm.L': (-40, 0, -5), 'upperarm.R': (-40, 0, 5), 'forearm.L': (-45, 0, 20), 'forearm.R': (-45, 0, -20), 'spine': (10, 0, 0), 'head': (-8, 0, 0)}
action('ride', [(1, RIDE), (7, merge(RIDE, {'spine': (14, 0, 0)}), {'hips': (0, 0, 0.02)}), (13, RIDE)])
# Арқан тарту: шалқайып, қолы алға созылған
PULL = lambda k: {'upperarm.L': (-75, 0, 8), 'upperarm.R': (-75, 0, -8), 'forearm.L': (-10, 0, 0), 'forearm.R': (-10, 0, 0),
                  'spine': (-12 - 6 * k, 0, 0), 'thigh.L': (-25, 0, 0), 'thigh.R': (15, 0, 0), 'shin.L': (25, 0, 0), 'head': (8, 0, 0)}
action('pull', [(1, PULL(0)), (7, PULL(1), {'hips': (0, 0.03, -0.02)}), (13, PULL(0))])
# Лақтыру (асық, тас)
action('throw', [(1, A_DOWN), (8, merge(A_DOWN, {'upperarm.R': (60, 0, 20), 'forearm.R': (-40, 0, 0), 'spine': (0, 0, -15)})),
                 (13, merge(A_DOWN, {'upperarm.R': (-110, 0, 10), 'forearm.R': (-10, 0, 0), 'spine': (8, 0, 10)})), (24, A_DOWN)])
for p in pb: p.rotation_euler = Euler((0, 0, 0)); p.location = Vector((0, 0, 0))

# ------------------------------------------------------------ Экспорт
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_apply=False, export_animations=True,
                          export_animation_mode='NLA_TRACKS', export_skins=True, export_morph=False, export_materials='EXPORT',
                          export_extras=True, export_texcoords=True, export_normals=True)
tri = lambda o: sum(len(p.vertices) - 2 for p in o.data.polygons)
for o, _, g in sorted(PARTS, key=lambda t: -tri(t[0]))[:12]: print('  ', o.name, g, tri(o))
tris = sum(tri(o) for o, _, _ in PARTS)
print('OK', OUT, 'parts', len(PARTS), 'triangles', tris)
