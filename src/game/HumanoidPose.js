import { Matrix4, Quaternion, Vector3 } from '../engine/math/index.js';

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const UP=new Vector3(0,1,0);
function point(model,index,out){return out.fromArray(model.world,index*16+12);}
function rotation(model,index,out,matrix){
 if(index<0)return out.identity();
 matrix.fromArray(model.world,index*16);
 const e=matrix.elements;
 for(let c=0;c<3;c++){const o=c*4,s=Math.hypot(e[o],e[o+1],e[o+2])||1;for(let k=0;k<3;k++)e[o+k]/=s;}
 return out.setFromRotationMatrix(matrix).normalize();
}
// Analytic two-bone IK, evaluated on the blended pose BEFORE the single GPU upload.
export class ArmIK {
 constructor(model,side){
  this.model=model;this.side=side;
  const find=s=>model.gltf.nodes.findIndex(n=>n.name==='Bip01 '+side+' '+s);
  this.upper=find('UpperArm');this.lower=find('Forearm');this.hand=find('Hand');
  this.valid=this.upper>=0&&this.lower>=0&&this.hand>=0;
  this.a=new Vector3();this.b=new Vector3();this.c=new Vector3();this.dir=new Vector3();
  this.bend=new Vector3();this.elbow=new Vector3();this.target=new Vector3();this.old=new Vector3();this.next=new Vector3();
  this.q=new Quaternion();this.parentQ=new Quaternion();this.delta=new Quaternion();this.localQ=new Quaternion();this.matrix=new Matrix4();
 }
 setWorldRotation(index,desired,weight=1){
  const m=this.model;
  rotation(m,m.parent[index],this.parentQ,this.matrix).invert();
  this.localQ.multiplyQuaternions(this.parentQ,desired).normalize();
  this.q.fromArray(m.local[index].r).slerp(this.localQ,weight).normalize().toArray(m.local[index].r);
 }
 aim(index,from,to,weight){
  this.delta.setFromUnitVectors(this.old.copy(from).normalize(),this.next.copy(to).normalize());
  rotation(this.model,index,this.q,this.matrix);
  this.delta.multiply(this.q);
  this.setWorldRotation(index,this.delta,weight);
  this.model.updatePoseWorld();
 }
 solve(target,pole,weight=1,handRotation=null){
  if(!this.valid||weight<=0)return 0;
  const m=this.model;
  point(m,this.upper,this.a);point(m,this.lower,this.b);point(m,this.hand,this.c);
  const l1=this.a.distanceTo(this.b),l2=this.b.distanceTo(this.c);
  if(l1<1e-5||l2<1e-5)return Infinity;
  this.dir.subVectors(target,this.a);const raw=this.dir.length();
  if(raw<1e-6)this.dir.set(0,0,1);else this.dir.divideScalar(raw);
  const distance=clamp(raw,Math.abs(l1-l2)+1e-4,l1+l2-1e-4);
  this.target.copy(this.a).addScaledVector(this.dir,distance);
  this.bend.subVectors(pole,this.a).addScaledVector(this.dir,-this.bend.dot(this.dir));
  if(this.bend.lengthSq()<1e-8)this.bend.copy(UP).addScaledVector(this.dir,-UP.dot(this.dir));
  if(this.bend.lengthSq()<1e-8)this.bend.set(1,0,0);
  this.bend.normalize();
  const along=(l1*l1-l2*l2+distance*distance)/(2*distance),height=Math.sqrt(Math.max(0,l1*l1-along*along));
  this.elbow.copy(this.a).addScaledVector(this.dir,along).addScaledVector(this.bend,height);
  this.old.subVectors(this.b,this.a);this.next.subVectors(this.elbow,this.a);
  this.aim(this.upper,this.old,this.next,weight);
  point(m,this.lower,this.b);point(m,this.hand,this.c);
  this.old.subVectors(this.c,this.b);this.next.subVectors(this.target,this.b);
  this.aim(this.lower,this.old,this.next,weight);
  if(handRotation){this.setWorldRotation(this.hand,handRotation,weight);m.updatePoseWorld();}
  point(m,this.hand,this.c);
  return this.c.distanceTo(target);
 }
}
export class FishingHands {
 constructor(model){
  this.model=model;this.weight=0;this.rod=null;
  this.inverse=new Matrix4();this.matrix=new Matrix4();this.basis=new Matrix4();
  this.rodQ=new Quaternion();this.groupQ=new Quaternion();this.q=new Quaternion();this.q2=new Quaternion();
  this.pos=new Vector3();this.scale=new Vector3();this.target=new Vector3();this.pole=new Vector3();
  this.forward=new Vector3();this.across=new Vector3();this.normal=new Vector3();this.offset=new Vector3();
  this.right=new Vector3();this.left=new Vector3();this.errors={R:0,L:0};
  this.arms=['R','L'].map(side=>{
   const ik=new ArmIK(model,side);const palm=new Vector3();const align=new Quaternion();const fingers=[];
   if(ik.valid){
    const find=s=>model.gltf.nodes.findIndex(n=>n.name==='Bip01 '+side+' '+s);
    const middle=find('Finger2'),index=find('Finger1'),little=find('Finger4');
    rotation(model,ik.hand,this.q,this.matrix);
    const inv=this.q.clone().invert();
    const wrist=point(model,ik.hand,new Vector3());
    const mid=middle>=0?point(model,middle,new Vector3()):wrist.clone().add(new Vector3(0,-0.06,0));
    const idx=index>=0?point(model,index,new Vector3()):mid.clone().add(new Vector3(0,0,0.03));
    const pink=little>=0?point(model,little,new Vector3()):mid.clone().add(new Vector3(0,0,-0.03));
    const handScale=Math.hypot(model.world[ik.hand*16],model.world[ik.hand*16+1],model.world[ik.hand*16+2])||1;
    palm.copy(mid).sub(wrist).applyQuaternion(inv).multiplyScalar(0.65/handScale);
    this.forward.copy(mid).sub(wrist).normalize().applyQuaternion(inv);
    this.across.copy(idx).sub(pink).normalize().applyQuaternion(inv);
    this.across.addScaledVector(this.forward,-this.across.dot(this.forward)).normalize();
    this.normal.crossVectors(this.across,this.forward).normalize();
    this.basis.makeBasis(this.across,this.forward,this.normal);
    // Hand-space palm frame -> rod-space palm frame. No model-specific Euler offsets.
    align.setFromRotationMatrix(this.basis).invert();
    const desiredAcross=side==='R'?new Vector3(0,1,0):new Vector3(-1,0,0);
    const desiredForward=new Vector3(0,0,-1);
    this.normal.crossVectors(desiredAcross,desiredForward);
    this.basis.makeBasis(desiredAcross,desiredForward,this.normal);
    align.premultiply(this.q2.setFromRotationMatrix(this.basis));
    for(let f=1;f<=4;f++)for(let joint=0;joint<3;joint++){
     const id=find('Finger'+f+(joint?joint:''));
     if(id<0)continue;
     const axis=this.across.clone().applyQuaternion(this.q);
     rotation(model,id,this.q2,this.matrix).invert();axis.applyQuaternion(this.q2).normalize();
     fingers.push({id,axis,angle:(side==='R'?1:-1)*(joint?0.95:0.6)});
    }
   }
   return {side,ik,palm,align,fingers};
  });
 }
 setRod(rod,dt,enabled){
  this.rod=rod;
  const goal=enabled?1:0;
  this.weight+=(goal-this.weight)*(1-Math.exp(-14*Math.max(0,dt)));
  if(Math.abs(this.weight-goal)<0.001)this.weight=goal;
 }
 apply(){
  const m=this.model,r=this.rod,w=this.weight;
  if(!r||w<=0||!r.gripTargets)return;
  this.inverse.copy(m.group.matrixWorld).invert();
  r.gripTargets(this.right,this.left);
  this.matrix.copy(r.rodMesh.matrix);this.matrix.decompose(this.pos,this.rodQ,this.scale);
  m.group.matrixWorld.decompose(this.pos,this.groupQ,this.scale);this.groupQ.invert();
  this.rodQ.premultiply(this.groupQ).normalize();
  for(const arm of this.arms){
   const {side,ik,palm,align,fingers}=arm;if(!ik.valid)continue;
   this.q.multiplyQuaternions(this.rodQ,align).normalize();
   this.target.copy(side==='R'?this.right:this.left).applyMatrix4(this.inverse);
   const hs=Math.hypot(m.world[ik.hand*16],m.world[ik.hand*16+1],m.world[ik.hand*16+2]);
   this.offset.copy(palm).multiplyScalar(hs).applyQuaternion(this.q);
   this.target.sub(this.offset);
   point(m,ik.upper,this.pole);
   this.pole.x+=side==='R'?-0.3:0.3;this.pole.y-=0.35;this.pole.z+=0.12;
   this.errors[side]=ik.solve(this.target,this.pole,w,this.q);
   for(const f of fingers){
    this.q.fromArray(m.local[f.id].r);this.q2.setFromAxisAngle(f.axis,f.angle*w);
    this.q.multiply(this.q2).normalize().toArray(m.local[f.id].r);
   }
  }
 }
}
