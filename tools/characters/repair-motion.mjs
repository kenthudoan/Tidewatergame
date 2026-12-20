// Optional idempotent offline bake. Shipped legacy GLBs are corrected by the loader on import.
// Baking locally changes only animation data/metadata; the loader detects version 2 and skips correction.
// node tools/characters/repair-motion.mjs [--check]
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { readGLB, writeGLB, retargetLegacy, makeLocomotionInPlace } from './glb-animation-tools.mjs';
const root=new URL('../../public/models/characters/',import.meta.url);
const refs={m:readGLB(readFileSync(new URL('joe.glb',root))),f:readGLB(readFileSync(new URL('marta.glb',root)))};
const dir=new URL('villagers/',root),check=process.argv.includes('--check');
let stale=0;
for(const file of readdirSync(dir).filter(f=>/^npc_.*\.glb$/.test(f)).sort()){
 const url=new URL(file,dir),g=readGLB(readFileSync(url));
 const gender=g.json.materials.map(m=>m.name||'').join(' ').match(/(?:^|\s)([mf])\d/)?.[1];
 if(!refs[gender])throw Error('Unknown source gender for '+file);
 if(g.json.asset.extras?.tidewaterMotionVersion>=2 && g.json.animations.find(a=>a.name==='walk_neutral_01')?.extras?.tidewaterMotion?.inPlace){console.log('OK',file);continue;}
 stale++;
 if(check){console.error('STALE',file);continue;}
 retargetLegacy(g,refs[gender]);const motion=makeLocomotionInPlace(g);
 if(!motion.length)throw Error('No locomotion root extracted for '+file);
 writeFileSync(url,writeGLB(g));console.log('REPAIRED',file,motion);
}
if(check&&stale)process.exitCode=1;
