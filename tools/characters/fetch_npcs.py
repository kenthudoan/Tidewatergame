#!/usr/bin/env python3
"""Fetch Rocketbox avatar + animation FBX files for the Tidewater NPCs.

Usage: python fetch_npcs.py <workdir>
Downloads into <workdir> preserving the repo paths the converter expects:
  Assets/Avatars/<cat>/<Name>/Export/<Name>.fbx
  Assets/Avatars/<cat>/<Name>/Textures/*.tga
  Assets/Animations/all_animations_max_motextr_static/<g>_<clip>.max.fbx
  Assets/Animations/all_animations_max_motextr_xy/<g>_<clip>.max.fbx

Texture names are scraped out of the avatar FBX binary (the contents API is
rate-limited), then each is tried under the avatar's Textures/ folder.
"""
import json
import os
import re
import sys
import urllib.request

REPO = 'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/'

# (category, avatar dir, gender prefix for clips, output name)
AVATARS = [
    ('Adults', 'Male_Adult_01', 'm', 'npc_mateo'),
    ('Adults', 'Female_Adult_01', 'f', 'npc_elena'),
    ('Professions', 'Sports_Male_01', 'm', 'npc_tomas'),
    ('Adults', 'Female_Adult_02', 'f', 'npc_clara'),
    ('Professions', 'Delivery_Male_01', 'm', 'npc_rafi'),
    ('Adults', 'Female_Adult_03', 'f', 'npc_sora'),
    ('Adults', 'Male_Adult_12', 'm', 'npc_bram'),
    ('Adults', 'Female_Adult_05', 'f', 'npc_nadia'),
    ('Professions', 'Gardener_Male_01', 'm', 'npc_lukas'),
    ('Adults', 'Female_Adult_06', 'f', 'npc_maya'),
    ('Professions', 'Chef_Female_01', 'f', 'npc_sori'),
    ('Adults', 'Female_Adult_07', 'f', 'npc_rosa'),
]

CLIPS = [
    ('all_animations_max_motextr_static', 'idle_neutral_01'),
    ('all_animations_max_motextr_static', 'idle_breathe_01'),
    ('all_animations_max_motextr_static', 'idle_look_around_01'),
    ('all_animations_max_motextr_static', 'gestic_talk_neutral_01'),
    ('all_animations_max_motextr_static', 'gestic_talk_relaxed_01'),
    ('all_animations_max_motextr_static', 'wave_01'),
    ('all_animations_max_motextr_static', 'gestic_shrug_01'),
    ('all_animations_max_motextr_static', 'sit_chair_idle_neutral_01'),
    ('all_animations_max_motextr_xy', 'walk_neutral_01'),
]

TEX_RE = re.compile(rb'[A-Za-z0-9_\-]+\.(?:tga|png|jpg|jpeg|tif)', re.I)


def fetch(rel, dest):
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    if os.path.exists(dest) and os.path.getsize(dest) > 0:
        return 'skip'
    url = REPO + urllib.request.quote(rel, safe='/')
    req = urllib.request.Request(url, headers={'User-Agent': 'tidewater-build'})
    with urllib.request.urlopen(req) as r, open(dest, 'wb') as f:
        f.write(r.read())
    return 'ok'


def main():
    work = sys.argv[1] if len(sys.argv) > 1 else 'rocketbox'
    os.makedirs(work, exist_ok=True)
    os.chdir(work)

    # animation FBX files (shared by every avatar of the same gender)
    anim_files = []
    for gender in ('m', 'f'):
        for folder, clip in CLIPS:
            anim_files.append(f'Assets/Animations/{folder}/{gender}_{clip}.max.fbx')
    for rel in anim_files:
        try:
            print(fetch(rel, rel), rel, flush=True)
        except Exception as e:
            print('FAIL', rel, e, flush=True)

    # avatars: FBX first, then scrape texture names out of it and fetch those
    for cat, name, gender, out in AVATARS:
        base = f'Assets/Avatars/{cat}/{name}'
        fbx_rel = f'{base}/Export/{name}.fbx'
        fbx_path = fbx_rel.replace('/', os.sep)
        try:
            print(fetch(fbx_rel, fbx_path), fbx_rel, flush=True)
        except Exception as e:
            print('FAIL', name, 'fbx', e, flush=True)
            continue
        try:
            with open(fbx_path, 'rb') as fh:
                blob = fh.read()
            texes = sorted({ m.group(0).decode() for m in TEX_RE.finditer(blob) })
        except Exception as e:
            print('FAIL', name, 'tex-scan', e, flush=True)
            continue
        for t in texes:
            rel = f'{base}/Textures/{t}'
            try:
                print(fetch(rel, rel), flush=True)
            except Exception as e:
                print('FAIL', rel, e, flush=True)

    with open('avatars.json', 'w') as f:
        json.dump([{'cat': c, 'name': n, 'gender': g, 'out': o} for c, n, g, o in AVATARS], f, indent=1)
    print('done ->', os.path.abspath(work))


if __name__ == '__main__':
    main()
