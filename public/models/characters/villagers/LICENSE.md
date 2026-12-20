# Villager character models

NPC models used for the walking villagers and shopkeepers in Tidewater.

## Source

All `npc_*.glb` files are converted from **Microsoft Rocketbox** avatars
(<https://github.com/microsoft/Microsoft-Rocketbox>) — realistic scanned humans
sharing one Bip01 skeleton, so every file carries the same clip set:
`idle_neutral_01`, `walk_neutral_01`, `wave_01`, `sit_chair_idle_neutral_01`,
`gestic_talk_relaxed_01`.

Conversion pipeline (Blender headless): `tools/characters/fetch_npcs.py`
downloads the FBX assets, `tools/characters/convert_npcs.py` relinks the
textures, bakes the shared animation set onto each avatar's armature and
exports a single GLB per character.

| File | Rocketbox avatar |
| --- | --- |
| `npc_mateo.glb` | Adults / Male_Adult_01 |
| `npc_elena.glb` | Adults / Female_Adult_01 |
| `npc_tomas.glb` | Professions / Sports_Male_01 |
| `npc_clara.glb` | Adults / Female_Adult_02 |
| `npc_rafi.glb` | Professions / Delivery_Male_01 |
| `npc_sora.glb` | Adults / Female_Adult_03 |
| `npc_bram.glb` | Adults / Male_Adult_12 |
| `npc_nadia.glb` | Adults / Female_Adult_05 |
| `npc_lukas.glb` | Professions / Gardener_Male_01 |
| `npc_maya.glb` | Adults / Female_Adult_06 |
| `npc_sari.glb` | Professions / Chef_Female_01 |
| `npc_rosa.glb` | Adults / Female_Adult_07 |
| `npc_rian.glb` | Adults / Female_Adult_08 |

`skeleton.glb`, `sharky.glb` and `mako.glb` are unrelated props/pets, not NPCs.

## License

Microsoft Rocketbox is released under the **MIT License**
(see `../LICENSE-Rocketbox.md`) — free for commercial use with the copyright
notice retained.

## Shared locomotion data

`src/engine/loaders/RocketboxMotionData.js` contains derived first-pose and running animation samples from the same Microsoft Rocketbox library, at upstream commit `0943055db6ec570bcef9f2c8b41c9e5467c808f9`. The Microsoft MIT copyright/license in `../LICENSE-Rocketbox.md` also applies to these derived samples. Exact FBX paths and Git blob hashes are retained in `docs/qa/rocketbox-motion-provenance.json`.
