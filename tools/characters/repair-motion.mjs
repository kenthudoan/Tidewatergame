// Optional offline bake using the SAME per-clip runtime correction as the game.
// Default is read-only validation. Use --write to append corrected animation buffers.
// Raw geometry, textures and inverse bind matrices are retained; --write increases file size.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { parseGLB } from '../../src/engine/loaders/GLTF.js';
import { readGLB, writeGLB } from './glb-animation-tools.mjs';

const dir=new URL('../../public/models/characters/villagers/',import.meta.url);
for(const file of readdirSync(dir).filter(f=>/^npc_.*\.glb$/.test(f)).sort()){
 const url=new URL(file,dir),bytes=readFileSync(url),g=readGLB(bytes);
 const runtime=parseGLB(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),{character:file});
 if(runtime.characterMotionVersion!==3||!runtime.animations.some(a=>a.name==='run_fast_01'))throw Error('Invalid motion bank: '+file);
 if(!process.argv.includes('--write')||g.json.asset.extras?.tidewaterMotionVersion>=3){console.log('OK',file);continue;}
 const parts=[g.bin];let length=g.bin.length;const cache=new Map();
 const accessor=(values,width)=>{
  if(cache.has(values))return cache.get(values);
  const pad=(-length)&3;if(pad){parts.push(new Uint8Array(pad));length+=pad;}
  const data=new Uint8Array(values.buffer,values.byteOffset,values.byteLength);
  const view=g.json.bufferViews.push({buffer:0,byteOffset:length,byteLength:data.byteLength})-1;
  parts.push(data);length+=data.byteLength;
  const a={bufferView:view,componentType:5126,count:values.length/width,type:width===4?'VEC4':width===3?'VEC3':'SCALAR'};
  if(width===1){a.min=[values[0]];a.max=[values[values.length-1]];}
  const index=g.json.accessors.push(a)-1;cache.set(values,index);return index;
 };
 g.json.animations=runtime.animations.map(clip=>{
  const samplers=[],channels=[];
  for(const ch of clip.channels){
   const sampler=samplers.push({input:accessor(ch.times,1),output:accessor(ch.values,ch.path==='rotation'?4:3),interpolation:ch.step?'STEP':'LINEAR'})-1;
   channels.push({sampler,target:{node:ch.node,path:ch.path}});
  }
  return {name:clip.name,samplers,channels,...(clip.motion?{extras:{tidewaterMotion:clip.motion}}:{})};
 });
 const bin=new Uint8Array(length);let offset=0;for(const part of parts){bin.set(part,offset);offset+=part.length;}
 g.bin=bin;g.json.buffers[0].byteLength=length;
 g.json.asset.extras={...g.json.asset.extras,tidewaterMotionVersion:3};
 writeFileSync(url,writeGLB(g));console.log('BAKED',file);
}
