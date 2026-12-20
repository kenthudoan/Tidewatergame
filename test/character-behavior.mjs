import { VillagerAgent } from '../src/game/Villagers.js';
import { VillagerNav } from '../src/game/VillagerNav.js';
import { Vector3, Matrix4 } from '../src/engine/math/index.js';
import { locomotionChoice, turnToward } from '../src/game/CharacterLocomotion.js';
import { FishingPose } from '../src/game/FishingPose.js';
import { runCharacterBehaviorCases } from './character-behavior-cases.mjs';
console.log('character-behavior: PASS',runCharacterBehaviorCases({VillagerAgent,VillagerNav,Vector3,Matrix4,locomotionChoice,turnToward,FishingPose}));
