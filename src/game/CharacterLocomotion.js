// Author-calibrated gait selection. Never turn a walk into a 6x-speed "run".
const wrap01=x=>((x%1)+1)%1;
export function locomotionChoice(model, clips, speed, wasMoving = false) {
 speed=Number.isFinite(speed)?Math.max(0,speed):0;
 const moving=speed>(wasMoving?0.06:0.12);
 const run=clips.run||'run_neutral_01',sprint=clips.sprint||'run_fast_01';
 let name=clips.idle;
 if(moving){
  name=clips.walk;
  if(speed>1.9 && model.clips.has(run))name=run;
  if(speed>4.4 && model.clips.has(sprint))name=sprint;
 }
 const resolved=model.clips.has(name)?name:clips.idle,clip=model.clips.get(resolved);
 const scale=Math.abs(model.group?.scale?.x||1);
 const authoredSpeed=(clip?.motion?.speed||1.4/scale)*scale;
 const ratio=speed/Math.max(0.1,authoredSpeed);
 return {name:resolved,moving:moving&&resolved!==clips.idle,
  speed:moving?Math.min(1.8,ratio):1,actualSpeed:speed,authoredSpeed,limited:moving&&ratio>1.8};
}
export function playLocomotion(model, clips, speed, previous = null, {dt=1/60,stopGrace=0.08} = {}) {
 const choice=locomotionChoice(model,clips,speed,previous?.moving);
 const stoppedFor=speed<0.03?(previous?.stoppedFor||0)+Math.max(0,dt):0;
 // A waypoint handoff or one noisy contact frame should not restart the gait.
 // Freeze its phase during the grace period: never invent movement into a wall.
 if(!choice.moving && previous?.moving && stoppedFor<stopGrace){
  choice.name=previous.name;choice.moving=true;choice.speed=0;
 }
 let layer=model.layers.find(l=>l.target===1&&l.clip.name===choice.name);
 if(!layer){
  const old=model.layers.find(l=>l.target===1),next=model.clips.get(choice.name);
  let from=0;
  if(choice.moving&&old?.clip.motion?.inPlace&&next?.motion?.inPlace){
   const phase=wrap01(old.time/old.clip.duration-(old.clip.motion.contactPhase||0)+(next.motion.contactPhase||0));
   from=phase*next.duration;
  }
  layer=model.play(choice.name,{fade:0.2,loop:true,from});
 }
 layer.speed=choice.speed;
 return {...choice,layer,stoppedFor};
}
export function turnToward(current,target,dt,rate=5) {
 dt=Math.max(0,Number.isFinite(dt)?dt:0);
 const d=Math.atan2(Math.sin(target-current),Math.cos(target-current));
 return current+Math.max(-rate*dt,Math.min(rate*dt,d*(1-Math.exp(-12*dt))));
}
