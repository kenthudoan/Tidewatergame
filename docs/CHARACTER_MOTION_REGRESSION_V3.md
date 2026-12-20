# Character movement regression repair — version 3

## The reported failure is valid

The user cloned and ran `8e6cdfd` correctly. Their Windows log shows character CPU checks and Vite build succeeded, but the user rejected the resulting movement. Those passes did not validate animation quality.

Two implementation mistakes were reproduced:
1. The previous importer calibrated every clip using **idle**. Rocketbox exports have **clip-specific bind poses**; walking and sitting do not begin in the neutral standing pose. In Mateo's first walk pose, the right calf differed from the source by about 30.6 degrees.
2. The cadence policy played walk at about **3.14x for 3 m/s** and **6.48x for 6.2 m/s** instead of supplying run clips. A test even rewarded this excessive rate scaling. That test has been replaced.

## Runtime repair

- Each legacy clip is calibrated against its own first world-space pose from the pinned original Rocketbox FBX source.
- Genuine male/female `run_neutral_01` and `run_fast_01` tracks are installed on import. These are source animation samples, not sped-up walk or invented poses.
- The existing controller speeds are preserved. Normal 3 m/s movement selects run; 6.2 m/s selects fast run. Playback on the 13 normalized avatars is about 1.09–1.10x and 1.11–1.17x respectively.
- Root travel is removed while cyclic body sway is retained.
- Transitions preserve gait phase; a one-frame stop freezes rather than restarts the gait.
- Sustained collision returns to idle. Releasing backward movement no longer spins the body toward the camera.
- NPC waypoint handoff consumes the waypoint and moves in the same frame, rather than injecting an idle frame. Turning is no longer applied twice with a full angular budget.

No new package dependencies, raw GLB replacement, save reset or physics-speed change is required.

## Evidence, not test counts

`docs/qa/character-motion-regression-v3.json` contains source hashes, source-pose comparison results, actual controller scenarios and the failing old-build control.

The new source oracle **rejects the reported bad head**; it is not a test that merely accepts its own output. It checks 98 upstream sampled poses across male/female clips. Across all 13 avatars the largest sampled world-rotation discrepancy was below 0.001 degrees.

Actual production `Player.updateWalk`, `SelfAvatar.update`, `Object3D` and `Group` were exercised with deterministic input/terrain/wall fixtures. W, Shift, release, backward-release, walking into a wall and NPC waypoint handoff passed. GPU buffer writes were substituted, not rendered.

An untextured CPU-skinned mesh comparison was inspected for old walk, corrected walk and source run. **This is not full-game WebGPU acceptance.**

## Run on Windows

```sh
npm run test:characters
npm run build
npm run dev -- --open
```

The CPU command now includes `test/motion-regression-cases.mjs`, the FBX-derived oracle in `test/fixtures/rocketbox-source-poses.json`, and `test/character-controller-cases.mjs`.

The user's earlier Windows build PASS applies to `8e6cdfd`, not automatically to this revision. New Windows CLI/build execution and full browser rendering remain pending.

## Motion data provenance

Upstream: `microsoft/Microsoft-Rocketbox`, commit `0943055db6ec570bcef9f2c8b41c9e5467c808f9` (MIT). The per-file source hashes are recorded in `docs/qa/rocketbox-motion-provenance.json`.

`tools/characters/fbx-motion.mjs` is the bounded, dependency-free offline FBX animation reader used to derive the samples. It checks compressed-array checksums and rejects unsupported Euler orders or pivots instead of guessing.

The old neutral-only offline repair is withdrawn. `tools/characters/repair-motion.mjs` now uses the production v3 importer; it is read-only by default and only writes with `--write`. This optional write path has not been executed here and is not needed to play.

## Scope still requiring visual work

Keep main unmerged until browser acceptance. The local fishing-hand IK and first-person arms from the feature branch remain present, but these numeric checks do not establish natural wrist/finger contact or acceptable camera framing. Direction-specific strafing/backpedaling, foot IK on slopes/stairs, jump/swim poses, rod/scene collision, remote fishing replication and the separate NPC fishing prop are not claimed complete.
