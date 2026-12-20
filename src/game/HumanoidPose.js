import { calibrateGrip } from './FishingGrip.js';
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
  this.neutralWrist=this.valid?new Quaternion().fromArray(model.local[this.hand].r).normalize():new Quaternion();
  this.twistAxis=new Vector3();this.twistQ=new Quaternion();this.wristError=0;
  this.a=new Vector3();this.b=new Vector3();this.c=new Vector3();this.dir=new Vector3();
  this.bend=new Vector3();this.elbow=new Vector3();this.target=new Vector3();this.old=new Vector3();this.next=new Vector3();
  this.upperAxis=new Vector3();this.lowerDir=new Vector3();this.rollDelta=new Quaternion();this.rollResult=new Quaternion();this.rollCorrection=new Quaternion();
  this.idealDir=new Vector3();this.perp=new Vector3();this.anatomical=new Vector3();this.candidate=new Vector3();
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
  if(handRotation && height>1e-5){
   // Choose the elbow on the two-sphere intersection that keeps the wrist near neutral.
   // Position-only IK with an arbitrary elbow pole was leaving 140–180 degree wrist rotations.
   this.delta.copy(handRotation).multiply(this.neutralWrist.clone().invert());
   this.idealDir.fromArray(m.local[this.hand].t).normalize().applyQuaternion(this.delta).normalize();
   this.anatomical.copy(this.bend);
   this.perp.crossVectors(this.dir,this.bend).normalize();
   const sideSign=this.side==='R'?-1:1;
   const score=angle=>{
    const c=Math.cos(angle),s=Math.sin(angle);
    this.candidate.copy(this.a).addScaledVector(this.dir,along)
     .addScaledVector(this.anatomical,height*c).addScaledVector(this.perp,height*s);
    const dx=this.target.x-this.candidate.x,dy=this.target.y-this.candidate.y,dz=this.target.z-this.candidate.z;
    const orient=1-(dx*this.idealDir.x+dy*this.idealDir.y+dz*this.idealDir.z)/l2;
    const inside=Math.max(0,.07-sideSign*this.candidate.x),behind=Math.max(0,-.10-this.candidate.z);
    const high=Math.max(0,this.candidate.y-(this.a.y-.10));
    return orient+28*inside*inside+24*behind*behind+35*high*high+.06*(1-c);
   };
   let best=0,value=Infinity;
   for(let i=0;i<32;i++){const angle=i*Math.PI*2/32,v=score(angle);if(v<value){value=v;best=angle;}}
   let step=Math.PI*2/32;
   for(let pass=0;pass<5;pass++){step*=.5;for(const angle of [best-step,best+step]){const v=score(angle);if(v<value){value=v;best=angle;}}}
   this.bend.copy(this.anatomical).multiplyScalar(Math.cos(best)).addScaledVector(this.perp,Math.sin(best));
  }
  this.elbow.copy(this.a).addScaledVector(this.dir,along).addScaledVector(this.bend,height);
  this.old.subVectors(this.b,this.a);this.next.subVectors(this.elbow,this.a);
  this.aim(this.upper,this.old,this.next,weight);
  point(m,this.lower,this.b);point(m,this.hand,this.c);
  this.old.subVectors(this.c,this.b);this.next.subVectors(this.target,this.b);
  this.aim(this.lower,this.old,this.next,weight);
  if(handRotation){
   // Share axial rotation between shoulder/upper arm and forearm. A single wrist
   // rotation collapses the cuff; a single 150-degree forearm roll collapses the sleeve.
   point(m,this.upper,this.a);point(m,this.lower,this.b);point(m,this.hand,this.c);
   this.upperAxis.subVectors(this.b,this.a).normalize();
   this.lowerDir.subVectors(this.c,this.b).normalize();
   rotation(m,this.lower,this.localQ,this.matrix);
   const desiredForearm=handRotation.clone().multiply(this.neutralWrist.clone().invert()).normalize();
   const currentUpper=new Quaternion();rotation(m,this.upper,currentUpper,this.matrix);
   const score=angle=>{
    this.rollDelta.setFromAxisAngle(this.upperAxis,angle);
    this.old.copy(this.lowerDir).applyQuaternion(this.rollDelta);
    this.rollCorrection.setFromUnitVectors(this.old,this.lowerDir);
    this.rollResult.copy(this.rollCorrection).multiply(this.rollDelta).multiply(this.localQ).normalize();
    this.delta.copy(desiredForearm).multiply(this.rollResult.clone().invert()).normalize();
    if(this.delta.w<0)this.delta.set(-this.delta.x,-this.delta.y,-this.delta.z,-this.delta.w);
    const p=this.delta.x*this.lowerDir.x+this.delta.y*this.lowerDir.y+this.delta.z*this.lowerDir.z;
    const twist=2*Math.atan2(p,this.delta.w);
    return twist*twist+.35*angle*angle+6*Math.max(0,Math.abs(twist)-1.6)**2;
   };
   let best=0,value=score(0);
   for(let i=-12;i<=12;i++){const angle=i*1.5/12,v=score(angle);if(v<value){best=angle;value=v;}}
   this.rollDelta.setFromAxisAngle(this.upperAxis,best).multiply(currentUpper);
   this.setWorldRotation(this.upper,this.rollDelta,weight);m.updatePoseWorld();
   point(m,this.lower,this.b);point(m,this.hand,this.c);
   this.old.subVectors(this.c,this.b);this.next.subVectors(this.target,this.b);
   this.aim(this.lower,this.old,this.next,weight);
   this.upperArmTwist=best;
   // Put pronation/supination into the forearm rather than twisting only the wrist/cuff.
   point(m,this.lower,this.b);point(m,this.hand,this.c);
   this.twistAxis.subVectors(this.c,this.b).normalize();
   rotation(m,this.lower,this.q,this.matrix);
   this.delta.copy(handRotation).multiply(this.neutralWrist.clone().invert()).multiply(this.q.clone().invert()).normalize();
   if(this.delta.w<0)this.delta.set(-this.delta.x,-this.delta.y,-this.delta.z,-this.delta.w);
   const projection=this.delta.x*this.twistAxis.x+this.delta.y*this.twistAxis.y+this.delta.z*this.twistAxis.z;
   const angle=clamp(2*Math.atan2(projection,this.delta.w),-1.65,1.65);
   this.forearmTwist=angle;
   this.twistQ.setFromAxisAngle(this.twistAxis,angle).multiply(this.q);
   this.setWorldRotation(this.lower,this.twistQ,weight);m.updatePoseWorld();
   this.setWorldRotation(this.hand,handRotation,weight);m.updatePoseWorld();
   this.wristError=new Quaternion().fromArray(m.local[this.hand].r).angleTo(this.neutralWrist);
  }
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
   const ik=new ArmIK(model,side);const palm=new Vector3();const align=new Quaternion();const supportAlign=new Quaternion();const fingers=[];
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
    supportAlign.copy(align);
    const desiredAcross=side==='R'?new Vector3(0,1,0):new Vector3(-1,0,0);
    const desiredForward=side==='R'?new Vector3(-1,0,0):new Vector3(0,1,0);
    this.normal.crossVectors(desiredAcross,desiredForward);
    this.basis.makeBasis(desiredAcross,desiredForward,this.normal);
    align.premultiply(this.q2.setFromRotationMatrix(this.basis));
    if(side==='L'){
     this.basis.makeBasis(new Vector3(0,1,0),new Vector3(1,0,0),new Vector3(0,0,-1));
     supportAlign.premultiply(this.q2.setFromRotationMatrix(this.basis));
    }else supportAlign.copy(align);
    const grasp=calibrateGrip(model,ik.hand,palm,align,side,this.across);
    fingers.push(...grasp.fingers);palm.copy(grasp.center);ik.graspStats=grasp.stats;
   }
   return {side,ik,palm,align,supportAlign,fingers};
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
   const {side,ik,palm,align,supportAlign,fingers}=arm;if(!ik.valid)continue;
   this.q2.copy(supportAlign).slerp(align,side==='L'?(r.leftGripBlend??1):1);
   this.q.multiplyQuaternions(this.rodQ,this.q2).normalize();
   this.target.copy(side==='R'?this.right:this.left).applyMatrix4(this.inverse);
   const hs=Math.hypot(m.world[ik.hand*16],m.world[ik.hand*16+1],m.world[ik.hand*16+2]);
   this.offset.copy(palm).multiplyScalar(hs).applyQuaternion(this.q);
   this.target.sub(this.offset);
   point(m,ik.upper,this.pole);
   this.pole.x+=side==='R'?-0.3:0.3;this.pole.y-=0.35;this.pole.z+=0.12;
   this.errors[side]=ik.solve(this.target,this.pole,w,this.q);
   for(const f of fingers){
    this.q.fromArray(m.local[f.id].r).slerp(this.q2.fromArray(f.rotation),w).normalize().toArray(m.local[f.id].r);
   }
  }
 }
}
