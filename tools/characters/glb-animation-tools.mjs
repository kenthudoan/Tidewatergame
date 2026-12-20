// Pure GLB animation utilities used by the offline repair and CPU regression tools.
// Meshes, materials, textures and inverse bind matrices are preserved byte-for-byte.
export function decodeBase64(s) {
 s=s.replace(/\s/g,''); const abc='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
 const tab=new Int16Array(128).fill(-1); for(let i=0;i<64;i++)tab[abc.charCodeAt(i)]=i;
 const out=new Uint8Array(Math.floor(s.length*3/4)); let v=0,b=0,k=0;
 for(let i=0;i<s.length;i++){const c=tab[s.charCodeAt(i)];if(c<0)continue;v=(v<<6)|c;b+=6;if(b>=8){b-=8;out[k++]=(v>>b)&255;}}
 return out.subarray(0,k);
}
export function encodeBase64(bytes) {
 const abc='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'; const chunks=[];
 for(let start=0;start<bytes.length;start+=12288){let s='';const end=Math.min(bytes.length,start+12288);
 for(let i=start;i<end;i+=3){const a=bytes[i],b=bytes[i+1],c=bytes[i+2],v=(a<<16)|((b||0)<<8)|(c||0);
 s+=abc[(v>>>18)&63]+abc[(v>>>12)&63]+(i+1<bytes.length?abc[(v>>>6)&63]:'=')+(i+2<bytes.length?abc[v&63]:'=');}chunks.push(s);}
 return chunks.join('');
}
function utf8decode(bytes) {
 let s='';for(let i=0;i<bytes.length;i+=4096)s+=String.fromCharCode(...bytes.subarray(i,i+4096));
 return decodeURIComponent(escape(s));
}
function utf8encode(str) {
 const s=unescape(encodeURIComponent(str));return Uint8Array.from(s,c=>c.charCodeAt(0));
}
export function readGLB(bytes) {
 if(!(bytes instanceof Uint8Array))bytes=new Uint8Array(bytes);
 const dv=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(dv.getUint32(0,true)!==0x46546c67||dv.getUint32(4,true)!==2)throw Error('Expected GLB 2');
 let json,bin;
 for(let o=12;o<dv.getUint32(8,true);){const n=dv.getUint32(o,true),t=dv.getUint32(o+4,true);
 if(t===0x4e4f534a)json=JSON.parse(utf8decode(bytes.subarray(o+8,o+8+n)));
 else if(t===0x004e4942)bin=bytes.slice(o+8,o+8+n);o+=8+n;}
 if(!json||!bin)throw Error('Missing GLB chunks');
 const data=new DataView(bin.buffer,bin.byteOffset,bin.byteLength);
 const widths={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16};
 const sizes={5120:1,5121:1,5122:2,5123:2,5125:4,5126:4};
 const getters={5120:'getInt8',5121:'getUint8',5122:'getInt16',5123:'getUint16',5125:'getUint32',5126:'getFloat32'};
 const norms={5120:127,5121:255,5122:32767,5123:65535};
 const layout=i=>{const a=json.accessors[i],v=json.bufferViews[a.bufferView];if(a.sparse)throw Error('Sparse accessor');
 return {a,w:widths[a.type],sz:sizes[a.componentType],base:(v.byteOffset||0)+(a.byteOffset||0),stride:v.byteStride||widths[a.type]*sizes[a.componentType]};};
 return {json,bin,read(i){const {a,w,sz,base,stride}=layout(i),out=new Float32Array(a.count*w);
 for(let k=0;k<a.count;k++)for(let c=0;c<w;c++){let v=data[getters[a.componentType]](base+k*stride+c*sz,true);if(a.normalized)v=Math.max(-1,v/norms[a.componentType]);out[k*w+c]=v;}return out;},
 write(i,values){const {a,w,sz,base,stride}=layout(i);if(a.componentType!==5126||values.length!==a.count*w)throw Error('Expected FLOAT animation accessor');
 for(let k=0;k<a.count;k++)for(let c=0;c<w;c++)data.setFloat32(base+k*stride+c*sz,values[k*w+c],true);
 if(a.min)a.min=Array.from({length:w},(_,c)=>Math.min(...Array.from({length:a.count},(_,k)=>values[k*w+c])));
 if(a.max)a.max=Array.from({length:w},(_,c)=>Math.max(...Array.from({length:a.count},(_,k)=>values[k*w+c])));}};
}
export function writeGLB(g) {
 const j=utf8encode(JSON.stringify(g.json)),jl=(j.length+3)&~3,bl=(g.bin.length+3)&~3;
 const out=new Uint8Array(12+8+jl+8+bl),dv=new DataView(out.buffer);
 dv.setUint32(0,0x46546c67,true);dv.setUint32(4,2,true);dv.setUint32(8,out.length,true);
 dv.setUint32(12,jl,true);dv.setUint32(16,0x4e4f534a,true);out.fill(32,20,20+jl);out.set(j,20);
 dv.setUint32(20+jl,bl,true);dv.setUint32(24+jl,0x004e4942,true);out.set(g.bin,28+jl);return out;
}
export function qmul(a,b) {
 return [a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],
 a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]];
}
export function qinv(q) {const d=q.reduce((s,x)=>s+x*x,0);return [-q[0]/d,-q[1]/d,-q[2]/d,q[3]/d];}
export function neutralRotations(g) {
 const a=g.json.animations.find(a=>a.name==='idle_neutral_01');if(!a)throw Error('Missing neutral calibration clip');
 const result=new Map();for(const c of a.channels)if(c.target.path==='rotation'){
 const s=a.samplers[c.sampler];if(s.interpolation==='CUBICSPLINE')throw Error('Cubic calibration unsupported');
 result.set(g.json.nodes[c.target.node].name,Array.from(g.read(s.output).slice(0,4)));}return result;
}
// Historical diagnostic only: idle-only calibration is NOT valid for every clip.
// Production and offline exports must use prepareRocketboxMotion version 3.
export function retargetLegacy(g, reference) {
 if(g.json.asset.extras?.tidewaterMotionVersion>=2)return false;
 const base=neutralRotations(g),correct=neutralRotations(reference),corrections=new Map();
 for(const [name,q] of base)if(correct.has(name))corrections.set(name,qmul(correct.get(name),qinv(q)));
 const written=new Set();
 for(const a of g.json.animations)for(const c of a.channels){
 if(c.target.path!=='rotation')continue;const s=a.samplers[c.sampler],fix=corrections.get(g.json.nodes[c.target.node].name);
 if(!fix||written.has(s.output))continue;if(s.interpolation==='CUBICSPLINE')throw Error('Cubic retarget unsupported');
 const v=g.read(s.output);for(let i=0;i<v.length;i+=4){const q=qmul(fix,Array.from(v.slice(i,i+4))),n=Math.hypot(...q);for(let k=0;k<4;k++)v[i+k]=q[k]/n;}
 g.write(s.output,v);written.add(s.output);
 }
 g.json.asset.extras={...g.json.asset.extras,tidewaterMotionVersion:2,retarget:'neutral-basis-calibrated-from-world-space-baked-reference'};
 return true;
}
export function runtimeData(g) {
 const nodes=g.json.nodes.map(n=>{if(n.matrix)throw Error('Matrix nodes not supported in CPU fixture');return {name:n.name||'',children:n.children||[],t:n.translation||[0,0,0],r:n.rotation||[0,0,0,1],s:n.scale||[1,1,1]};});
 const animations=g.json.animations.map(a=>{const channels=a.channels.map(c=>{const s=a.samplers[c.sampler];return {node:c.target.node,path:c.target.path,times:g.read(s.input),values:g.read(s.output),step:s.interpolation==='STEP'};});
 const t0=Math.min(...channels.map(c=>c.times[0]));for(const c of channels)for(let i=0;i<c.times.length;i++)c.times[i]-=t0;
 return {name:a.name,duration:Math.max(...channels.map(c=>c.times[c.times.length-1])),channels};});
 return {json:g.json,nodes,roots:g.json.scenes[g.json.scene||0].nodes,animations,skins:g.json.skins.map(s=>({joints:s.joints,inverseBindMatrices:g.read(s.inverseBindMatrices)}))};
}

export function makeLocomotionInPlace(g) {
 const results=[];
 for(const a of g.json.animations||[]){
  if(!/^(walk|run)_/.test(a.name)||a.extras?.tidewaterMotion?.inPlace)continue;
  // Legacy Rocketbox exports put extracted world motion on the top-level armature.
  const roots=new Set(g.json.scenes[g.json.scene||0].nodes);
  const c=a.channels.find(c=>c.target.path==='translation'&&roots.has(c.target.node));
  if(!c)continue;
  const s=a.samplers[c.sampler];if(s.interpolation==='CUBICSPLINE')throw Error('Cubic root motion unsupported');
  const t=g.read(s.input),v=g.read(s.output),duration=t[t.length-1]-t[0];
  const distance=Math.hypot(v[v.length-3]-v[0],v[v.length-1]-v[2]);
  if(duration<=0||distance<0.01)continue;
  for(let i=0;i<v.length;i+=3){v[i]=v[0];v[i+2]=v[2];}
  g.write(s.output,v);
  const motion={inPlace:true,speed:distance/duration,sourceDistance:distance,sourceDuration:duration};
  a.extras={...a.extras,tidewaterMotion:motion};results.push({clip:a.name,...motion});
 }
 return results;
}
