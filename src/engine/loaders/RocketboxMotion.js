import { ROCKETBOX_NEUTRAL, ROCKETBOX_PROFILES } from './RocketboxCalibration.js';

function multiply(a,b,out,offset=0){
 const x=a[0],y=a[1],z=a[2],w=a[3],X=b[0],Y=b[1],Z=b[2],W=b[3];
 out[offset]=w*X+x*W+y*Z-z*Y;out[offset+1]=w*Y-x*Z+y*W+z*X;
 out[offset+2]=w*Z+x*Y-y*X+z*W;out[offset+3]=w*W-x*X-y*Y-z*Z;
}
// One-time import correction for the explicitly identified legacy assets.
// This is a change of animation basis calibrated against the existing world-space
// baked reference clips, NOT fixed arm-angle offsets or a per-frame pose override.
export function prepareRocketboxMotion(gltf,fileName) {
 const file=String(fileName||'').split(/[?#]/)[0].split('/').pop(),profile=ROCKETBOX_PROFILES[file];
 if(!profile||gltf.characterMotionVersion===2)return gltf;
 if(gltf.json.asset.extras?.tidewaterMotionVersion>=2){gltf.characterMotionVersion=2;return gltf;}
 const reference=ROCKETBOX_NEUTRAL[profile];
 const idle=gltf.animations.find(a=>a.name==='idle_neutral_01');
 if(!idle)throw Error('Rocketbox motion: missing neutral clip in '+file);
 const corrections=new Map(),tmp=new Float32Array(4);
 for(const ch of idle.channels){
  if(ch.path!=='rotation')continue;
  const desired=reference[gltf.nodes[ch.node].name];if(!desired)continue;
  const q=ch.values,n=q[0]*q[0]+q[1]*q[1]+q[2]*q[2]+q[3]*q[3];
  if(n<1e-8)throw Error('Rocketbox motion: invalid neutral quaternion');
  const inverse=[-q[0]/n,-q[1]/n,-q[2]/n,q[3]/n],fix=new Float32Array(4);
  multiply(desired,inverse,fix);corrections.set(ch.node,fix);
 }
 if(corrections.size<60)throw Error('Rocketbox motion: unexpected skeleton in '+file);
 for(const clip of gltf.animations){
  for(const ch of clip.channels){
   const fix=ch.path==='rotation'?corrections.get(ch.node):null;if(!fix)continue;
   for(let i=0;i<ch.values.length;i+=4){
    for(let k=0;k<4;k++)tmp[k]=ch.values[i+k];
    multiply(fix,tmp,ch.values,i);
    const length=Math.hypot(ch.values[i],ch.values[i+1],ch.values[i+2],ch.values[i+3])||1;
    for(let k=0;k<4;k++)ch.values[i+k]/=length;
   }
  }
  if(!/^(walk|run)_/.test(clip.name)||clip.motion?.inPlace)continue;
  const root=clip.channels.find(ch=>ch.path==='translation'&&gltf.roots.includes(ch.node));
  if(!root||root.times.length<2)continue;
  const v=root.values,duration=root.times[root.times.length-1]-root.times[0];
  const distance=Math.hypot(v[v.length-3]-v[0],v[v.length-1]-v[2]);
  if(duration<=0||distance<0.01)continue;
  for(let i=0;i<v.length;i+=3){v[i]=v[0];v[i+2]=v[2];}
  clip.motion={inPlace:true,speed:distance/duration,sourceDistance:distance,sourceDuration:duration};
 }
 gltf.characterMotionVersion=2;gltf.characterMotionProfile=profile;
 return gltf;
}
