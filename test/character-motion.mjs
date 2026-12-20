// No GPU, browser or npm dependency required: node test/character-motion.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { parseGLB } from '../src/engine/loaders/GLTF.js';
import { SkinnedModel } from '../src/engine/render/Skinning.js';
import { StorageBuffer } from '../src/engine/gpu/Texture.js';
import { Matrix4, Vector3 } from '../src/engine/math/index.js';
import { FishingPose, rodGripTargets } from '../src/game/FishingPose.js';
import { FishingHands } from '../src/game/HumanoidPose.js';
import { skinnedBounds } from '../src/game/Villagers.js';
import { locomotionChoice } from '../src/game/CharacterLocomotion.js';
import { firstPersonArmIndices } from '../src/game/FirstPersonArms.js';
import { runCharacterMotionCases } from './character-motion-cases.mjs';

const write=StorageBuffer.prototype.write;
StorageBuffer.prototype.write=function(data){this.pendingData=data;};
const dir=new URL('../public/models/characters/villagers/',import.meta.url);
try {
 const results=[];
 for(const file of readdirSync(dir).filter(f=>/^npc_.*\.glb$/.test(f)).sort()){
  const bytes=readFileSync(new URL(file,dir));
  const gltf=parseGLB(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),{character:file});
  results.push(runCharacterMotionCases({SkinnedModel,Matrix4,Vector3,FishingPose,rodGripTargets,FishingHands,skinnedBounds,locomotionChoice,firstPersonArmIndices},gltf,file));
 }
 console.table(results);
 console.log('character-motion: PASS',results.reduce((n,r)=>n+r.assertions,0),'assertions');
} finally {StorageBuffer.prototype.write=write;}
