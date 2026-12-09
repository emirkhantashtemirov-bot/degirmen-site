# Superhero: С‚РµР»Р° MakeHuman (MPFB, CC0) РґР»СЏ РјСѓР¶С‡РёРЅС‹ Рё Р¶РµРЅС‰РёРЅС‹ -> OBJ + РіСЂСѓРїРїС‹ РІРµСЂС€РёРЅ (JSON).
# Р СѓРєРё РѕРїСѓСЃРєР°РµРј Р±Р»РёР¶Рµ Рє С‚РµР»Сѓ (РєР°Рє Сѓ РїСЂРµР¶РЅРµР№ РјРѕРґРµР»Рё), С‡С‚РѕР±С‹ СЂР°Р·РјРµС‚РєР° РјС‹С€С† СЃРѕРІРїР°Р»Р°.
# Р—Р°РїСѓСЃРє: blender.exe -b -P mh_export.py -- <out_dir> [СѓРіРѕР»_СЂСѓРє_РіСЂР°РґСѓСЃС‹]
import bpy, sys, json, os, importlib, math, addon_utils
from mathutils import Matrix, Vector
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
out = args[0] if args else os.path.dirname(__file__)
ARM = float(args[1]) if len(args) > 1 else 25.0
addon_utils.enable('bl_ext.user_default.mpfb', default_set=True)
base = 'bl_ext.user_default.mpfb'
HumanService = importlib.import_module(base + '.services.humanservice').HumanService
TS = importlib.import_module(base + '.services.targetservice').TargetService

PRESETS = {
    'male': dict(gender=1.0, age=0.5, muscle=1.0, weight=0.36, height=0.55, proportions=1.0, cupsize=0.5, firmness=0.5),
    'female': dict(gender=0.0, age=0.5, muscle=0.78, weight=0.4, height=0.5, proportions=1.0, cupsize=0.0, firmness=0.35),
    # телосложение: полнее и худее (для плавной смены фигуры по % жира и весу)
    'male_fat': dict(gender=1.0, age=0.5, muscle=0.7, weight=0.95, height=0.55, proportions=1.0, cupsize=0.5, firmness=0.5),
    'male_slim': dict(gender=1.0, age=0.5, muscle=0.55, weight=0.08, height=0.55, proportions=1.0, cupsize=0.5, firmness=0.5),
    'female_fat': dict(gender=0.0, age=0.5, muscle=0.55, weight=0.95, height=0.5, proportions=1.0, cupsize=0.0, firmness=0.35),
    'female_slim': dict(gender=0.0, age=0.5, muscle=0.45, weight=0.08, height=0.5, proportions=1.0, cupsize=0.0, firmness=0.35),
}
for key, P in PRESETS.items():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
    macro = TS.get_default_macro_info_dict()
    for k, v in P.items(): macro[k] = v
    bm = HumanService.create_human(mask_helpers=True, detailed_helpers=False, extra_vertex_groups=True, feet_on_ground=True, scale=0.1, macro_detail_dict=macro)
    rig = HumanService.add_builtin_rig(bm, 'default', import_weights=True)
    if rig is None: rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    bpy.context.view_layer.update()
    piv = {}
    for side in ('L', 'R'):
        pb = rig.pose.bones['upperarm01.' + side]; h = rig.matrix_world @ pb.head; piv[side] = [h.x, h.z, -h.y]
    W3 = rig.matrix_world.to_3x3()
    for side, sg in (('L', 1), ('R', -1)):
        pb = rig.pose.bones['upperarm01.' + side]; pb.rotation_mode = 'QUATERNION'
        Rw = Matrix.Rotation(math.radians(ARM * sg), 3, 'Y')
        Ra = W3.inverted() @ Rw @ W3
        B = pb.bone.matrix_local.to_3x3()
        pb.rotation_quaternion = (B.inverted() @ Ra @ B).to_quaternion()
    bpy.context.view_layer.update()
    ARMB = ('upperarm', 'lowerarm', 'wrist', 'finger', 'metacarpal')
    sub = bm.modifiers.new('sub', 'SUBSURF'); sub.levels = 1; sub.render_levels = 1
    print('MODS', [m.type for m in bm.modifiers])
    dg = bpy.context.evaluated_depsgraph_get()
    ev = bm.evaluated_get(dg)
    me = ev.to_mesh()
    names = {g.index: g.name for g in bm.vertex_groups}
    with open(os.path.join(out, f'mh_{key}.obj'), 'w') as f:
        for v in me.vertices: f.write('v %.5f %.5f %.5f\n' % (v.co.x, v.co.z, -v.co.y))   # Z-up -> Y-up
        for p in me.polygons: f.write('f ' + ' '.join(str(i + 1) for i in p.vertices) + '\n')
    groups = {}
    for v in me.vertices:
        for g in v.groups:
            n = names.get(g.group, '')
            if g.weight > 0.5 and n in ('ears', 'fingernails', 'lips', 'nipple', 'nippleTip', 'scalp', 'toenails', 'Left', 'Right', 'Mid'): groups.setdefault(n, []).append(v.index)
    # РіР»Р°РІРЅС‹Рµ РєРѕСЃС‚Рё РґР»СЏ СЂР°Р·РјРµС‚РєРё: РєР°РєРѕР№ РєРѕСЃС‚Рё Р±РѕР»СЊС€Рµ РІСЃРµРіРѕ РїСЂРёРЅР°РґР»РµР¶РёС‚ РІРµСЂС€РёРЅР°
    bonew = {}
    for v in me.vertices:
        best = max(((g.weight, names.get(g.group, '')) for g in v.groups if names.get(g.group, '') in rig.data.bones), default=(0, ''))
        bonew[v.index] = best[1]
    armw = []
    for v in me.vertices:
        wl = sum(g.weight for g in v.groups if names.get(g.group, '').startswith(ARMB) and names.get(g.group, '').endswith('.L'))
        wr = sum(g.weight for g in v.groups if names.get(g.group, '').startswith(ARMB) and names.get(g.group, '').endswith('.R'))
        armw.append([round(wl, 3), round(wr, 3)])
    if '_' not in key: json.dump({'groups': groups, 'piv': piv, 'armw': armw, 'bone': [bonew[i] for i in range(len(me.vertices))]}, open(os.path.join(out, f'mh_{key}_groups.json'), 'w'))
    print('EXPORT', key, len(me.vertices), 'xmax %.3f' % max(v.co.x for v in me.vertices), 'zmax %.3f' % max(v.co.z for v in me.vertices))
    ev.to_mesh_clear()
print('DONE')







