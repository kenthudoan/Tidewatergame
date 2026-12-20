import { Matrix4, Quaternion, Vector3 } from '../engine/math/index.js';

const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const ease=(rate,dt)=>1-Math.exp(-rate*Math.max(0,dt));
const UP=new Vector3(0,1,0),RIGHT=new Vector3(1,0,0);
function position(m,i,v){return v.fromArray(m.world,i*16+12);}
function worldRotation(m,i,q,matrix){
 if(i<0)return q.identity();
 matrix.fromArray(m.world,i*16);matrix.extractRotation(matrix);
 return q.setFromRotationMatrix(matrix).normalize();
}
// Procedural fallback ONLY for missing jump/swim clips. Accepted grounded gaits are untouched.
// Controller coordinates mean feet on land, but a near-eye float point while swimming.
export class CharacterActionPose {
 constructor(model){
  this.model=model;this.state='grounded';this.time=0;this.weight=0;this.swim=0;
  this.airTime=0;this.landTime=1;this.wasAirborne=false;this.landing=0;
  this.move=0;this.vertical=0;this.bodyPitch=0;
  this.v=new Vector3();this.from=new Vector3();this.to=new Vector3();
  this.q=new Quaternion();this.pq=new Quaternion();this.delta=new Quaternion();this.matrix=new Matrix4();
  this.pelvisIndex=model.gltf.nodes.findIndex(n=>n.name==='Bip01 Pelvis');
  this.head=new Vector3();this.headIndex=model.gltf.nodes.findIndex(n=>n.name==='Bip01 Head');
  this.eyes=['Bip01 LEye','Bip01 REye'].map(name=>model.gltf.nodes.findIndex(n=>n.name===name)).filter(i=>i>=0);
  this.chains={};
  for(const side of ['L','R'])for(const part of ['arm','leg']){
   const names=part==='arm'?['UpperArm','Forearm','Hand']:['Thigh','Calf','Foot'];
   this.chains[side+part]=names.map(n=>model.gltf.nodes.findIndex(x=>x.name==='Bip01 '+side+' '+n));
  }
 }
 update(dt,p,speed){
  dt=clamp(Number.isFinite(dt)?dt:0,0,0.1);this.time+=dt;
  const swimming=p.mode==='swim',airborne=p.mode==='walk'&&p.grounded===false;
  this.move=clamp(speed/1.5,0,1);this.vertical=Number.isFinite(p.velocity?.y)?p.velocity.y:0;
  if(airborne){this.airTime+=dt;this.landTime=0;}
  else if(this.wasAirborne&&!swimming){this.landTime=0;}
  else this.landTime+=dt;
  this.landing=!swimming&&!airborne?Math.max(0,1-this.landTime/.22):0;
  this.state=swimming?(this.move>.15?'swimming':'treading'):airborne?(this.vertical>0?'jump-rise':'jump-fall'):this.landing>0?'landing':'grounded';
  const active=swimming||airborne||this.landing>0;
  this.weight+=(Number(active)-this.weight)*ease(16,dt);
  if(this.weight<.001)this.weight=0;
  this.swim+=(Number(swimming)-this.swim)*ease(10,dt);
  this.bodyPitch+=(swimming?(.16+this.move*.95)+(p.floating===false?clamp(-p.pitch||0,-.2,.45):0)-this.bodyPitch:-this.bodyPitch)*ease(9,dt);
  this.wasAirborne=airborne;
  if(!airborne)this.airTime=0;
 }
 aim(a,b,dir,weight){
  if(a<0||b<0)return;
  const m=this.model;
  position(m,b,this.from).sub(position(m,a,this.v)).normalize();
  this.to.copy(dir).normalize();
  this.delta.setFromUnitVectors(this.from,this.to);
  worldRotation(m,a,this.q,this.matrix);
  this.delta.multiply(this.q);
  worldRotation(m,m.parent[a],this.pq,this.matrix).invert();
  this.delta.premultiply(this.pq).normalize();
  this.q.fromArray(m.local[a].r).slerp(this.delta,weight).normalize().toArray(m.local[a].r);
  m.updatePoseWorld();
 }
 apply(){
  const m=this.model,w=this.weight;if(w<=0)return;
  const swim=this.state==='swimming'||this.state==='treading',phase=this.time*(swim?3.6:2);
  const landing=this.state==='landing';
  const footY=()=>Math.min(...['L','R'].map(s=>m.world[this.chains[s+'leg'][2]*16+13]));
  const before=landing?footY():0;
  for(const side of ['L','R']){
   const sign=side==='L'?1:-1,shift=side==='L'?0:Math.PI,s=Math.sin(phase+shift);
   const leg=this.chains[side+'leg'],arm=this.chains[side+'arm'];
   if(swim){
    // Bounded alternating scull/flutter; the body frame supplies the forward lean.
    this.aim(arm[0],arm[1],this.to.set(sign*(.4+.1*Math.cos(phase)), -.45+.2*this.move, .48+.16*s),w);
    this.aim(arm[1],arm[2],this.to.set(sign*.1,-.12,.85+.08*s),w);
    this.aim(leg[0],leg[1],this.to.set(sign*.08,-1,.18*s*(.3+this.move)),w);
    this.aim(leg[1],leg[2],this.to.set(0,-1,-.16-.16*Math.max(0,-s)),w);
   }else{
    const tuck=this.state==='jump-rise'?clamp(this.vertical/4.6,.15,1)*.55:this.state==='jump-fall'?.2:.35*this.landing;
    this.aim(leg[0],leg[1],this.to.set(sign*.1,-1,tuck),w);
    this.aim(leg[1],leg[2],this.to.set(0,-1,-tuck*.85),w);
    this.aim(arm[0],arm[1],this.to.set(sign*.3,-.8,-.15),w*.7);
    this.aim(arm[1],arm[2],this.to.set(sign*.08,-.65,.45),w*.7);
   }
  }
  if(landing && this.pelvisIndex>=0){
   // Keep the lowest foot at its base-pose floor while knees absorb the landing.
   const drop=Math.max(0,footY()-before),parent=m.parent[this.pelvisIndex];
   if(parent>=0&&drop>0){
    this.matrix.fromArray(m.world,parent*16).invert();const e=this.matrix.elements;
    for(let k=0;k<3;k++)m.local[this.pelvisIndex].t[k]-=e[4+k]*drop;
    m.updatePoseWorld();
   }
  }
 }
 eyePoint(){
  this.head.set(0,0,0);
  if(this.eyes.length){for(const i of this.eyes)this.head.add(position(this.model,i,this.v));this.head.divideScalar(this.eyes.length);}
  else if(this.headIndex>=0)position(this.model,this.headIndex,this.head);
  else this.head.set(0,1.6,0);
  return this.head;
 }
 place(p){
  if(p.mode!=='swim')return;
  // The controller's swim eye is position.y + 0.162, not the character's foot origin.
  const g=this.model.group;
  const yaw=presentationYaw(g),pitch=this.bodyPitch;
  g.quaternion.setFromAxisAngle(UP,yaw).multiply(this.q.setFromAxisAngle(RIGHT,pitch));
  const eye=this.eyePoint().multiply(g.scale).applyQuaternion(g.quaternion);
  g.position.set(p.position.x-eye.x,p.position.y+.162-eye.y,p.position.z-eye.z);
  g.updateMatrixWorld(true);
 }
}
function presentationYaw(group){return group.userData.bodyYaw ?? group.rotation.y;}
