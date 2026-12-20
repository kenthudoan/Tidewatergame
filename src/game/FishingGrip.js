import { Matrix4, Quaternion, Vector3 } from '../engine/math/index.js';

// Fit bounded finger flexion ONCE at load to the grip cylinder / crank knob.
// The result is a static additive grasp pose; no optimisation is done per frame.
export function calibrateGrip(model,hand,palm,align,side,across) {
 const find=name=>model.gltf.nodes.findIndex(n=>n.name==='Bip01 '+side+' '+name);
 const matrix=new Matrix4(),handMatrix=new Matrix4().fromArray(model.world,hand*16);
 const handInverse=handMatrix.clone().invert();
 const handQ=new Quaternion().setFromRotationMatrix(new Matrix4().extractRotation(handMatrix)).normalize();
 const scale=Math.hypot(model.world[hand*16],model.world[hand*16+1],model.world[hand*16+2])*Math.abs(model.group.scale.x);
 const offset=new Vector3(side==='R'?.018:0,0,0).sub(palm.clone().multiplyScalar(scale).applyQuaternion(align));
 const result=[],stats=[];
 const root=new Matrix4(),local=new Matrix4(),q=new Quaternion(),turn=new Quaternion(),point=new Vector3();
 const rodPoint=v=>v.multiplyScalar(scale).applyQuaternion(align).add(offset);
 const axisWorld=across.clone().applyQuaternion(handQ);
 const radius=side==='R'?.024:.014;
 const surfaceDistance=p=>{
  if(side==='R')return Math.hypot(p.x,p.z);
  const x=Math.max(-.012,Math.min(.012,p.x));
  return Math.hypot(p.x-x,p.y,p.z);
 };
 for(let digit=0;digit<5;digit++){
  const ids=[0,1,2].map(j=>find('Finger'+digit+(j?j:'')));
  if(ids.some(i=>i<0))continue;
  const axes=[];
  let common=axisWorld;
  if(digit===0){
   const a=new Vector3().fromArray(model.world,ids[0]*16+12).applyMatrix4(handInverse);
   const z=new Vector3().fromArray(model.world,ids[2]*16+12).applyMatrix4(handInverse);
   const axis=z.clone().sub(a).cross(palm.clone().sub(z));
   if(axis.lengthSq()>1e-8)common=axis.normalize().applyQuaternion(handQ);
  }
  for(const id of ids){
   matrix.fromArray(model.world,id*16);
   const invQ=new Quaternion().setFromRotationMatrix(new Matrix4().extractRotation(matrix)).normalize().invert();
   axes.push(common.clone().applyQuaternion(invQ).normalize());
  }
  const tipNode=ids[2],parentNode=ids[1];
  const tipWorld=new Vector3().fromArray(model.world,tipNode*16+12);
  const parentWorld=new Vector3().fromArray(model.world,parentNode*16+12);
  const tipLocal=tipWorld.clone().addScaledVector(tipWorld.clone().sub(parentWorld),.65)
   .applyMatrix4(new Matrix4().fromArray(model.world,tipNode*16).invert());
  const nodes=ids.map(i=>model.local[i]),positions=ids.map(()=>new Vector3());
  function cost(angles){
   root.identity();
   for(let j=0;j<3;j++){
    const n=nodes[j];q.fromArray(n.r).multiply(turn.setFromAxisAngle(axes[j],angles[j]));
    local.compose(new Vector3(...n.t),q,new Vector3(...n.s));root.multiply(local);
    positions[j].setFromMatrixPosition(root);rodPoint(positions[j]);
   }
   point.copy(tipLocal).applyMatrix4(root);rodPoint(point);
   let sum=0;
   for(const p of [positions[1],positions[2],point]){
    const distance=surfaceDistance(p);
    sum+=(distance-radius)**2;
    if(distance<radius*.6)sum+=12*(radius*.6-distance)**2;
   }
   // Penalise a phalanx passing through the core between its knuckles.
   for(const [a,b] of [[positions[1],positions[2]],[positions[2],point]]){
    const mid=new Vector3().addVectors(a,b).multiplyScalar(.5),d=surfaceDistance(mid);
    if(d<radius*.55)sum+=15*(radius*.55-d)**2;
   }
   const bend=angles.reduce((s,x)=>s+Math.abs(x),0);
   return sum+Math.max(0,bend-2.8)**2*.001+angles.reduce((s,x)=>s+x*x,0)*.000006;
  }
  const before=cost([0,0,0]);let best=[0,0,0],bestCost=before;
  for(const sign of [-1,1]){
   const values=[0,0,0],limits=digit===0?[.75,1,.75]:[1.15,1.35,.85];
   for(let pass=0;pass<3;pass++)for(let j=0;j<3;j++){
    let angle=values[j],low=cost(values);
    for(let k=0;k<=6;k++){
     const candidate=sign*limits[j]*k/6,old=values[j];values[j]=candidate;
     const score=cost(values);values[j]=old;
     if(score<low){low=score;angle=candidate;}
    }
    values[j]=angle;
   }
   const score=cost(values);if(score<bestCost){best=values.slice();bestCost=score;}
  }
  ids.forEach((id,j)=>result.push({id,axis:axes[j],angle:best[j]}));
  stats.push({digit,before,after:bestCost});
 }
 return {fingers:result,stats};
}
