import { runActionControllerCases } from './action-controller-cases.mjs';
import { CharacterActionPose } from '../src/game/CharacterActionPose.js';
import { runPresentationPoseCases } from './presentation-state-cases.mjs';
// CPU regression suite. No WebGPU adapter, install script or image decoder required.
import { readFileSync, readdirSync } from 'node:fs';
import { parseGLB } from '../src/engine/loaders/GLTF.js';
import { SkinnedModel } from '../src/engine/render/Skinning.js';
import { StorageBuffer } from '../src/engine/gpu/Texture.js';
import { Matrix4, Vector3, Quaternion } from '../src/engine/math/index.js';
import { Group } from '../src/engine/scene/Group.js';
import { FishingPose, rodGripTargets } from '../src/game/FishingPose.js';
import { FishingHands } from '../src/game/HumanoidPose.js';
import { skinnedBounds, VillagerAgent } from '../src/game/Villagers.js';
import { SelfAvatar } from '../src/game/SelfAvatar.js';
import { Player } from '../src/player/Player.js';
import { locomotionChoice, playLocomotion } from '../src/game/CharacterLocomotion.js';
import { firstPersonArmIndices } from '../src/game/FirstPersonArms.js';
import { runCharacterMotionCases } from './character-motion-cases.mjs';
import { motionRegressionCases } from './motion-regression-cases.mjs';
import { runControllerCases } from './character-controller-cases.mjs';

const oracle=JSON.parse(readFileSync(new URL('./fixtures/rocketbox-source-poses.json',import.meta.url),'utf8'));
const write=StorageBuffer.prototype.write;
StorageBuffer.prototype.write=function(data){this.pendingData=data;};
const dir=new URL('../public/models/characters/villagers/',import.meta.url);
const api={CharacterActionPose,SkinnedModel,Matrix4,Vector3,Quaternion,Group,FishingPose,rodGripTargets,FishingHands,skinnedBounds,locomotionChoice,playLocomotion,firstPersonArmIndices};
try {
 const results=[];
 for(const file of readdirSync(dir).filter(f=>/^npc_.*\.glb$/.test(f)).sort()){
  const bytes=readFileSync(new URL(file,dir));
  const gltf=parseGLB(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),{character:file});
  runCharacterMotionCases(api,gltf,file);
  const model=new SkinnedModel(gltf);
  for(const node of gltf.nodes)if(node.mesh!==undefined&&node.skin!==undefined)for(const primitive of gltf.meshes[node.mesh]){
   const A=primitive.attributes;
   model.meshes.push({geometry:{attributes:{position:A.POSITION,skinIndex:{array:A.JOINTS_0.array},skinWeight:{array:A.WEIGHTS_0.array}}}});
  }
  model.play('idle_neutral_01',{fade:0});model.update(0);
  const bounds=skinnedBounds(model),scale=1.72/bounds.height;
  model.group.scale.setScalar(scale);model.group.position.y=-bounds.minY*scale;
  const qa=motionRegressionCases({...api,model},gltf,oracle[gltf.characterMotionProfile]);
  model.layers=[];model.play('idle_neutral_01',{fade:0});model.update(0);
  const actionPose=runPresentationPoseCases(api,model);
  results.push({file,actionChecks:actionPose.checks,sourceErrorDeg:qa.maximumSourceAngleError,walkRate:qa.walk,jogRate:qa.jog,sprintRate:qa.sprint});
  if(file==='npc_mateo.glb'){
   console.log('character-controller:',runControllerCases({Player,SelfAvatar,VillagerAgent,Vector3,Group},model));
   console.log('authored-action-controller:',runActionControllerCases({Player,SelfAvatar,CharacterActionPose,Vector3},model));
  }
 }
 console.table(results);
 console.log('character-motion: PASS - source-pose oracle and authored gaits for',results.length,'avatars');
 console.log('CPU validation only. Browser/WebGPU visual acceptance is a separate check.');
} finally {StorageBuffer.prototype.write=write;}
