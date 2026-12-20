> **Superseded after user rejection of 8e6cdfd.** The prior CPU results below did not validate natural movement. Read `docs/CHARACTER_MOTION_REGRESSION_V3.md` for the per-clip retarget/run repair and `docs/qa/character-motion-regression-v3.json` for current evidence.

# Character motion and fishing-hand upgrade

Baseline: `0f5162dbb2b8290e6d45030a263c424a120ce39a`  
Implementation checkpoint: `e20f77b53d35ebdcc968e306a2c76e0c2f7896fe`  
Status: **CPU checks passed; browser visual acceptance pending.**

## What changed

### Character import, shared by NPCs, local and remote avatars
The explicit 13-file Rocketbox allowlist now receives a one-time animation-basis correction in the GLB loader. Neutral local rotations come from the existing world-space-baked Joe/Marta assets, with their blob hashes recorded in `RocketboxCalibration.js`. This is not a hard-coded shoulder-angle fix.

Walk clips lose extracted horizontal root travel while retaining vertical motion and joint animation. Their original distance/duration becomes stride metadata; playback uses actual post-collision displacement and model scale. The raw GLB files, geometry, textures, materials and inverse bind matrices are unchanged. Version-2 offline exports bypass the legacy correction.

The Blender NPC converter now uses world-space copy constraints and visual baking, exports in-place locomotion and stamps version/stride metadata. **That Blender export path was not executed here.** The optional `repair-motion.mjs` can bake the equivalent legacy correction locally; it is not required for the runtime fix.

### Physical rod, two hands and cameras
`FishingPose` defines one player-space rod frame for first and third person. Mouse yaw/pitch are bounded and eased; arm twist relative to the turning body is limited. Cast direction comes from this same physical aiming frame, rather than from a camera that may be behind the character.

`FishingHands` applies analytic two-bone arm IK to the blended skeletal pose before one joint-buffer upload. The right palm socket follows the rod grip. The left palm socket follows the actual crank-knob circle, using the same pivot/radius/angle as the reel shader. Wrist orientation and finger curl are layered over the base clips. The targets are mathematical palm sockets: small numeric error is **not** proof of perfect finger/mesh contact.

First person draws only arm-subtree triangles from the selected character's actual skinned model and materials. Third person draws the original body. Rod state is updated before the avatar hands, eliminating the previous one-frame state/attachment ordering problem.

### Movement and navigation
- Local/remote/NPC cadence follows measured displacement, with calibrated stride speed.
- A blocked NPC blends to idle instead of keeping a minimum 60% walk rate.
- NPC travel accelerates, brakes on arrival and turns at a bounded rate.
- Cancelling a reserved seat never changes the actor's coordinates. Leaving an occupied seat records an exit waypoint.
- Shortcutting a route requires a sampled capsule corridor check.
- NPC separation publishes corrected positions in the same frame.
- Local airborne/swimming states are no longer selected as walking solely from horizontal velocity.

## Reproducible CPU tests

```sh
npm run test:characters
```

The command runs:
- `test/character-motion.mjs`: all 13 shipped avatar files through the production loader, pose mixer and IK. Four fishing poses, 120 frames per pose; neutral arm pose, in-place root travel, stride scaling, first-person arm geometry, grip tracking and camera-independent rod placement.
- `test/character-behavior.mjs`: seat release, blocked gait, speed calibration/hysteresis, obstacle-aware shortcuts, wrapped turns and frame-rate stability.

The same exported case functions were executed in the connector's isolated V8 environment: **19,006 character assertions and 17 behavior assertions passed**. GPU buffer writes and the scene Group were substituted. A final implementation-ref recheck passed for Lukas; physical cast direction checks also passed. Exact results and source refs are in `docs/qa/character-motion-20261220.json`.

**Not run:** the Node CLI itself, the repository's full `npm test`, `npm run build`, GitHub Actions, Blender conversion, or browser WebGPU rendering. A syntax check is not a build; CPU tests are not visual acceptance.

## Windows/browser acceptance still required

Test the feature branch with the normal Vite development server. Check all character selections in both camera modes. Inspect equip/unequip, idle hold, wind-up, release, waiting, fighting, retrieving, landing, mouse turns, rapid V toggles, movement while holding the rod, and 15/30/60+ FPS. Look for wrist twisting, unnatural finger contact, clipped first-person shoulders, rod/railing intersections and camera framing.

Walk several NPC routes and test occupied/cancelled seats in the real village, not just synthetic colliders.

## Remaining scope / limitations

This is not a claim of finished premium animation. The asset set still lacks dedicated run, jump, swim and turn-in-place clips; faster playback of walk is not a true running animation. Ground-foot IK, terrain-adaptive foot planting, full finger/mesh contact, and physical rod/scene collision are not supplied by this patch. The new fishing-hand rig is for the local player; remote fishing replication and the separate procedural NPC fishing prop are not upgraded here.

Retain `main` until the visual/build checks above are complete. No rendering PASS or CI PASS should be inferred from the CPU report.
