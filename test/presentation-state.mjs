// Render-pass/state logic tests without a WebGPU device. Draw calls are recorded, not rendered.
import { SceneRenderer } from '../src/engine/render/SceneRenderer.js';
import { Group } from '../src/engine/scene/Group.js';
import { PerspectiveCamera } from '../src/engine/scene/Camera.js';
import { Box3, Sphere, Vector3 } from '../src/engine/math/index.js';
import { castInputEdges } from '../src/game/CastInput.js';
import { castPower, updateCastMeter } from '../src/game/CastCharge.js';
import { FishingRod } from '../src/game/FishingRod.js';
import { Input } from '../src/core/Input.js';
import { runHullVisibilityCases, runCastInputCases, runCastCases } from './presentation-state-cases.mjs';
console.log('hull-visibility:',runHullVisibilityCases({SceneRenderer,Group,PerspectiveCamera,Box3,Sphere,Vector3}));
console.log('cast-input:',runCastInputCases({castInputEdges,FishingRod,Input}));
console.log('cast-meter:',runCastCases({castPower,updateCastMeter}));
console.log('presentation-state: PASS (CPU/pass logic only; browser visuals are separate)');
