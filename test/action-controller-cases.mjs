// Real controller + avatar integration; no substitute locomotion/state machine.
export function runActionControllerCases({Player,SelfAvatar,CharacterActionPose,Vector3},model) {
 const check=(condition,message)=>{if(!condition)throw Error('action-controller: '+message);};
 const saved={modifier:model.poseModifier,position:model.group.position.clone(),rotation:model.group.quaternion.clone(),baseY:model.group.userData.baseY};
 const baseY=model.group.userData.baseY ?? model.group.position.y;
 model.group.userData.baseY=baseY;model.group.position.set(0,baseY,0);
 model.layers=[];model.play('idle_neutral_01',{fade:0});model.update(0);
 let floor=0,jump=false;
 const keys=new Set(),input={down:k=>keys.has(k),hit:k=>k==='jump'&&jump};
 const p=new Player({camera:{},input,terrain:{heightAt:()=>floor},
  colliders:{boxes:[],groundHeightAt:()=>-Infinity,resolveCapsule:()=>false},query:{allocate:()=>0},boat:{noBoat:true}});
 p.position.set(0,0,0);p.yaw=0;p.viewMode='third';p.grounded=true;p.waterH=-10;p.waterMean=-10;
 const avatar=Object.create(SelfAvatar.prototype);
 Object.assign(avatar,{app:{player:p,game:{rod:null},freeCam:false},model,
  spec:{clips:{idle:'idle_neutral_01',walk:'walk_neutral_01',run:'run_neutral_01',sprint:'run_fast_01'}},
  _poll:Infinity,_lastPosition:null,_facing:null,_motion:null,_arms:[],_hands:{weight:0,setRod(){}},_actions:new CharacterActionPose(model)});
 model.poseModifier=()=>avatar._actions.apply();
 const point=name=>{
  const i=model.gltf.nodes.findIndex(n=>n.name===name);
  return new Vector3().fromArray(model.world,i*16+12).applyMatrix4(model.group.matrixWorld);
 };
 const tick=()=>{p.mode==='swim'?p.updateSwim(1/60):p.updateWalk(1/60);avatar.update(1/60);model.group.updateMatrixWorld(true);};
 const states=new Set(),clips=new Set();let apex=0,minimumLandingHip=Infinity;
 for(let f=0;f<150;f++){
  jump=f===8;tick();states.add(avatar._actions.state);clips.add(model.current);apex=Math.max(apex,p.position.y);
  if(avatar._actions.state==='landing')minimumLandingHip=Math.min(minimumLandingHip,point('Bip01 Pelvis').y);
 }
 for(const name of ['action_jump_start','action_fall','action_land','idle_neutral_01'])check(clips.has(name),'missing '+name);
 check(apex>.9&&apex<1.2,'controller jump height changed');
 check(minimumLandingHip<.7,'landing lacks visible body compression');
 keys.add('forward');for(let f=0;f<120;f++)tick();
 check(model.current==='run_neutral_01','accepted run changed');
 keys.add('sprint');for(let f=0;f<120;f++)tick();
 check(model.current==='run_fast_01','accepted sprint changed');
 keys.delete('sprint');p.mode='swim';p.position.y=-.062;p.velocity.set(0,0,0);p.waterH=0;p.waterMean=0;p.floating=true;p.pitch=0;floor=-3;
 let low=Infinity,high=-Infinity,maxEyeError=0;
 for(let f=0;f<240;f++){
  tick();
  if(f>90){const hand=point('Bip01 L Hand').z-p.position.z;low=Math.min(low,hand);high=Math.max(high,hand);
   const eyes=point('Bip01 LEye').add(point('Bip01 REye')).multiplyScalar(.5);
   maxEyeError=Math.max(maxEyeError,Math.abs(eyes.y-(p.position.y+.162)));}
 }
 check(model.current==='action_swim','full controller does not select swim');
 check(high-low>.45,'controller swim lacks stroke excursion');
 check(maxEyeError<1e-5,'swim near-eye/feet origin regression');
 keys.clear();for(let f=0;f<240;f++)tick();
 check(model.current==='action_tread','stationary water state should tread, not freeze');
 model.poseModifier=saved.modifier;model.group.position.copy(saved.position);model.group.quaternion.copy(saved.rotation);model.group.userData.baseY=saved.baseY;model.group.updateMatrixWorld(true);
 return {states:[...states],clips:[...clips],apex,minimumLandingHip,strokeExcursion:high-low,maxEyeError};
}
