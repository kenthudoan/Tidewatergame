// Shared CPU assertions. The CLI and connector audit run this exact suite.
export function runCharacterMotionCases(api, gltf, label) {
 const {SkinnedModel,Vector3,Matrix4,FishingPose,FishingHands,rodGripTargets,skinnedBounds,locomotionChoice,firstPersonArmIndices}=api;
 let assertions=0;
 const check=(condition,message)=>{assertions++;if(!condition)throw Error(label+': '+message);};
 const m=new SkinnedModel(gltf);
 for(const n of gltf.nodes){if(n.mesh===undefined||n.skin===undefined)continue;
  for(const primitive of gltf.meshes[n.mesh]){
   const A=primitive.attributes,weights=Float32Array.from(A.WEIGHTS_0.array);
   for(let i=0;i<weights.length;i+=4){const sum=weights[i]+weights[i+1]+weights[i+2]+weights[i+3];for(let k=0;k<4;k++)weights[i+k]/=sum||1;}
   m.meshes.push({geometry:{attributes:{position:A.POSITION,skinIndex:{array:A.JOINTS_0.array},skinWeight:{array:weights}},index:primitive.indices?{array:primitive.indices}:null}});
  }
 }
 const index=name=>gltf.nodes.findIndex(n=>n.name===name);
 const p=(name,out=new Vector3())=>out.fromArray(m.world,index(name)*16+12);
 check(gltf.characterMotionVersion>=3||gltf.json.asset.extras?.tidewaterMotionVersion>=3,'asset has repair marker');
 m.play('idle_neutral_01',{fade:0});m.update(0);
 const bounds=skinnedBounds(m),scale=1.72/bounds.height;
 check(Number.isFinite(scale)&&scale>0.5&&scale<2,'normalisation finite');
 m.group.scale.setScalar(scale);m.group.position.y=-bounds.minY*scale;
 for(const side of ['L','R']){
  const d=p('Bip01 '+side+' Forearm').sub(p('Bip01 '+side+' UpperArm')).normalize();
  check(Math.acos(Math.max(-1,Math.min(1,-d.y)))<0.45,'idle arm relaxed '+side);
 }
 const walk=m.clips.get('walk_neutral_01');
 check(walk?.motion?.inPlace&&walk.motion.speed>0.1,'stride metadata survives production GLB loader');
 m.layers=[];m.play('walk_neutral_01',{fade:0});m.update(0);
 const first=p('Bip01 Pelvis');
 for(const phase of [0.25,0.5,0.75,0.999999]){
  m.layers[0].time=walk.duration*phase;m.update(0);
  const q=p('Bip01 Pelvis');check(Math.hypot(q.x-first.x,q.z-first.z)*scale<0.18,'cyclic root sway remains bounded at '+phase);
  check(m.jointData.every(Number.isFinite),'finite skin matrices');
 }
 const K={idle:'idle_neutral_01',walk:'walk_neutral_01'};
 check(!locomotionChoice(m,K,0,true).moving,'blocked actor uses idle');
 const slow=locomotionChoice(m,K,1.3),fast=locomotionChoice(m,K,3);
 check(fast.name==='run_neutral_01'&&fast.speed<1.5,'fast movement selects genuine run instead of overcranking walk');
 check(Math.abs(slow.speed*walk.motion.speed*scale-1.3)<1e-6,'authored stride is calibrated to model scale');
 let armTriangles=0;
 for(const mesh of m.meshes)armTriangles+=firstPersonArmIndices(m,mesh.geometry).length/3;
 check(armTriangles>10,'selected avatar has first-person arm triangles');

 m.layers=[];m.play('idle_neutral_01',{fade:0});m.update(0);
 const hands=new FishingHands(m),frame=new FishingPose(),matrix=new Matrix4();
 const rod={rodMesh:{matrix},crank:0,leftGripBlend:0,gripTargets(r,l){rodGripTargets(matrix,this.crank,r,l,this.leftGripBlend);}};
 hands.rod=rod;hands.weight=1;m.poseModifier=()=>hands.apply();
 let maxGripError=0,maxWristDegrees=0;
 const states=[
  ['idle',0.46,[0.15,-0.05,-0.45],0],
  ['windup',1.3,[0.20,-0.03,-0.50],0],
  ['follow',0.24,[0.17,-0.1,-0.56],0],
  ['fighting',0.9,[0.14,-0.03,-0.43],1]
 ];
 const right=new Vector3(),left=new Vector3(),actual=new Vector3(),bone=new Matrix4();
 for(const [state,elev,hand,reelBlend] of states){
  for(let f=0;f<120;f++){
   const player={position:new Vector3(3,0,-7),mode:'walk',yaw:f/120*6,pitch:Math.sin(f/40)*0.65,viewMode:f%2?'third':'first'};
   frame.compose(matrix,player,{hand:new Vector3(...hand)},elev,0.15,1/60);rod.crank=f*0.15;
   rod.leftGripBlend+=(reelBlend-rod.leftGripBlend)*(1-Math.exp(-12/60));
   m.group.position.set(player.position.x,-bounds.minY*scale,player.position.z);
   m.group.rotation.y=frame.bodyYaw;m.group.updateMatrixWorld(true);m.update(1/60);
   rod.gripTargets(right,left);
   for(const arm of hands.arms){
    bone.fromArray(m.world,arm.ik.hand*16);
    actual.copy(arm.palm).applyMatrix4(bone).applyMatrix4(m.group.matrixWorld);
    const error=actual.distanceTo(arm.side==='R'?right:left);
    maxGripError=Math.max(maxGripError,error);
    maxWristDegrees=Math.max(maxWristDegrees,arm.ik.wristError*180/Math.PI);
    if(state==='idle'||state==='follow')check(m.world[arm.ik.lower*16+13]<m.world[arm.ik.upper*16+13]+.1,'elbow must not rise across the face during a normal hold');
    check(arm.ik.wristError<1.85,'bounded wrist; no 140–180 degree inversion');
    check(Math.abs(arm.ik.forearmTwist)<=1.651,'forearm twist budget');
    check(error<0.025,'palm remains on '+arm.side+' grip during '+state+' ('+error.toFixed(4)+'m)');
   }
   check(m.jointData.every(Number.isFinite),'finite IK skin matrices');
  }
 }
 const player={position:new Vector3(),mode:'walk',yaw:0,pitch:0,viewMode:'first'};
 const pose={hand:new Vector3(0.15,-0.05,-0.45)};
 const a=new FishingPose(),b=new FishingPose(),ma=new Matrix4(),mb=new Matrix4();
 a.compose(ma,player,pose,0.46,0.22,1/60);player.viewMode='third';b.compose(mb,player,pose,0.46,0.22,1/60);
 check(ma.elements.every((v,i)=>Math.abs(v-mb.elements[i])<1e-10),'camera mode never changes physical rod');
 const cr=new Vector3(),cl=new Vector3(),pivot=new Vector3(0,0.327,-0.092);
 for(const theta of [0,Math.PI/2,Math.PI,3*Math.PI/2]){
  rodGripTargets(new Matrix4(),theta,cr,cl);
  check(Math.abs(Math.hypot(cl.y-pivot.y,cl.z-pivot.z)-0.052)<1e-8,'crank follows shader circle');
 }
 return {file:label,assertions,armTriangles,maxGripError,maxWristDegrees};
}
