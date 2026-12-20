// Real controller/update methods with deterministic terrain/input fixtures; no renderer.
export function runControllerCases({Player,SelfAvatar,VillagerAgent,Vector3,Group},model) {
 const check=(ok,message)=>{if(!ok)throw Error('controller: '+message);};
 const keys=new Set(),terrain={heightAt:()=>0};
 const colliders={groundHeightAt:()=>-Infinity,block:false,resolveCapsule(p){if(this.block&&p.z<-.1){p.z=-.1;return true;}return false;}};
 const player=new Player({camera:{},input:{down:k=>keys.has(k),hit:()=>false},terrain,colliders,query:{allocate:()=>0},boat:{noBoat:true}});
 player.position.set(0,0,0);player.yaw=0;player.viewMode='third';player.waterH=-10;player.waterMean=-10;player.grounded=true;
 const avatar=Object.create(SelfAvatar.prototype);
 Object.assign(avatar,{app:{player,game:{rod:null},freeCam:false},model,
  spec:{clips:{idle:'idle_neutral_01',walk:'walk_neutral_01',run:'run_neutral_01',sprint:'run_fast_01'}},
  _poll:Infinity,_lastPosition:null,_facing:null,_motion:null,_arms:[],_hands:{weight:0,setRod(){}}});
 const step=n=>{for(let i=0;i<n;i++){player.updateWalk(1/60);avatar.update(1/60);}};
 keys.add('forward');step(120);
 check(model.current==='run_neutral_01'&&model.group.userData.motion.playbackRate<1.5,'W at 3 m/s uses normal run');
 keys.add('sprint');step(120);
 check(model.current==='run_fast_01'&&model.group.userData.motion.playbackRate<1.5,'Shift uses fast run');
 keys.clear();step(90);check(model.current==='idle_neutral_01','release settles to idle');
 keys.add('back');step(120);const before=model.group.rotation.y;keys.clear();step(90);
 const angle=Math.atan2(Math.sin(model.group.rotation.y-before),Math.cos(model.group.rotation.y-before));
 check(Math.abs(angle)<.02,'releasing S does not spin the actor to the camera');
 player.position.set(0,0,0);player.velocity.set(0,0,0);colliders.block=true;keys.add('forward');step(120);
 check(model.current==='idle_neutral_01'&&model.group.userData.motion.actualSpeed===0,'holding W against a wall stops the gait');
 const agent=Object.create(VillagerAgent.prototype);
 Object.assign(agent,{position:new Vector3(),yaw:0,speed:1.4,state:'walk',timer:99,path:[{x:0,z:.2},{x:0,z:4}],
  pathIndex:0,stuckT:0,_travelSpeed:1.4,_moved:0,walkBlend:1,sitBlend:0,walkCycle:0,waveT:0,
  headYaw:0,headPitch:0,lookTarget:null,seat:null,_gear:null,avoidSign:1,_blocked:new Map(),group:new Group(),model:null});
 agent._applyTransform=()=>{};
 agent.update(1/60,{terrain,colliders:null,others:[],playerPos:null,hour:12});
 check(agent.pathIndex===1&&agent._moved>0,'waypoint handoff moves in the same frame');
 return {scenarios:6,status:'PASS'};
}
