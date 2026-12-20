export function runCharacterBehaviorCases({VillagerAgent,VillagerNav,Vector3,locomotionChoice,turnToward,FishingPose,Matrix4}) {
 let assertions=0;
 const check=(condition,message)=>{assertions++;if(!condition)throw Error('character-behavior: '+message);};
 const make=state=>{
  const a=Object.create(VillagerAgent.prototype);
  Object.assign(a,{state,position:new Vector3(0,0,0),seat:{approach:{x:20,y:0,z:5},floorY:0,occupiedBy:1},_seatExit:null});
  return a;
 };
 const walking=make('walk');walking._releaseSeat();
 check(walking.position.lengthSq()===0,'cancelling reservation does not teleport');
 check(walking.seat===null&&walking._seatExit===null,'reservation released without exit movement');
 const sitting=make('sit');sitting._releaseSeat();
 check(sitting.position.lengthSq()===0,'standing up does not teleport');
 check(sitting._seatExit.x===20&&sitting._seatExit.z===5,'seated departure records a walkable exit');

 const clips={idle:'idle',walk:'walk'};
 const model={clips:new Map([['idle',{name:'idle'}],['walk',{name:'walk',motion:{speed:1,inPlace:true}}]]),layers:[],group:{scale:{x:1}},
  play(name){const layer={target:1,clip:this.clips.get(name),speed:1};this.layers=[layer];return layer;}};
 const blocked=Object.create(VillagerAgent.prototype);
 Object.assign(blocked,{model,clips,state:'walk',waveT:0,_moved:0,_motion:null});
 blocked._syncAnim(1/60);
 check(model.layers[0].clip.name==='idle','blocked NPC does not walk at 60 percent speed');
 const walk=locomotionChoice(model,clips,3),run=locomotionChoice(model,clips,6.2);
 check(run.limited && run.speed<=1.8,'a model without a run clip reports a limit instead of overcranking walk');
 check(locomotionChoice(model,clips,0.09,true).moving,'moving hysteresis retained');
 check(!locomotionChoice(model,clips,0.09,false).moving,'idle hysteresis retained');
 check(Number.isFinite(locomotionChoice(model,clips,NaN).speed),'invalid observed speed handled');

 const nav=new VillagerNav({terrain:{heightAt(){return 0;}},colliders:{groundHeightAt(){return -Infinity;},resolveCapsule(p){return p.x>0.8&&p.x<1.2;}}});
 check(!nav.segmentClear(0,0,{x:2,z:0}),'shortcut rejected across solid obstacle');
 check(nav.segmentClear(0,0,{x:0,z:2}),'clear corridor remains traversable');
 const turn=turnToward(Math.PI-0.01,-Math.PI+0.01,1/60,5);
 check(Math.abs(turn-(Math.PI-0.01))<0.02,'turn takes shortest arc across wrap');

 const player={position:new Vector3(),mode:'walk',yaw:Math.PI,pitch:0.5};
 const pose={hand:new Vector3(.15,-.05,-.45)},answers=[];
 for(const fps of [15,30,60,144]){
  const frame=new FishingPose(),matrix=new Matrix4();
  frame.yaw=0;frame.bodyYaw=Math.PI;
  for(let i=0;i<fps;i++)frame.compose(matrix,player,pose,.46,.22,1/fps);
  check(matrix.elements.every(Number.isFinite),'finite rod frame at '+fps+' FPS');
  answers.push(frame.yaw);
 }
 check(Math.max(...answers)-Math.min(...answers)<0.03,'bounded turn remains stable across frame rates');
 return {assertions};
}
