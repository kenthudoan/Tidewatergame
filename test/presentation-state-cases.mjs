export function runPresentationPoseCases({CharacterActionPose,Vector3,playLocomotion},model) {
 let checks=0;const check=(v,s)=>{checks++;if(!v)throw Error(s);};
 const saved={position:model.group.position.clone(),quaternion:model.group.quaternion.clone(),yaw:model.group.userData.bodyYaw,modifier:model.poseModifier};
 model.layers=[];model.play('idle_neutral_01',{fade:0});model.update(0);
 const action=new CharacterActionPose(model);model.poseModifier=()=>action.apply();
 const p={mode:'swim',grounded:false,position:new Vector3(8,-.062,-3),velocity:new Vector3(),floating:true,pitch:0};
 const point=name=>{const i=model.gltf.nodes.findIndex(n=>n.name===name);return new Vector3().fromArray(model.world,i*16+12).applyMatrix4(model.group.matrixWorld);};
 const K={idle:'idle_neutral_01',walk:'walk_neutral_01'};
 const tick=(speed)=>{
  action.update(1/60,p,speed);
  if(!action.select())playLocomotion(model,K,speed);
  model.group.rotation.set(0,0,0);model.group.userData.bodyYaw=0;model.group.position.copy(p.position);
  model.update(1/60);action.place(p);model.group.updateMatrixWorld(true);
 };
 for(let i=0;i<60;i++)tick(1.5);
 let minZ=Infinity,maxZ=-Infinity;
 for(let i=0;i<90;i++){
  tick(1.5);
  const eye=point('Bip01 LEye').add(point('Bip01 REye')).multiplyScalar(.5);
  check(Math.abs(eye.y-(p.position.y+.162))<1e-5,'swimmer eyes follow controller');
  check(Math.hypot(eye.x-p.position.x,eye.z-p.position.z)<1e-5,'swim origin anchored');
  const hand=point('Bip01 L Hand');minZ=Math.min(minZ,hand.z);maxZ=Math.max(maxZ,hand.z);
  check(model.jointData.every(Number.isFinite),'authored swim finite');
 }
 check(model.current==='action_swim','full-body swim clip selected');
 check(maxZ-minZ>.45,'visible stroke excursion, not a near-static corpse pose');
 for(let i=0;i<180;i++)tick(0);
 check(model.current==='action_tread','independent treading clip');
 check(point('Bip01 L Foot').y<-.5&&point('Bip01 R Foot').y<-.5,'treading feet submerged');
 p.mode='walk';p.position.y=0;p.velocity.y=4.6;
 for(let i=0;i<12;i++)tick(0);
 check(model.current==='action_jump_start','authored takeoff selected');
 p.velocity.y=-2;tick(0);
 check(model.current==='action_fall','authored fall selected');
 p.grounded=true;p.velocity.y=0;tick(0);
 check(model.current==='action_land','authored contact selected');
 for(let i=0;i<90;i++)tick(0);
 check(action.state==='grounded'&&model.current==='idle_neutral_01','return to accepted ground clips');
 model.poseModifier=saved.modifier;model.group.position.copy(saved.position);model.group.quaternion.copy(saved.quaternion);model.group.userData.bodyYaw=saved.yaw;model.group.updateMatrixWorld(true);
 return {checks,strokeExcursion:maxZ-minZ};
}
export function runCastCases({castPower,updateCastMeter}) {
 const make=()=>({classList:{values:new Map(),toggle(k,v){this.values.set(k,v);}},attrs:{},setAttribute(k,v){this.attrs[k]=v;}});
 const root=make(),fill={style:{}},label={textContent:''};
 for(const fps of [15,30,60,144]){
  let t=0,last=-1;for(let f=0;f<fps*2;f++){t+=1/fps;const p=castPower(t);if(p<last||p<0||p>1)throw Error('charge not monotonic');last=p;updateCastMeter(root,fill,label,true,p);}
  if(last!==1||!label.textContent.includes('Full power'))throw Error('full charge looks stuck without feedback');
 }
 updateCastMeter(root,fill,label,false,1);
 if(fill.style.transform!=='scaleX(0.0000)'||root.attrs['aria-hidden']!=='true')throw Error('charge reset failed');
 return {frameRates:4};
}

export function runHullVisibilityCases({SceneRenderer,Group,Box3,Sphere,Vector3,PerspectiveCamera}) {
 const parent=new Group(),boat=new Group(),mask=new Group();parent.add(boat);boat.position.z=-5;
 const camera=new PerspectiveCamera(62,1,.06,100);camera.updateMatrixWorld(true);
 let draws=0;
 const renderer=Object.create(SceneRenderer.prototype);
 Object.assign(renderer,{hullMasks:[{object:boat,mesh:mask,box:new Box3(new Vector3(-1,-1,-1),new Vector3(1,1,1)),sphere:new Sphere(new Vector3(),1)}],
  hullMaskActive:{value:0},hullMaskScene:{},hullMaskRT:{texture:{view:()=>null},formats:['r16float'],depthTexture:{view:()=>null}},
  meshRenderer:{render(){draws++;}}});
 boat.visible=false;renderer._renderHullMasks(camera);
 if(renderer.hullMaskActive.value!==0||mask.visible||draws!==0)throw Error('Hidden boat still cuts water');
 boat.visible=true;renderer._renderHullMasks(camera);
 if(renderer.hullMaskActive.value!==1||!mask.visible||draws!==1)throw Error('Owned visible boat lost its water mask');
 parent.visible=false;renderer._renderHullMasks(camera);
 if(renderer.hullMaskActive.value!==0||mask.visible||draws!==1)throw Error('Hidden ancestor still cuts water');
 parent.visible=true;renderer._renderHullMasks(camera);
 if(renderer.hullMaskActive.value!==1||draws!==2)throw Error('Boat mask did not restore');
 return {scenarios:4,draws};
}
export function runCastInputCases({castInputEdges,FishingRod,Input}) {
 const rod=Object.create(FishingRod.prototype);rod.state='idle';rod.power=0;
 const input={enabled:true,mouseDown:true,rightDown:false,pointerCancelled:false},memory={};
 let e=castInputEdges(input,memory,false);
 if(!e.lDown)throw Error('Fresh press missing');
 rod.startWindup();rod.power=.7;
 input.pointerCancelled=true;e=castInputEdges(input,memory,false);
 if(!e.cancelled||e.lUp)throw Error('Focus loss must cancel, not release-cast');
 rod.cancelWindup();if(rod.state!=='idle'||rod.power!==0)throw Error('Stuck windup');
 e=castInputEdges(input,memory,false);if(e.lDown)throw Error('Held button recharged after cancellation');
 input.mouseDown=false;castInputEdges(input,memory,false);
 input.mouseDown=true;e=castInputEdges(input,memory,false);if(!e.lDown)throw Error('New press failed after cancel');
 rod.startWindup();input.mouseDown=false;e=castInputEdges(input,memory,false);
 if(!e.lUp)throw Error('Normal release missing');rod.release();if(rod.state!=='flick')throw Error('Normal cast broken');
 const pointer={mouseDown:true,rightDown:true,look:{x:4,y:8},wheel:1,pointerCancelled:false};
 Input.prototype.cancelPointer.call(pointer);
 if(pointer.mouseDown||pointer.rightDown||pointer.look.x||pointer.look.y||!pointer.pointerCancelled)throw Error('Mouse cancellation incomplete');
 return {scenarios:7};
}
