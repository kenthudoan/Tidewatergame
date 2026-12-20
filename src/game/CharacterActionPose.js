import { Matrix4, Quaternion, Vector3 } from '../engine/math/index.js';
import { installActionClips } from './CharacterActionClips.js';

const UP=new Vector3(0,1,0),RIGHT=new Vector3(1,0,0);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
// Actual full-body clips drive the pose; IK no longer invents a near-static swim/jump.
export class CharacterActionPose {
 constructor(model){
  this.model=model;installActionClips(model);
  this.state='grounded';this.weight=0;this.time=0;this.stateTime=0;this.airTime=0;
  this.wasAirborne=false;this.wasSwimming=false;this.landing=0;this.landTime=1;
  this.move=0;this.vertical=0;this.bodyPitch=0;this._riseDuration=.46;this._landingDuration=.4;
  this._swimming=false;this.layer=null;
  this.eye=new Vector3();this.v=new Vector3();this.q=new Quaternion();this.matrix=new Matrix4();
  const find=name=>model.gltf.nodes.findIndex(n=>n.name===name);
  this.pelvisIndex=find('Bip01 Pelvis');this.headIndex=find('Bip01 Head');
  this.eyes=['Bip01 LEye','Bip01 REye'].map(find).filter(i=>i>=0);
  this.feet=['Bip01 L Foot','Bip01 R Foot'].map(find);
  this._footFloor=Math.min(...this.feet.map(i=>model.world[i*16+13]));
 }
 update(dt,p,speed){
  dt=clamp(Number.isFinite(dt)?dt:0,0,.1);this.time+=dt;this.stateTime+=dt;
  speed=Number.isFinite(speed)?Math.max(0,speed):0;
  this.move+=(speed-this.move)*(1-Math.exp(-12*dt));
  this.vertical=Number.isFinite(p.velocity?.y)?p.velocity.y:0;
  const swimming=p.mode==='swim',air=p.mode==='walk'&&p.grounded===false;
  let next='grounded';
  if(swimming){
   const threshold=this.state==='swimming'?.12:.25;
   next=this.move>threshold?'swimming':'treading';this.airTime=0;this.landTime=1;
  }else if(air){
   if(!this.wasAirborne){this.airTime=0;this._riseDuration=clamp(Math.max(0,this.vertical)/9.81,.2,.65);}
   this.airTime+=dt;this.landTime=0;
   next=this.vertical>.12?'jump-rise':'jump-fall';
  }else if(this.wasAirborne&&!this.wasSwimming){
   this.landTime=0;this._landingDuration=this.move>.5?.28:.44;next='landing';
  }else if(this.state==='landing'&&this.landTime<this._landingDuration){
   this.landTime+=dt;next=this.landTime<this._landingDuration?'landing':'grounded';
  }
  if(next!==this.state){this.state=next;this.stateTime=0;}
  this.weight=next==='grounded'?0:1;
  this.landing=next==='landing'?Math.max(0,1-this.landTime/this._landingDuration):0;
  this.bodyPitch+=(swimming&&p.floating===false?clamp(-(p.pitch||0),-.6,.8)-this.bodyPitch:-this.bodyPitch)*(1-Math.exp(-8*dt));
  this.wasAirborne=air;this.wasSwimming=swimming;
 }
 select(){
  if(this.state==='grounded'){this.layer=null;return null;}
  const names={swimming:'action_swim',treading:'action_tread','jump-rise':'action_jump_start','jump-fall':'action_fall',landing:'action_land'};
  const name=names[this.state],loop=this.state==='swimming'||this.state==='treading'||this.state==='jump-fall';
  let layer=this.model.layers.find(l=>l.target===1&&l.clip.name===name);
  if(!layer)layer=this.model.play(name,{fade:this.state==='landing'?.07:.16,loop});
  layer.speed=this.state==='swimming'?clamp(this.move/1.5,.7,1.45):
   this.state==='jump-rise'?layer.clip.duration/this._riseDuration:
   this.state==='landing'?layer.clip.duration/this._landingDuration:1;
  this.layer=layer;return layer;
 }
 apply(){
  const m=this.model;
  // At contact/initial launch preserve the floor instead of hanging a crouched pose in the air.
  const contact=this.state==='landing'?1:this.state==='jump-rise'?Math.max(0,1-this.airTime/.12):0;
  if(contact<=0||this.pelvisIndex<0)return;
  const bottom=Math.min(...this.feet.map(i=>m.world[i*16+13]));
  const shift=clamp(bottom-this._footFloor,-.12,.5)*contact;
  const parent=m.parent[this.pelvisIndex];if(parent<0)return;
  this.matrix.fromArray(m.world,parent*16).invert();
  const e=this.matrix.elements;
  for(let k=0;k<3;k++)m.local[this.pelvisIndex].t[k]-=e[4+k]*shift;
  m.updatePoseWorld();
 }
 eyePoint(){
  this.eye.set(0,0,0);
  if(this.eyes.length){for(const i of this.eyes)this.eye.add(this.v.fromArray(this.model.world,i*16+12));this.eye.divideScalar(this.eyes.length);}
  else if(this.headIndex>=0)this.eye.fromArray(this.model.world,this.headIndex*16+12);
  else this.eye.set(0,1.6,0);
  return this.eye;
 }
 place(p){
  if(p.mode!=='swim')return;
  const g=this.model.group,yaw=g.userData.bodyYaw??g.rotation.y;
  // Swim_Fwd_Loop is already horizontal. Do NOT pitch an already-horizontal clip again.
  g.quaternion.setFromAxisAngle(UP,yaw).multiply(this.q.setFromAxisAngle(RIGHT,this.bodyPitch));
  const eye=this.eyePoint().multiply(g.scale).applyQuaternion(g.quaternion);
  g.position.set(p.position.x-eye.x,p.position.y+.162-eye.y,p.position.z-eye.z);
  g.updateMatrixWorld(true);
 }
}
