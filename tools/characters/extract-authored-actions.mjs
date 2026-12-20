// Reproduce CharacterActionData.js from the pinned animation-only source derivative.
// Usage: node tools/characters/extract-authored-actions.mjs /path/to/hero.glb [output.js]
// Runtime does not import this tool or the reference decoder.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { readGLB } from './glb-animation-tools.mjs';
import { MeshoptDecoder } from './vendor/meshopt_decoder_reference.js';

const [file,output='src/game/CharacterActionData.js']=process.argv.slice(2);
if(!file)throw Error('Pass the pinned hero.glb path; see docs/qa/animation-v5-provenance.json');
const bytes=readFileSync(file);
const digest=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
if(digest!=='073d9c4212585a2fbee6be299c2d15f7f1999a75')throw Error('Source GLB hash mismatch: '+digest);
const g=readGLB(bytes),j=g.json,cache=new Map();
function read(index){
 const a=j.accessors[index],view=j.bufferViews[a.bufferView],ex=view.extensions?.EXT_meshopt_compression;
 const width={SCALAR:1,VEC3:3,VEC4:4,MAT4:16}[a.type],bytesPer={5126:4,5123:2,5122:2}[a.componentType];
 if(a.sparse||!width||!bytesPer)throw Error('Unsupported accessor');
 if(!cache.has(a.bufferView)){
  if(ex){
   if(ex.buffer!==0)throw Error('Unexpected compressed source buffer');
   const out=new Uint8Array(ex.count*ex.byteStride);
   MeshoptDecoder.decodeGltfBuffer(out,ex.count,ex.byteStride,g.bin.subarray(ex.byteOffset,ex.byteOffset+ex.byteLength),ex.mode,ex.filter);
   cache.set(a.bufferView,out);
  }else{
   if(view.buffer!==0)throw Error('Unbacked source buffer');
   cache.set(a.bufferView,g.bin.subarray(view.byteOffset||0,(view.byteOffset||0)+view.byteLength));
  }
 }
 const data=cache.get(a.bufferView),dv=new DataView(data.buffer,data.byteOffset,data.byteLength),out=[];
 for(let k=0;k<a.count;k++)for(let c=0;c<width;c++){
  const offset=(a.byteOffset||0)+k*(view.byteStride||ex?.byteStride||width*bytesPer)+c*bytesPer;
  let value=a.componentType===5126?dv.getFloat32(offset,true):a.componentType===5122?dv.getInt16(offset,true):dv.getUint16(offset,true);
  if(a.normalized)value/=a.componentType===5122?32767:65535;
  if(!Number.isFinite(value))throw Error('Invalid animation sample');
  out.push(+value.toFixed(7));
 }
 return out;
}
const source={repo:'StarKnightt/island',commit:'c3f1b27b45581b31ae2f5a88ab1874ff64c6d0a6',
 asset:'public/assets/character/hero.glb',blob:digest,originalAuthor:'Quaternius',
 license:'CC0-1.0; MIT for retargeting contribution',
 decoder:{repo:'zeux/meshoptimizer',commit:'67a14bf4845963b35b67f857234ab3baf62260d9'}};
const skeleton={nodes:j.nodes.map(n=>({name:n.name,children:n.children||[],t:n.translation||[0,0,0],r:n.rotation||[0,0,0,1],s:n.scale||[1,1,1]})),roots:j.scenes[0].nodes};
const clips=j.animations.filter(a=>['jump_start','fall','land','swim','tread'].includes(a.name)).map(a=>{
 const channels=a.channels.map(c=>{
  const s=a.samplers[c.sampler];if((s.interpolation||'LINEAR')!=='LINEAR')throw Error('Unsupported interpolation');
  return {name:j.nodes[c.target.node].name,path:c.target.path,times:read(s.input),values:read(s.output)};
 });
 return {name:a.name,channels,duration:Math.max(...channels.map(c=>c.times.at(-1)))};
});
if(clips.length!==5)throw Error('Missing source actions');
writeFileSync(output,'// Quaternius CC0 action data; Prasenjit MIT retarget derivative. See docs/licenses.\n'+
 'export const ACTION_SOURCE = '+JSON.stringify(source)+';\n'+
 'export const ACTION_SKELETON = '+JSON.stringify(skeleton)+';\n'+
 'export const ACTION_CLIPS = '+JSON.stringify(clips)+';\n');
console.log('Extracted',clips.length,'authored action clips to',output);
