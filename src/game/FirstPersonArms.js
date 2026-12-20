import { Mesh } from '../engine/scene/Mesh.js';
import { BufferGeometry } from '../engine/geometry/BufferGeometry.js';

// Reuse the selected avatar's own skin, materials and joint buffer in first person.
// Arm-dominant triangles retain the sleeve blend at the shoulder; head/torso-only vertices stay excluded.
export function firstPersonArmIndices(model, geometry) {
 const armNodes=new Set();
 const visit=i=>{armNodes.add(i);for(const c of model.gltf.nodes[i].children)visit(c);};
 for(let i=0;i<model.nodeCount;i++)if(/^Bip01 [LR] UpperArm$/.test(model.gltf.nodes[i].name))visit(i);
 const joints=new Set(model.skin.joints.flatMap((node,j)=>armNodes.has(node)?[j]:[]));
 const si=geometry.attributes.skinIndex?.array,sw=geometry.attributes.skinWeight?.array;
 if(!si||!sw)return [];
 const count=geometry.attributes.position.count ?? geometry.attributes.position.array.length/3;
 const arm=new Uint8Array(count);
 for(let v=0;v<count;v++){
  let weight=0,largest=-1,dominant=-1;
  for(let k=0;k<4;k++){const w=sw[v*4+k],j=si[v*4+k];if(joints.has(j))weight+=w;if(w>largest){largest=w;dominant=j;}}
  arm[v]=weight>0.55 && joints.has(dominant)?1:0;
 }
 const index=geometry.index?.array,result=[];
 const n=index?index.length:count;
 for(let i=0;i+2<n;i+=3){const a=index?index[i]:i,b=index?index[i+1]:i+1,c=index?index[i+2]:i+2;
  if(arm[a]&&arm[b]&&arm[c])result.push(a,b,c);}
 return result;
}
export function buildFirstPersonArms(model) {
 const result=[];
 for(const source of model.meshes){
  const indices=firstPersonArmIndices(model,source.geometry);if(!indices.length)continue;
  const geometry=new BufferGeometry();
  for(const [name,attribute] of Object.entries(source.geometry.attributes))geometry.setAttribute(name,attribute);
  geometry.setIndex(indices);
  const mesh=new Mesh(geometry,source.material);
  mesh.name='first-person-arms';mesh.frustumCulled=false;mesh.castShadow=false;mesh.receiveShadow=true;mesh.visible=false;
  model.group.add(mesh);result.push(mesh);
 }
 return result;
}
