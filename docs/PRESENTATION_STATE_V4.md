> **Animation quality superseded by v5:** the owner rejected the v4 hands/procedural swim/jump. Boat visibility and cast-input fixes remain. See `docs/ANIMATION_V5.md` for authored clips and revised grasp.

# Boat cutout, casting presentation and airborne/swim repair

Baseline accepted by owner for walking/running: `1c2702d93a23600df70cccc2588f73351d496254`. Those locomotion clips and controller speeds are retained.

## Boat-shaped blue hole: existing visibility bug, not a new boat asset
The original `SceneRenderer._renderHullMasks` tested the hull volume's frustum and camera containment, but did not test whether the owner boat (or its parent) was hidden. Game ownership intentionally hides an unowned boat; its separate mask still discarded water. This reproduces the boat-shaped missing-water silhouette.

BoatModel, BoatController, WaterMaterial and the hull-mask renderer were byte-identical to the original baseline before this repair. The new visibility gate follows ancestors just like scene geometry. Hidden boat => no mask; visible purchased boat => mask restored. No boat is granted, no save is reset and no mesh/physics asset is replaced.

## Hands and casting
The right wrist now approaches the grip from its side rather than presenting an open palm to the camera. The palm socket sits on the grip surface, not inside its centre. Bounded finger flexion (including the thumb) is fitted once per selected avatar to a simplified cylinder/knob; the result is reused, with no per-frame optimisation. This is not a full contact/cloth solver.

The common first/third-person physical hand anchor is raised and moved forward within tested reach. A compact wind-up keeps a lower rod section inside the first-person view instead of pitching the whole rod behind the camera. Sleeve extraction accepts arm-dominant blend triangles rather than dropping every mixed shoulder vertex. Full-game cuff/wrist quality still requires visual acceptance.

The cast meter now uses a transform fill, a percentage and explicit **Full power · release to cast** feedback. Charge still reaches maximum after 1.1 seconds; that intentional saturation was previously visually ambiguous. Blur/pointer-unlock clears held mouse state. Interrupted charging is cancelled without accidentally casting or immediately restarting from a stale button. A new press is required.

## Swimming and jumping
Walking position is a feet coordinate; swimming position is a near-eye float coordinate. The avatar previously treated both as feet, putting its whole standing body above water. Swim placement now anchors the actual eye-bone midpoint to the controller's swim eye, including the body lean. The accepted walking placement is unchanged.

A separate procedural layer supplies rising jump, falling, brief landing absorption, treading and moving swim poses. Landing compensation keeps the lower foot at the baseline floor while knees flex. The layer returns to zero on normal grounded travel. The original Rocketbox asset set inspected here does not include dedicated jump/swim clips; these are **procedural fallbacks**, not claimed mocap. Remote swim presentation receives the same coordinate correction.

## Validation
- All 13 avatars retain their source-pose oracle and accepted run/sprint rates.
- All 13 pass swim-eye anchoring, submerged-foot, finite-pose, jump/fall/landing and return-to-grounded checks.
- Existing fishing socket tests pass; worst tested error is under 7 mm. This does not certify finger/mesh contact.
- Real Player + SelfAvatar methods were exercised: accepted W run remains about 1.10x; jump traverses rise/fall/landing/grounded; swimming eye stays about 0.10 m above a zero-height surface and feet stay underwater.
- Actual hull-mask pass logic passes hide/show/hidden-parent/restore fixtures. The original renderer fails the new negative-control test.
- Charge/input tests cover 15/30/60/144 FPS values, max-power feedback, reset, cancellation and a normal fresh press/release.
- A CPU geometry inspector was used for grip placement; it is untextured and not a WebGPU game screenshot.

Evidence: `docs/qa/presentation-state-v4.json`.
Reproduce CPU tests with `npm run test:characters`, then build and run normally.

**Not run here:** new Windows CLI/build, full npm test, full-game browser/WebGPU rendering or GitHub Actions. Do not infer visual acceptance from numeric tests. Check the actual game at the pier, after purchasing a boat, while charging/losing focus, jumping off the pier, swimming, and switching camera mode.
