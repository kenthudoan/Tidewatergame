#!/usr/bin/env python3
"""Convert one Rocketbox avatar + its gender's animation set into a single GLB.

Run inside Blender:
  blender -b --python convert_npcs.py -- <workdir> <out.glb> <cat> <AvatarName> <gender> <outname>

- imports Assets/Avatars/<cat>/<AvatarName>/Export/<AvatarName>.fbx
- relinks its .tga textures from ../Textures (FBX paths don't resolve),
  downscales them to <=1024px for web delivery
- imports the four shared clips for <gender> (idle/walk/wave/sit) and bakes
  each onto the avatar's Bip01 armature as an NLA track
- exports <out.glb> with one glTF animation per track
"""
import bpy
import os
import sys
import json
import struct

argv = sys.argv[sys.argv.index('--') + 1:]
WORK, OUT, CAT, AV, GENDER, OUTNAME = argv[:6]

# track name = the Rocketbox clip name the game already expects
CLIPS = [
    ('idle_neutral_01',              f'Assets/Animations/all_animations_max_motextr_static/{GENDER}_idle_neutral_01.max.fbx'),
    ('walk_neutral_01',              f'Assets/Animations/all_animations_max_motextr_xy/{GENDER}_walk_neutral_01.max.fbx'),
    ('wave_01',                      f'Assets/Animations/all_animations_max_motextr_static/{GENDER}_wave_01.max.fbx'),
    ('sit_chair_idle_neutral_01',    f'Assets/Animations/all_animations_max_motextr_static/{GENDER}_sit_chair_idle_neutral_01.max.fbx'),
    ('gestic_talk_relaxed_01',       f'Assets/Animations/all_animations_max_motextr_static/{GENDER}_gestic_talk_relaxed_01.max.fbx'),
]

MAX_TEX = 1024


def log(*a):
    print('[convert]', *a, flush=True)


def fbx_path(rel):
    return os.path.join(WORK, rel.replace('/', os.sep))


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def import_fbx(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=path, automatic_bone_orientation=False)
    return [o for o in bpy.data.objects if o not in before]


def delete_objects(objs):
    for o in objs:
        try:
            bpy.data.objects.remove(o, do_unlink=True)
        except Exception:
            pass


def find_armature(objs):
    for o in objs:
        if o.type == 'ARMATURE':
            return o
    return None


def relink_textures(avatar_objs, texdir):
    """Match each material's image nodes to <prefix>_<part>_<kind>.tga files."""
    # material name like 'm002_body' / 'f001_head' -> prefix m002, part body
    for mat in bpy.data.materials:
        if not mat.node_tree:
            continue
        name = mat.name.lower()
        # strip trailing .001 etc.
        base = name.split('.')[0]
        if '_' not in base:
            continue
        prefix, part = base.rsplit('_', 1)
        if part not in ('body', 'head', 'opacity', 'teeth', 'eyes'):
            continue
        for node in mat.node_tree.nodes:
            if node.type != 'TEX_IMAGE':
                continue
            img = node.image
            if img is None:
                continue
            # decide kind by what the image feeds: Base Color -> color,
            # Normal Map -> normal, anything else (roughness/specular) -> specular
            kind = 'specular'
            for link in node.outputs['Color'].links:
                dst = link.to_node
                if dst.type == 'NORMAL_MAP':
                    kind = 'normal'
                elif dst.type == 'BSDF_PRINCIPLED' and link.to_socket.name == 'Base Color':
                    kind = 'color'
            fn = f'{prefix}_{part}_{kind}.tga'
            fp = os.path.join(texdir, fn)
            if not os.path.exists(fp):
                # Rocketbox professions use a variant suffix, e.g. material
                # 'f110_a_head' ships as 'f110_head_color_a.tga'
                alt = f'{prefix.replace("_a", "")}_{part}_{kind}_a.tga'
                fp2 = os.path.join(texdir, alt)
                if os.path.exists(fp2):
                    fp = fp2
                else:
                    log('missing tex', fp)
                    continue
            try:
                new = bpy.data.images.load(fp, check_existing=False)
                if max(new.size) > MAX_TEX:
                    new.scale(MAX_TEX, MAX_TEX)
                node.image = new
            except Exception as e:
                log('tex load fail', fp, e)


def main():
    reset()
    bpy.context.scene.render.fps = 30
    motion = {}
    avatar_fbx = fbx_path(f'Assets/Avatars/{CAT}/{AV}/Export/{AV}.fbx')
    texdir = fbx_path(f'Assets/Avatars/{CAT}/{AV}/Textures')
    log('import avatar', avatar_fbx)
    aobjs = import_fbx(avatar_fbx)
    arm = find_armature(aobjs)
    if arm is None:
        log('FATAL no armature')
        return
    arm.name = 'Armature'
    arm.animation_data_clear()
    # drop helper empties (footsteps etc.)
    delete_objects([o for o in aobjs if o is not arm and o.type != 'MESH'])

    log('relink textures from', texdir)
    relink_textures(aobjs, texdir)

    # bake each shared clip onto the avatar armature as an NLA track
    for clip, rel in CLIPS:
        apath = fbx_path(rel)
        if not os.path.exists(apath):
            log('missing clip', apath)
            continue
        before = set(bpy.data.objects)
        try:
            bpy.ops.import_scene.fbx(filepath=apath, automatic_bone_orientation=False)
        except Exception as e:
            log('clip import fail', clip, e)
            continue
        newobjs = [o for o in bpy.data.objects if o not in before]
        a2 = find_armature(newobjs)
        ad2 = a2.animation_data if a2 else None
        act = ad2.action if ad2 else None
        if not act:
            delete_objects(newobjs)
            raise RuntimeError('No source action for ' + clip)
        scene = bpy.context.scene
        f0, f1 = (int(v) for v in act.frame_range)
        source_pelvis = a2.pose.bones.get('Bip01 Pelvis')
        if source_pelvis is None:
            raise RuntimeError('Missing source pelvis: ' + clip)

        # Record authored stride before removing horizontal motion (Blender Z is up).
        scene.frame_set(f0)
        start_pos = (a2.matrix_world @ source_pelvis.matrix).translation.copy()
        scene.frame_set(f1)
        end_pos = (a2.matrix_world @ source_pelvis.matrix).translation.copy()
        moving = clip.startswith(('walk_', 'run_'))
        if moving:
            distance = ((end_pos.x-start_pos.x)**2 + (end_pos.y-start_pos.y)**2)**0.5
            duration = (f1-f0)/scene.render.fps
            if duration <= 0 or distance <= 0.01:
                raise RuntimeError('No usable locomotion trajectory: ' + clip)
            motion[clip] = {'inPlace': True, 'speed': distance/duration,
                            'sourceDistance': distance, 'sourceDuration': duration}
        scene.frame_set(f0)

        # Reuse convert.py's world-space retargeting, not a raw Action assignment.
        ad = arm.animation_data or arm.animation_data_create()
        ad.action = None
        for track in ad.nla_tracks:
            track.mute = True
        for pb in arm.pose.bones:
            pb.matrix_basis.identity()
            if pb.name not in a2.pose.bones:
                continue
            c = pb.constraints.new('COPY_ROTATION')
            c.target, c.subtarget = a2, pb.name
            c.owner_space = c.target_space = 'WORLD'
            if pb.name == 'Bip01 Pelvis':
                c = pb.constraints.new('COPY_LOCATION')
                c.target, c.subtarget = a2, pb.name
                c.owner_space = c.target_space = 'WORLD'
                if moving:
                    c.use_x = False
                    c.use_y = False
        bpy.ops.object.select_all(action='DESELECT')
        arm.select_set(True)
        bpy.context.view_layer.objects.active = arm
        bpy.ops.object.mode_set(mode='POSE')
        bpy.ops.pose.select_all(action='SELECT')
        bpy.ops.nla.bake(frame_start=f0, frame_end=f1, only_selected=True,
                        visual_keying=True, clear_constraints=True,
                        use_current_action=False, bake_types={'POSE'})
        bpy.ops.object.mode_set(mode='OBJECT')
        baked = arm.animation_data.action
        if baked is None:
            raise RuntimeError('Retarget bake failed: ' + clip)
        baked.name = clip
        baked.use_fake_user = True
        arm.animation_data.action = None
        track = arm.animation_data.nla_tracks.new()
        track.name = clip
        strip = track.strips.new(clip, f0, baked)
        if hasattr(strip, 'action_slot') and baked.slots:
            strip.action_slot = baked.slots[0]
        track.mute = True
        delete_objects(newobjs)
        log('world-space baked', clip, f0, f1)

    # make sure the rest pose is what gets exported for the bind pose
    for pb in arm.pose.bones:
        pb.rotation_mode = 'QUATERNION'

    # select only avatar objects for export
    bpy.ops.object.select_all(action='DESELECT')
    for o in list(bpy.data.objects):
        o.select_set(o.type in ('ARMATURE', 'MESH'))

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    log('export', OUT)
    bpy.ops.export_scene.gltf(
        filepath=OUT,
        export_format='GLB',
        export_animation_mode='NLA_TRACKS',
        export_animations=True,
        export_force_sampling=True,
        export_skins=True,
        export_yup=True,
        export_apply=False,
        export_image_format='AUTO',
        export_materials='EXPORT',
    )
    # Stamp version and stride metadata into the exported JSON chunk. Future assets
    # bypass the legacy runtime correction and retain exact movement calibration.
    with open(OUT, 'rb') as fh:
        raw = fh.read()
    chunk_len, chunk_type = struct.unpack_from('<II', raw, 12)
    if chunk_type != 0x4E4F534A:
        raise RuntimeError('Exporter produced unexpected GLB layout')
    doc = json.loads(raw[20:20+chunk_len])
    doc.setdefault('asset', {}).setdefault('extras', {})['tidewaterMotionVersion'] = 2
    for animation in doc.get('animations', []):
        data = motion.get(animation.get('name'))
        if data:
            animation.setdefault('extras', {})['tidewaterMotion'] = data
    encoded = json.dumps(doc, separators=(',', ':'), ensure_ascii=False).encode('utf-8')
    encoded += b' ' * ((-len(encoded)) % 4)
    tail = raw[20+chunk_len:]
    total = 20 + len(encoded) + len(tail)
    with open(OUT, 'wb') as fh:
        fh.write(struct.pack('<III', 0x46546C67, 2, total))
        fh.write(struct.pack('<II', len(encoded), 0x4E4F534A))
        fh.write(encoded)
        fh.write(tail)
    log('done, retarget version 2')


main()
