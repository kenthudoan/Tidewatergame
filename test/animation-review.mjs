import * as E from '../src/engine/index.js';
import { GPU } from '../src/engine/gpu/GPU.js';
import { RenderTarget } from '../src/engine/gpu/Texture.js';
import { G, setFrameCamera } from '../src/engine/render/Frame.js';
import { Material } from '../src/engine/render/Material.js';
import { MeshRenderer } from '../src/engine/render/MeshRenderer.js';
import { SunShadows } from '../src/engine/render/Shadows.js';
import { FullscreenPass } from '../src/engine/render/FullscreenPass.js';
import { SkinnedModel } from '../src/engine/render/Skinning.js';
import { loadGLB } from '../src/engine/loaders/GLTF.js';
import { MODELS, skinnedBounds } from '../src/game/Villagers.js';
import { CharacterActionPose } from '../src/game/CharacterActionPose.js';
import { FishingHands } from '../src/game/HumanoidPose.js';
import { FishingRod } from '../src/game/FishingRod.js';
import { buildFirstPersonArms } from '../src/game/FirstPersonArms.js';
import { playLocomotion } from '../src/game/CharacterLocomotion.js';

const $=id=>document.getElementById(id),canvas=$('canvas');
let fatal=false,paused=false,step=false,t=0,model=null,actions=null,hands=null,arms=[],motion=null,loadId=0,loading=false;
const fail=e=>{fatal=true;$('error').style.display='block';$('error').textContent=String(e?.stack||e);console.error(e);};
window.addEventListener('error',e=>fail(e.error||e.message));
window.addEventListener('unhandledrejection',e=>fail(e.reason));
for(const spec of MODELS){const o=document.createElement('option');o.value=spec.file;o.textContent=spec.file;$('character').append(o);}
try {
 await GPU.init({canvas});
 GPU.device.addEventListener('uncapturederror',e=>fail(e.error));
 const scene=new E.Scene(),camera=new E.PerspectiveCamera(45,1,.06,100);
 const ground=new E.Mesh(new E.PlaneGeometry(30,30).rotateX(-Math.PI/2),new Material({name:'review-ground',color:0x677a83,roughness:.95}));
 ground.castShadow=true;scene.add(ground);
 const rt=new RenderTarget(1,1,{colors:['rgba16float','rgba16float','rgba8unorm'],depth:'depth32float',label:'animation-review'});
 const mr=new MeshRenderer();mr.syncPipelines=true;
 const shadows=new SunShadows();
 const tone=new FullscreenPass({label:'review-tonemap',colorFormats:[GPU.format],bindings:{hdr:{texture:()=>rt.texture}},
 code:`fn fragment(in: FSIn)->vec4f {let c=textureLoad(hdr,vec2i(in.pos.xy),0).rgb*0.8;let t=(c*(2.51*c+0.03))/(c*(2.43*c+0.59)+0.14);return vec4f(linearToSrgb(sat3(t)),1.0);}`});
 G.sunDir.value.set(.45,.75,.5).normalize();G.sunColor.value.setRGB(3,2.9,2.7);G.skyIrradiance.value.setRGB(.3,.36,.45);
 const player={position:new E.Vector3(),velocity:new E.Vector3(),eyePos:new E.Vector3(0,1.62,0),mode:'walk',grounded:true,yaw:0,pitch:0,floating:true};
 const rod=new FishingRod({scene,camera,query:{allocate:()=>0,setPoint(){},cpuValid:false},terrain:{heightAt:()=>-4}});
 rod.playerOf=()=>player;rod.eyeOf=out=>out.copy(player.eyePos);
 let reeling=false;
 async function load(){
  const id=++loadId;loading=true;$('status').textContent='Loading '+$('character').value+'…';
  const next=await SkinnedModel.create(await loadGLB('../models/characters/villagers/'+$('character').value));
  if(id!==loadId){next.dispose();return;}
  next.play('idle_neutral_01',{fade:0});next.update(0);
  const b=skinnedBounds(next),scale=1.72/b.height;
  next.group.scale.setScalar(scale);next.group.userData.baseY=-b.minY*scale;next.group.position.y=next.group.userData.baseY;
  const nextArms=buildFirstPersonArms(next),nextHands=new FishingHands(next),nextActions=new CharacterActionPose(next);
  next.poseModifier=()=>{nextActions.apply();nextHands.apply();};
  if(model){scene.remove(model.group);for(const mesh of arms)mesh.geometry.dispose();model.dispose();}
  model=next;arms=nextArms;hands=nextHands;actions=nextActions;motion=null;scene.add(model.group);t=0;loading=false;
 }
 $('character').onchange=()=>load().catch(fail);
 $('pause').onclick=()=>{paused=!paused;$('pause').textContent=paused?'Play':'Pause';};
 $('step').onclick=()=>{paused=true;step=true;$('pause').textContent='Play';};
 $('reel').onclick=()=>{reeling=!reeling;};
 $('cast').onpointerdown=e=>{if($('action').value!=='fish')return;reeling=false;rod.setState('idle');rod.startWindup();e.currentTarget.setPointerCapture(e.pointerId);};
 $('cast').onpointerup=()=>rod.release();$('cast').onpointercancel=()=>rod.cancelWindup();
 $('action').onchange=()=>{t=0;motion=null;reeling=false;rod.equip(false);if(model){model.layers=[];model.play('idle_neutral_01',{fade:0});model.update(0);}};
 $('capture').onclick=()=>canvas.toBlob(blob=>{if(!blob)return;const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='tidewater-'+$('action').value+'-'+$('character').value+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
 await load();
 let last=performance.now(),statusT=0;
 function frame(now){
  if(fatal)return;
  try {
   const dt=step?1/60:paused?0:Math.min(.05,Math.max(0,(now-last)/1000));last=now;step=false;
   const width=Math.max(1,Math.round(canvas.clientWidth)),height=Math.max(1,Math.round(canvas.clientHeight));
   if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;rt.setSize(width,height);camera.aspect=width/height;camera.updateProjectionMatrix();}
   if(model&&!loading){
    t+=dt;const mode=$('action').value,isSwim=mode==='swim'||mode==='tread',fishing=mode==='fish';
    const fp=$('view').value==='first'&&fishing,speed=mode==='walk'?1.3:mode==='run'?3:mode==='sprint'?6.2:mode==='swim'?1.5:0;
    player.mode=isSwim?'swim':'walk';player.grounded=true;player.velocity.set(0,0,0);player.position.set(0,isSwim?-.062:0,0);player.pitch=Number($('pitch').value)*Math.PI/180;
    if(mode==='jump'){
     const phase=t%2.2,flight=2*4.6/9.81,air=phase-.3;
     if(air>=0&&air<flight){player.grounded=false;player.velocity.y=4.6-9.81*air;player.position.y=4.6*air-4.905*air*air;}
    }
    player.eyePos.copy(player.position).add(new E.Vector3(0,isSwim?.162:1.62,0));
    ground.position.y=isSwim?-2.2:0;
    if(fp){camera.fov=62;camera.position.copy(player.eyePos);camera.quaternion.setFromEuler(new E.Euler(player.pitch,0,0,'YXZ'));}
    else {camera.fov=45;camera.position.set(2.6,isSwim?1.6:2.1,4);camera.lookAt(0,isSwim?-.4:1,0);}
    camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
    if(rod.equipped!==fishing)rod.equip(fishing);
    if(fishing&&rod.state!=='windup'&&rod.state!=='flick'&&rod.state!=='flying'){
     if(reeling){if(rod.state!=='retrieving')rod.setState('retrieving');rod.bobber.set(0,-.1,-12);}
     else if(rod.state==='retrieving')rod.setState('idle');
    }
    rod.update(dt,{visible:fishing});
    for(const mesh of model.meshes)mesh.visible=!fp;for(const mesh of arms)mesh.visible=fp;
    const g=model.group;g.rotation.set(0,Math.PI,0);g.userData.bodyYaw=Math.PI;
    g.position.set(player.position.x,player.position.y+g.userData.baseY,player.position.z);g.updateMatrixWorld(true);
    actions.update(dt,player,speed);hands.setRod(rod,dt,fishing);
    const actionLayer=actions.select();if(!actionLayer)motion=playLocomotion(model,{idle:'idle_neutral_01',walk:'walk_neutral_01',run:'run_neutral_01',sprint:'run_fast_01'},speed,motion,{dt});
    else motion=null;
    model.update(dt);actions.place(player);
    statusT+=dt;
    if(statusT>.1||paused){statusT=0;
     $('status').textContent='Clip: '+model.current+' | state: '+actions.state+' | '+(fp?'first-person':'observer')+'\n'+
     (fishing?hands.arms.map(a=>a.side+' wrist '+(a.ik.wristError*180/Math.PI).toFixed(1)+'° / grip error '+(hands.errors[a.side]*g.scale.x*1000).toFixed(1)+' mm').join(' | '):'Authored full-body action clips; accepted grounded gaits unchanged.')+'\nVisual review only — this page does not certify the complete game.';
    }
   }
   GPU.beginFrame();setFrameCamera(camera,canvas.width,canvas.height);
   shadows.render(scene,mr,shadows.update(camera,G.sunDir.value));
   mr.render(scene,{camera,kind:'main',colorViews:rt.textures.map(t=>t.view()),colorFormats:rt.formats,
    clearColors:[[.2,.27,.32,1],[0,0,0,0],[0,0,0,0]],depthView:rt.depthTexture.view(),depthFormat:'depth32float',clearDepth:0});
   tone.render({colorViews:[GPU.context.getCurrentTexture().createView()]});GPU.submit();
  }catch(e){fail(e);return;}
  requestAnimationFrame(frame);
 }
 requestAnimationFrame(frame);
}catch(e){fail(e);}
