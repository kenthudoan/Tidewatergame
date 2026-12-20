export function runPresentationPoseCases({CharacterActionPose,Vector3},model) {
 let checks=0;const check=(v,s)=>{checks++;if(!v)throw Error(s);};
 const action=new CharacterActionPose(model);
 const saved={position:model.group.position.clone(),quaternion:model.group.quaternion.clone(),yaw:model.group.userData.bodyYaw};
 const originalModifier=model.poseModifier;
 model.poseModifier=()=>action.apply();
 const p={mode:'swim',grounded:false,position:new Vector3(8,-.062,-3),velocity:new Vector3(),floating:true,pitch:0};
 const point=name=>{
  const i=model.gltf.nodes.findIndex(n=>n.name===name);
  return new Vector3().fromArray(model.world,i*16+12).applyMatrix4(model.group.matrixWorld);
 };
 for(const speed of [0,1.5]){
  for(let f=0;f<120;f++){
   action.update(1/60,p,speed);model.group.rotation.set(0,.7,0);model.group.userData.bodyYaw=.7;
   model.group.position.copy(p.position);model.update(1/60);action.place(p);
   const eye=point('Bip01 LEye').add(point('Bip01 REye')).multiplyScalar(.5);
   check(Math.abs(eye.y-(p.position.y+.162))<1e-5,'swimmer eyes follow controller, not feet');
   check(Math.hypot(eye.x-p.position.x,eye.z-p.position.z)<1e-5,'swimmer head does not orbit controller while leaning');
   check(point('Bip01 L Foot').y<-.15&&point('Bip01 R Foot').y<-.15,'feet stay below surface');
   check(model.jointData.every(Number.isFinite),'swim pose matrices finite');
  }
 }
 p.mode='walk';p.velocity.y=4.6;
 for(let f=0;f<30;f++){action.update(1/60,p,0);model.update(1/60);}
 check(action.state==='jump-rise','rising jump state');
 p.velocity.y=-2;action.update(1/60,p,0);model.update(1/60);
 check(action.state==='jump-fall','falling jump state');
 p.grounded=true;p.velocity.y=0;action.update(1/60,p,0);model.update(1/60);
 check(action.state==='landing','landing state on contact');
 for(let f=0;f<90;f++){action.update(1/60,p,0);model.update(1/60);}
 check(action.state==='grounded'&&action.weight===0,'accepted grounded clips receive no procedural override');
 check(model.jointData.every(Number.isFinite),'jump/landing finite');
 model.poseModifier=originalModifier;model.group.position.copy(saved.position);model.group.quaternion.copy(saved.quaternion);model.group.userData.bodyYaw=saved.yaw;model.group.updateMatrixWorld(true);
 return {checks};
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
