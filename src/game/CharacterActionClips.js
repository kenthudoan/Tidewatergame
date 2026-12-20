import { Matrix4, Quaternion, Vector3 } from '../engine/math/index.js';
import { ACTION_SKELETON, ACTION_CLIPS } from './CharacterActionData.js';

// Retarget the source bind-space rotation DELTA onto each avatar's own bind basis.
// Female and male fingers/wrists differ: blindly copying local quaternions is not valid.
export function installActionClips(model) {
 if(model.clips.has('action_swim'))return;
 const source=ACTION_SKELETON.nodes,parents=new Int32Array(source.length).fill(-1),order=[];
 const visit=i=>{order.push(i);for(const c of source[i].children){parents[c]=i;visit(c);}};
 for(const i of ACTION_SKELETON.roots)visit(i);
 const index=new Map(source.map((n,i)=>[n.name,i]));
 const sourceRest=[],targetRest=[],q=new Quaternion(),v=new Vector3(),s=new Vector3();
 const local=new Matrix4();
 for(const i of order){const n=source[i];local.compose(new Vector3(...n.t),new Quaternion(...n.r),new Vector3(...n.s));sourceRest[i]=parents[i]<0?local.clone():new Matrix4().multiplyMatrices(sourceRest[parents[i]],local);}
 for(const i of model.order){const n=model.rest[i];local.compose(new Vector3(...n.t),new Quaternion(...n.r),new Vector3(...n.s));targetRest[i]=model.parent[i]<0?local.clone():new Matrix4().multiplyMatrices(targetRest[model.parent[i]],local);}
 const sourceRestQ=sourceRest.map(m=>new Quaternion().setFromRotationMatrix(new Matrix4().extractRotation(m)).normalize());
 const targetRestQ=targetRest.map(m=>new Quaternion().setFromRotationMatrix(new Matrix4().extractRotation(m)).normalize());
 const names=new Map(model.gltf.nodes.map((n,i)=>[n.name,i]));
 const hip=names.get('Bip01 Pelvis'),srcHip=index.get('Bip01 Pelvis');
 const srcHipPos=new Vector3().setFromMatrixPosition(sourceRest[srcHip]);
 const tgtHipPos=new Vector3().setFromMatrixPosition(targetRest[hip]);
 const sourceFoot=sourceRest[index.get('Bip01 L Foot')].elements[13],targetFoot=targetRest[names.get('Bip01 L Foot')].elements[13];
 const heightRatio=(tgtHipPos.y-targetFoot)/(srcHipPos.y-sourceFoot);
 const hipInverse=model.parent[hip]<0?new Matrix4():targetRest[model.parent[hip]].clone().invert();
 const identity=new Quaternion(),parentQ=new Quaternion(),desired=new Quaternion();
 const sample=(ch,t,out)=>{
  const width=ch.path==='rotation'?4:3,ts=ch.times,vs=ch.values;
  let i=0;while(i<ts.length-2&&ts[i+1]<t)i++;
  if(t<=ts[0]){for(let c=0;c<width;c++)out[c]=vs[c];return;}
  if(t>=ts[ts.length-1]){for(let c=0;c<width;c++)out[c]=vs[vs.length-width+c];return;}
  const u=(t-ts[i])/(ts[i+1]-ts[i]);
  if(width===4)Quaternion.slerpFlat(out,0,vs,i*4,vs,(i+1)*4,u);
  else for(let c=0;c<width;c++)out[c]=vs[i*3+c]*(1-u)+vs[(i+1)*3+c]*u;
 };
 for(const clip of ACTION_CLIPS){
  const frames=Math.max(2,Math.ceil(clip.duration*30)+1),times=new Float32Array(frames);
  const animated=new Set(clip.channels.filter(c=>c.path==='rotation').map(c=>c.name));
  const mapped=model.order.filter(i=>animated.has(model.gltf.nodes[i].name));
  const tracks=new Map(mapped.map(i=>[i,new Float32Array(frames*4)])),translations=new Float32Array(frames*3);
  const sourceLocal=source.map(n=>({t:Float32Array.from(n.t),r:Float32Array.from(n.r),s:Float32Array.from(n.s)}));
  const sourceWorld=source.map(()=>new Matrix4()),targetQ=model.order.map(()=>new Quaternion()),sourceQ=source.map(()=>new Quaternion());
  const channels=clip.channels.map(ch=>({...ch,node:index.get(ch.name)}));
  for(let f=0;f<frames;f++){
   const time=clip.duration*f/(frames-1);times[f]=time;
   for(const ch of channels)sample(ch,time,sourceLocal[ch.node][ch.path==='rotation'?'r':'t']);
   for(const i of order){
    const n=sourceLocal[i];local.compose(v.fromArray(n.t),q.fromArray(n.r),s.fromArray(n.s));
    if(parents[i]<0)sourceWorld[i].copy(local);else sourceWorld[i].multiplyMatrices(sourceWorld[parents[i]],local);
    sourceQ[i].setFromRotationMatrix(new Matrix4().extractRotation(sourceWorld[i])).normalize();
   }
   for(const i of model.order){
    const p=model.parent[i],name=model.gltf.nodes[i].name,si=index.get(name);
    if(tracks.has(i)){
     desired.copy(sourceQ[si]).multiply(sourceRestQ[si].clone().invert()).multiply(targetRestQ[i]).normalize();
     parentQ.copy(p<0?identity:targetQ[p]).invert().multiply(desired).normalize();
     if(f>0){const a=tracks.get(i),o=(f-1)*4;if(a[o]*parentQ.x+a[o+1]*parentQ.y+a[o+2]*parentQ.z+a[o+3]*parentQ.w<0)parentQ.set(-parentQ.x,-parentQ.y,-parentQ.z,-parentQ.w);}
     parentQ.toArray(tracks.get(i),f*4);targetQ[i].copy(desired);
    }else targetQ[i].copy(p<0?identity:targetQ[p]).multiply(q.fromArray(model.rest[i].r)).normalize();
   }
   v.setFromMatrixPosition(sourceWorld[srcHip]).sub(srcHipPos).multiplyScalar(heightRatio);
   // Physics already supplies the jump's ballistic lift. Keep authored compression, not duplicate lift.
   if(clip.name==='jump_start')v.y=Math.min(0,v.y);
   v.x=Math.max(-.05,Math.min(.05,v.x));v.z=Math.max(-.05,Math.min(.05,v.z));
   v.add(tgtHipPos).applyMatrix4(hipInverse).toArray(translations,f*3);
  }
  const out={name:'action_'+clip.name,duration:clip.duration,
   channels:[...tracks].map(([node,values])=>({node,path:'rotation',times,values,step:false})),
   motion:{action:true,authored:true,source:'Quaternius Universal Animation Library',inPlace:true}};
  out.channels.push({node:hip,path:'translation',times,values:translations,step:false});
  for(const node of model.gltf.roots)for(const [path,key] of [['translation','t'],['rotation','r'],['scale','s']])
   out.channels.push({node,path,times:new Float32Array([0]),values:Float32Array.from(model.rest[node][key]),step:false});
  model.clips.set(out.name,out);
 }
}
