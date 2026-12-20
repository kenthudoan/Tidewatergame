// Regression predicates that are about behavior, not a large assertion count.
export function motionRegressionCases({model,locomotionChoice,playLocomotion,Vector3,Quaternion,Matrix4},gltf,oracle) {
 const check=(ok,message)=>{if(!ok)throw Error(message);};
 const clips={idle:'idle_neutral_01',walk:'walk_neutral_01',run:'run_neutral_01',sprint:'run_fast_01'};
 let maximumError=0;
 const matrix=new Matrix4(),rot=new Matrix4(),q=new Quaternion();
 for(const sample of oracle){
  const clip=model.clips.get(sample.clip);check(clip,'Missing '+sample.clip);
  model.layers=[];model.play(sample.clip,{fade:0,from:sample.time,loop:false});model.update(0);
  for(const [name,expected] of Object.entries(sample.rotations)){
   const node=gltf.nodes.findIndex(n=>n.name===name);if(node<0)continue;
   matrix.fromArray(model.world,node*16);rot.extractRotation(matrix);q.setFromRotationMatrix(rot).normalize();
   const error=q.angleTo(new Quaternion(...expected).normalize())*180/Math.PI;
   maximumError=Math.max(maximumError,error);
   check(error<0.15,sample.clip+' '+name+' differs from source by '+error+' degrees');
  }
 }
 const walk=locomotionChoice(model,clips,1.3),jog=locomotionChoice(model,clips,3),sprint=locomotionChoice(model,clips,6.2);
 check(walk.name==='walk_neutral_01','NPC walking selects walk');
 check(jog.name==='run_neutral_01','3 m/s requires a run, not accelerated walk');
 check(sprint.name==='run_fast_01','6.2 m/s requires fast run');
 check(jog.speed<1.5&&sprint.speed<1.5,'Normal gameplay must not overcrank locomotion');
 check(!locomotionChoice(model,clips,0,true).moving,'Blocked gait is idle');
 model.layers=[];let previous=playLocomotion(model,clips,1.3);
 model.update(0.31);
 const before=model.layers.find(l=>l.target===1).time;
 previous=playLocomotion(model,clips,0,previous,{dt:1/60});
 check(previous.name===clips.walk&&previous.layer.speed===0,'One stopped frame freezes, rather than restarts gait');
 model.update(1/60);
 check(Math.abs(previous.layer.time-before)<1e-9,'Stopped grace must not move feet');
 for(let i=0;i<10;i++)previous=playLocomotion(model,clips,0,previous,{dt:1/60});
 check(previous.name===clips.idle,'Sustained block returns idle');
 return {maximumSourceAngleError:maximumError,walk:walk.speed,jog:jog.speed,sprint:sprint.speed};
}
