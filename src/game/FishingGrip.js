import { Matrix4, Vector3 } from '../engine/math/index.js';
import { GRASP_POSES } from './FishingGripPoses.js';

// Preserve a complete authored hand pose. Do not curl each joint independently
// to minimise a point-to-cylinder error: that produced compressed, intersecting fists.
export function calibrateGrip(model,hand,palm,align,side,across) {
 const profile=model.gltf.characterMotionProfile||'m',pose=GRASP_POSES[profile]?.[side];
 if(!pose)throw Error('Missing authored grasp profile '+profile+'/'+side);
 const fingers=[],saved=[];
 for(const [suffix,rotation] of Object.entries(pose)){
  const id=model.gltf.nodes.findIndex(n=>n.name==='Bip01 '+side+' '+suffix);
  if(id<0)continue;
  saved.push({id,r:Float32Array.from(model.local[id].r)});
  fingers.push({id,rotation:Float32Array.from(rotation)});
  model.local[id].r.set(rotation);
 }
 model.updatePoseWorld();
 const inverse=new Matrix4().fromArray(model.world,hand*16).invert(),pts=[];
 const point=name=>{
  const i=model.gltf.nodes.findIndex(n=>n.name==='Bip01 '+side+' '+name);
  return i<0?null:new Vector3().fromArray(model.world,i*16+12).applyMatrix4(inverse);
 };
 const middle=point('Finger2'),forward=middle.clone().normalize(),normal=new Vector3().crossVectors(across,forward).normalize();
 for(const d of [1,2,3]){
  const v=[point('Finger'+d),point('Finger'+d+'1'),point('Finger'+d+'2')];
  if(v.some(x=>!x))continue;
  const [a,b,c]=v.map(p=>({x:p.dot(forward),y:p.dot(normal)}));
  const det=2*(a.x*(b.y-c.y)+b.x*(c.y-a.y)+c.x*(a.y-b.y));if(Math.abs(det)<1e-5)continue;
  const aa=a.x*a.x+a.y*a.y,bb=b.x*b.x+b.y*b.y,cc=c.x*c.x+c.y*c.y;
  const x=(aa*(b.y-c.y)+bb*(c.y-a.y)+cc*(a.y-b.y))/det;
  const y=(aa*(c.x-b.x)+bb*(a.x-c.x)+cc*(b.x-a.x))/det;
  if(Number.isFinite(x)&&Number.isFinite(y)&&x>middle.length()*.5&&x<middle.length()*1.8)
   pts.push(new Vector3().copy(forward).multiplyScalar(x).addScaledVector(normal,y).addScaledVector(across,middle.dot(across)));
 }
 const center=pts.length?pts.reduce((s,p)=>s.add(p),new Vector3()).divideScalar(pts.length):middle.clone().multiplyScalar(.95);
 // Immutable rotations + socket; original clip pose is restored before normal playback.
 for(const {id,r} of saved)model.local[id].r.set(r);
 model.updatePoseWorld();
 return {fingers,center,stats:{source:'Rocketbox authored bag grasp',profile,side,mirrored:(profile==='m'?side==='R':side==='L'),circles:pts.length}};
}
