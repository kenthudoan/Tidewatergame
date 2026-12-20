import { Matrix4, Quaternion, Vector3 } from '../engine/math/index.js';
import { turnToward } from './CharacterLocomotion.js';

// One physical rig for both cameras. Camera distance/FOV never move the rod or bobber.
const UP = new Vector3(0,1,0);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export class FishingPose {
 constructor() {
  this.yaw=null; this.bodyYaw=null; this.pitch=0;
  this.frame=new Matrix4(); this.local=new Matrix4(); this.q=new Quaternion();
  this.x=new Vector3(); this.y=new Vector3(); this.z=new Vector3(); this.hand=new Vector3();
  this.one=new Vector3(1,1,1);
 }
 aimDirection(out) {
  const yaw=this.aimYaw ?? this.yaw ?? 0,pitch=this.pitch;
  return out.set(-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch));
 }
 compose(out, player, pose, elev, side, dt) {
  const yaw=Number.isFinite(player.yaw)?player.yaw:0;
  if(this.yaw===null){this.yaw=yaw;this.bodyYaw=yaw+Math.PI;this.pitch=clamp(player.pitch||0,-0.65,0.7);}
  this.yaw=turnToward(this.yaw,yaw,dt,7);
  this.bodyYaw=turnToward(this.bodyYaw,this.yaw+Math.PI,dt,5);
  // Never wind the arms around the torso when the mouse turns faster than the body.
  const rel=Math.atan2(Math.sin(this.yaw+Math.PI-this.bodyYaw),Math.cos(this.yaw+Math.PI-this.bodyYaw));
  const aimYaw=this.bodyYaw-Math.PI+clamp(rel,-0.65,0.65);
  this.aimYaw=aimYaw;
  this.pitch+=(clamp(player.pitch||0,-0.65,0.7)-this.pitch)*(1-Math.exp(-10*dt));
  const a=clamp(elev+this.pitch,-0.8,2.35);
  // Analytic orthonormal basis remains valid when the rod crosses vertical.
  this.y.set(-Math.sin(side)*Math.cos(a),Math.sin(a),-Math.cos(side)*Math.cos(a));
  this.x.set(Math.cos(side),0,-Math.sin(side));
  this.z.crossVectors(this.x,this.y).normalize();
  const lift=clamp((elev-0.8)*0.12,0,0.16);
  this.hand.set(clamp(pose.hand.x*0.55,0.065,0.13),1.34+lift+(pose.hand.y+0.06)*0.5,
   clamp(pose.hand.z*0.6,-0.33,-0.24));
  this.local.makeBasis(this.x,this.y,this.z).setPosition(this.hand.addScaledVector(this.y,-0.405));
  // Deck position is defined by the player's eye; walking uses the controller feet.
  const origin=player.position;
  this.hand.copy(origin);
  if(player.mode==='deck'&&player.eyePos)this.hand.copy(player.eyePos).addScaledVector(UP,-1.6);
  this.frame.compose(this.hand,this.q.setFromAxisAngle(UP,aimYaw),this.one);
  out.multiplyMatrices(this.frame,this.local);
  return out;
 }
}
export function rodGripTargets(matrix, crank, right, left, reelBlend = 1) {
 right.set(0,0.405,0).applyMatrix4(matrix); // authored grasp socket is the cylinder centre, not an open-palm landmark
 // Same crank pivot, rotation and knob centre as FishingRod's vertex shader.
 const blend=clamp(reelBlend,0,1);
 left.set(-0.05775*blend,0.18+(0.327-0.052*Math.cos(crank)-0.18)*blend,(-0.092-0.052*Math.sin(crank))*blend).applyMatrix4(matrix);
}
