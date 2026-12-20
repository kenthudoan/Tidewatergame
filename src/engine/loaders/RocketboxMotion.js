import { Matrix4, Quaternion, Vector3 } from '../math/index.js';
import { ROCKETBOX_PROFILES } from './RocketboxCalibration.js';
import { ROCKETBOX_CLIP_BASES, ROCKETBOX_GAITS } from './RocketboxMotionData.js';

const VERSION = 3;
const identity = [0,0,0,1];
function multiply(a,b,out,offset=0) {
 const x=a[0],y=a[1],z=a[2],w=a[3],X=b[0],Y=b[1],Z=b[2],W=b[3];
 out[offset]=w*X+x*W+y*Z-z*Y;out[offset+1]=w*Y-x*Z+y*W+z*X;
 out[offset+2]=w*Z+x*Y-y*X+z*W;out[offset+3]=w*W-x*X-y*Y-z*Z;
 return out;
}
function inverse(q) {const n=q[0]**2+q[1]**2+q[2]**2+q[3]**2;return [-q[0]/n,-q[1]/n,-q[2]/n,q[3]/n];}
function normalise(v,offset=0) {
 const n=Math.hypot(v[offset],v[offset+1],v[offset+2],v[offset+3]);
 if(n<1e-8||!Number.isFinite(n))throw Error('Invalid Rocketbox rotation');
 for(let k=0;k<4;k++)v[offset+k]/=n;
}
function hierarchy(gltf) {
 const parent=new Int32Array(gltf.nodes.length).fill(-1),order=[];
 const visit=i=>{order.push(i);for(const c of gltf.nodes[i].children){parent[c]=i;visit(c);}};
 for(const root of gltf.roots)visit(root);
 return {parent,order};
}
function clipWorldAtStart(gltf,clip,h) {
 const local=gltf.nodes.map(n=>n.r.slice()),world=[];
 for(const ch of clip.channels)if(ch.path==='rotation')local[ch.node]=Array.from(ch.values.slice(0,4));
 for(const i of h.order)world[i]=multiply(h.parent[i]<0?identity:world[h.parent[i]],local[i],new Float32Array(4));
 return world;
}
function correctClipBasis(gltf,clip,basis,h) {
 if(!basis)throw Error('Missing per-clip Rocketbox basis: '+clip.name);
 const original=clipWorldAtStart(gltf,clip,h),tmp=new Float32Array(4);
 for(const ch of clip.channels){
  if(ch.path!=='rotation')continue;
  const desired=basis[gltf.nodes[ch.node].name];if(!desired)continue;
  const parent=h.parent[ch.node];
  const parentWorld=parent<0?identity:(basis[gltf.nodes[parent].name]||original[parent]);
  const local=multiply(inverse(parentWorld),desired,new Float32Array(4));
  const fix=multiply(local,inverse(ch.values.slice(0,4)),new Float32Array(4));
  for(let i=0;i<ch.values.length;i+=4){
   tmp.set(ch.values.subarray(i,i+4));multiply(fix,tmp,ch.values,i);normalise(ch.values,i);
  }
 }
}
function makeInPlace(gltf,clip) {
 if(!/^(walk|run)_/.test(clip.name)||clip.motion?.inPlace)return;
 const root=clip.channels.find(ch=>ch.path==='translation'&&gltf.roots.includes(ch.node));
 if(!root||root.times.length<2)return;
 const v=root.values,duration=root.times[root.times.length-1]-root.times[0];
 const x=v[0],z=v[2],dx=v[v.length-3]-x,dz=v[v.length-1]-z,distance=Math.hypot(dx,dz);
 if(duration<=0||distance<0.01)return;
 // Remove travel, not the source's cyclic body sway. Endpoints now coincide.
 for(let i=0;i<root.times.length;i++){
  const phase=(root.times[i]-root.times[0])/duration;
  v[i*3]-=dx*phase;v[i*3+2]-=dz*phase;
 }
 clip.motion={inPlace:true,speed:distance/duration,sourceDistance:distance,sourceDuration:duration,contactPhase:0};
}
function installGaits(gltf,profile,h) {
 const names=new Map(gltf.nodes.map((n,i)=>[n.name,i])),rest=[];
 for(const i of h.order){
  const n=gltf.nodes[i],local=new Matrix4().compose(new Vector3(...n.t),new Quaternion(...n.r),new Vector3(...n.s));
  rest[i]=h.parent[i]<0?local:new Matrix4().multiplyMatrices(rest[h.parent[i]],local);
 }
 const pelvis=names.get('Bip01 Pelvis');if(pelvis===undefined)return;
 const p=h.parent[pelvis],parentMatrix=p<0?new Matrix4():rest[p];
 const parentInverse=parentMatrix.clone().invert();
 const parentRotation=new Quaternion().setFromRotationMatrix(new Matrix4().extractRotation(parentMatrix)).normalize().invert();
 for(const [name,data] of Object.entries(ROCKETBOX_GAITS[profile]||{})){
  if(gltf.animations.some(a=>a.name===name))continue;
  const times=Float32Array.from(data.times),channels=[];
  for(const track of data.tracks){
   const node=names.get(track.name);if(node===undefined)continue;
   if(!track.world && gltf.nodes[h.parent[node]]?.name!==track.parent)
    throw Error('Unsupported Rocketbox parent: '+track.name);
   const values=Float32Array.from(track.values);
   if(track.world)for(let i=0;i<values.length;i+=4)
    new Quaternion().fromArray(values,i).premultiply(parentRotation).normalize().toArray(values,i);
   channels.push({node,path:'rotation',times:values.length===4?new Float32Array([0]):times,values,step:false});
  }
  const positions=new Float32Array(data.pelvis.length),v=new Vector3();
  for(let i=0;i<positions.length;i+=3)v.fromArray(data.pelvis,i).applyMatrix4(parentInverse).toArray(positions,i);
  channels.push({node:pelvis,path:'translation',times,values:positions,step:false});
  // Explicit root rest transforms make walk -> run blending unambiguous.
  for(const node of gltf.roots)for(const [path,values] of [['rotation',gltf.nodes[node].r],['translation',gltf.nodes[node].t],['scale',gltf.nodes[node].s]])
   channels.push({node,path,times:new Float32Array([0]),values:Float32Array.from(values),step:false});
  gltf.animations.push({name,duration:data.duration,channels,motion:{inPlace:true,speed:data.speed,sourceDuration:data.duration,contactPhase:data.contactPhase,source:'Microsoft-Rocketbox'}});
 }
}
export function prepareRocketboxMotion(gltf,fileName) {
 const file=String(fileName||'').split(/[?#]/)[0].split('/').pop(),profile=ROCKETBOX_PROFILES[file];
 if(!profile||gltf.characterMotionVersion===VERSION)return gltf;
 const h=hierarchy(gltf);
 // Version-2 offline bakes already contain true world-space retargeting.
 if(!(gltf.json.asset.extras?.tidewaterMotionVersion>=2)){
  for(const clip of gltf.animations){
   correctClipBasis(gltf,clip,ROCKETBOX_CLIP_BASES[profile]?.[clip.name],h);
   makeInPlace(gltf,clip);
  }
 }
 installGaits(gltf,profile,h);
 gltf.characterMotionVersion=VERSION;gltf.characterMotionProfile=profile;
 return gltf;
}
