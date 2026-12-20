# Authored action animation and grasp revision (v5)

## Why v4 was rejected
The user's images and feedback show that correct origin/attachment coordinates were not sufficient. The procedural swim/jump layer produced weak motion. The point-fitted fingers and forced hand rotation could leave the wrist nearly inverted while the socket error was tiny.

This revision replaces those mechanisms instead of incrementing the assertion count. The previously accepted walk, run and sprint data, gait selection, controller speed/jump physics, boat visibility fix and cast meter are retained.

## Full-body authored actions
Five complete clips are now installed when the local/remote avatar presentation is created:
- `action_swim`: reach, pull and recovery of the source breaststroke cycle.
- `action_tread`: independent stationary water cycle, not frozen swim.
- `action_jump_start`, `action_fall`, `action_land`: separate takeoff, airborne and contact/recovery poses.

The authored animation is from Quaternius Universal Animation Library (CC0), via the MIT Rocketbox-retargeted derivative in StarKnightt/island at the pinned revision in the provenance file. Only animation channels were extracted. No model/outfit/texture/gameplay was imported. This is **authored animation**, not a claim that the source is motion capture.

The importer applies world-space bind-pose rotation deltas onto each target avatar; female/male wrist axes are not assumed identical. The clips already contain the horizontal swim posture, so no second large procedural body pitch is applied. Swim eye placement remains tied to the controller's near-eye origin. Physics supplies the ballistic jump height; duplicate authored positive hip lift is removed. Landing contact compensation prevents a crouching pose being suspended above the floor.

Ground locomotion does not run over the action clip each frame. A single state selector owns active takeoff/fall/land/swim/tread layers, with blends and contact-driven transitions. The multiplayer presentation reuses the swim selection; network replication of jump state is not added by this patch.

## Coherent grasp and joint posture
The per-finger point-to-cylinder optimiser is replaced with coherent Microsoft Rocketbox authored bag-handle grasp references, including thumbs. The pose is mirrored to the other hand in compatible Biped axes and adapted via a grip-centre socket. It is not advertised as dedicated fishing mocap.

The arm solver evaluates wrist orientation as well as reach. Elbow selection includes torso/back/height penalties; axial rotation is distributed between upper arm and forearm instead of twisting the wrist/cuff alone. During a normal hold/wind-up, the left hand supports the rear grip. It blends to the crank only while retrieving/fighting. The shared first/third-person physical rod remains authoritative.

This is still the existing, relatively coarse character hand mesh. The patch does **not** add a higher-resolution first-person model, cloth simulation, guaranteed finger collision or terrain foot IK. An isolated numeric joint bound is not a guarantee of anatomically perfect movement.

## Browser review page (new)
Run the existing Vite development server and open:

```text
http://127.0.0.1:5189/test/animation-review.html
```

The page loads the production rig, materials, rod and WebGPU renderer, without the expensive ocean/game world. It offers character/action/view selectors, pause, one-frame stepping, wind-up/reel controls and PNG frame export. The observer camera shows swim and jump/landing; the first-person mode shows the selected avatar's actual arms.

This is a **development-server** review page; it is not added to the default production entry point. It has been syntax/import-checked but has **not been run in an actual browser here**. It reports renderer errors instead of quietly treating them as success.

## Verification and limits
`npm run test:characters` runs the original grounded source-pose oracle, new action/controller tests and strengthened wrist/elbow/grip checks.
All 13 models passed the staged CPU suites. The sampled forward stroke excursion is about 0.93–1.05 m, rather than a small procedural hand sway. Existing jog/sprint rates and the original source-pose oracle remain unchanged.
The real controller test traverses takeoff/fall/contact/idle, preserves the ~1.04 m jump apex, selects normal/fast run, then selects moving/stationary swim and keeps the eye origin correct.

The matrices/scene graph are production code; GPU storage writes were substituted during CPU execution. New Windows CLI/build, full npm test, browser review and full-game WebGPU acceptance are **not run**. Do not merge based solely on the CPU results.

Evidence: `docs/qa/animation-v5.json`. Exact source revisions and licenses: `docs/qa/animation-v5-provenance.json` and `docs/licenses/`.

## Reproduction
The offline action extractor verifies the exact source GLB Git blob hash, decodes compressed animation accessors correctly, and writes the animation-only module:

```sh
node tools/characters/extract-authored-actions.mjs /path/to/pinned/hero.glb
```

The reference meshoptimizer decoder is offline-only and retains its MIT license. No new runtime package dependency is introduced.
