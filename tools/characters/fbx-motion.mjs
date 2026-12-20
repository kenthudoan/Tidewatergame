// Offline, dependency-free Rocketbox FBX animation reader. Not shipped in the game bundle.
// Minimal bounded zlib/DEFLATE decoder for offline FBX typed arrays.
function inflateZlib(bytes,expected) {
 const out=new Uint8Array(expected);let used=0,byte=2,bit=0;
 if((bytes[0]&15)!==8||((bytes[0]<<8)+bytes[1])%31||bytes[1]&32)throw Error('Unsupported zlib header');
 const read=n=>{let v=0;for(let i=0;i<n;i++){if(byte>=bytes.length-4)throw Error('Truncated deflate');v|=((bytes[byte]>>bit)&1)<<i;if(++bit===8){bit=0;byte++;}}return v;};
 const tree=lengths=>{const count=new Uint16Array(16),next=new Uint16Array(16),tables=Array.from({length:16},()=>new Map());
 for(const n of lengths)if(n)count[n]++;let code=0;
 for(let i=1;i<16;i++){code=(code+count[i-1])<<1;next[i]=code;}
 lengths.forEach((n,s)=>{if(!n)return;let c=next[n]++,rev=0;for(let i=0;i<n;i++){rev=(rev<<1)|(c&1);c>>=1;}tables[n].set(rev,s);});return tables;};
 const decode=t=>{let c=0;for(let n=1;n<16;n++){c|=read(1)<<(n-1);if(t[n].has(c))return t[n].get(c);}throw Error('Invalid Huffman code');};
 const emit=v=>{if(used>=out.length)throw Error('Inflate overflow');out[used++]=v;};
 const lb=[3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258];
 const le=[0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0];
 const db=[1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577];
 const de=[0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13];
 let final=0;
 do {
 final=read(1);const type=read(2);
 if(type===0){if(bit){bit=0;byte++;}const n=read(16),nn=read(16);if((n^nn)!==65535)throw Error('Bad stored block');for(let i=0;i<n;i++)emit(read(8));continue;}
 if(type===3)throw Error('Invalid block');
 let lit,dist;
 if(type===1){lit=tree(Array.from({length:288},(_,i)=>i<144?8:i<256?9:i<280?7:8));dist=tree(Array(32).fill(5));}
 else {
 const nl=257+read(5),nd=1+read(5),nc=4+read(4),order=[16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15],cl=Array(19).fill(0);
 for(let i=0;i<nc;i++)cl[order[i]]=read(3);const ct=tree(cl),lengths=[];
 while(lengths.length<nl+nd){const c=decode(ct);if(c<16)lengths.push(c);else{const n=c===16?3+read(2):c===17?3+read(3):11+read(7),v=c===16?lengths[lengths.length-1]:0;if(v===undefined)throw Error('Invalid repeat');for(let i=0;i<n;i++)lengths.push(v);}}
 if(lengths.length!==nl+nd)throw Error('Invalid code count');lit=tree(lengths.slice(0,nl));dist=tree(lengths.slice(nl));
 }
 for(;;){const s=decode(lit);if(s<256)emit(s);else if(s===256)break;else{
 const i=s-257;if(i<0||i>=lb.length)throw Error('Invalid length');const len=lb[i]+read(le[i]),di=decode(dist);
 if(di>=db.length)throw Error('Invalid distance');const distance=db[di]+read(de[di]);if(distance>used)throw Error('Invalid backreference');
 for(let k=0;k<len;k++)emit(out[used-distance]);}}
 }while(!final);
 if(used!==expected)throw Error('Decoded array length mismatch');
 let a=1,b=0;for(const v of out){a=(a+v)%65521;b=(b+a)%65521;}
 const n=bytes.length,adler=((bytes[n-4]<<24)|(bytes[n-3]<<16)|(bytes[n-2]<<8)|bytes[n-1])>>>0;
 if((((b<<16)|a)>>>0)!==adler)throw Error('Adler32 mismatch');
 return out;
}
function inspectFBX(bytes){
 const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),version=d.getUint32(23,true),wide=version>=7500;
 let o=27;const arrEnc={}; const text=(start,len)=>{let s='';for(let i=start;i<start+len;i++)s+=String.fromCharCode(bytes[i]);return s;};
 const uint=()=>{const v=wide?Number(d.getBigUint64(o,true)):d.getUint32(o,true);o+=wide?8:4;return v;};
 const prop=()=>{const t=String.fromCharCode(bytes[o++]);if(t==='L'){const v=Number(d.getBigInt64(o,true));o+=8;return v;}
 if(t==='I'){const v=d.getInt32(o,true);o+=4;return v;}if(t==='D'){const v=d.getFloat64(o,true);o+=8;return v;}
 if(t==='F'){const v=d.getFloat32(o,true);o+=4;return v;}if(t==='Y'){const v=d.getInt16(o,true);o+=2;return v;}
 if(t==='C')return !!bytes[o++];
 if(t==='S'||t==='R'){const n=d.getUint32(o,true);o+=4;const v=t==='S'?text(o,n):null;o+=n;return v;}
 if('fdlibc'.includes(t)){const n=d.getUint32(o,true),enc=d.getUint32(o+4,true),len=d.getUint32(o+8,true);o+=12;arrEnc[enc]=(arrEnc[enc]||0)+1;const v={type:t,count:n,encoding:enc,length:len,offset:o};o+=len;return v;}
 throw Error('Unknown FBX property '+t+' '+o);};
 function node(){const end=uint(),np=uint(),pl=uint(),nl=bytes[o++];if(end===0)return null;const name=text(o,nl);o+=nl;const properties=[];for(let i=0;i<np;i++)properties.push(prop());const children=[];
 while(o<end){const child=node();if(!child)break;children.push(child);}o=end;return {name,properties,children};}
 const nodes=[];while(o+25<bytes.length){const n=node();if(!n)break;nodes.push(n);}
 return {nodes,arrEnc,version};
}
function fbxAnimation(bytes,{Matrix4,Quaternion,Vector3}){
 const tree=inspectFBX(bytes),d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const root=name=>tree.nodes.find(n=>n.name===name);
 const objectNodes=root('Objects').children,connections=root('Connections').children.map(n=>n.properties);
 const objects=new Map(objectNodes.map(n=>[n.properties[0],n]));
 const models=new Map();
 const getProps=n=>Object.fromEntries((n.children.find(c=>c.name==='Properties70')?.children||[]).map(c=>[c.properties[0],c.properties.slice(4)]));
 const read=a=>{
  const width={f:4,d:8,l:8,i:4}[a.type],out=[];
  const data=a.encoding?inflateZlib(bytes.subarray(a.offset,a.offset+a.length),a.count*width):bytes.subarray(a.offset,a.offset+a.length);
  const view=new DataView(data.buffer,data.byteOffset,data.byteLength);
  for(let k=0;k<a.count;k++){const o=k*width;out.push(a.type==='f'?view.getFloat32(o,true):a.type==='d'?view.getFloat64(o,true):a.type==='l'?Number(view.getBigInt64(o,true)):view.getInt32(o,true));}return out;};
 for(const n of objectNodes)if(n.name==='Model')models.set(n.properties[0],{id:n.properties[0],name:n.properties[1].split('\0')[0],props:getProps(n),curves:{},parent:null});
 const curves=new Map();
 for(const n of objectNodes)if(n.name==='AnimationCurve'){
  const get=name=>n.children.find(c=>c.name===name)?.properties[0];
  curves.set(n.properties[0],{times:read(get('KeyTime')).map(t=>t/46186158000),values:read(get('KeyValueFloat'))});
 }
 for(const c of connections){
  if(c[0]==='OO'&&models.has(c[1])&&models.has(c[2]))models.get(c[1]).parent=c[2];
  if(c[0]!=='OP'||!curves.has(c[1]))continue;
  const link=connections.find(x=>x[0]==='OP'&&x[1]===c[2]&&models.has(x[2]));
  if(!link)continue;
  const model=models.get(link[2]),property=link[3],axis=c[3].slice(-1);
  (model.curves[property]??={})[axis]=curves.get(c[1]);
 }
 const order=[],visited=new Set();
 function visit(m){if(visited.has(m.id))return;if(m.parent)visit(models.get(m.parent));visited.add(m.id);order.push(m);}
 for(const m of models.values())visit(m);
 const timeSet=new Set();for(const c of curves.values())for(const t of c.times)timeSet.add(t);
 const times=[...timeSet].sort((a,b)=>a-b),start=times[0],end=times[times.length-1];
 function sample(c,t,fallback){if(!c)return fallback;if(t<=c.times[0])return c.values[0];let i=0;while(i<c.times.length-2&&c.times[i+1]<t)i++;
  const a=c.times[i],b=c.times[i+1],f=Math.max(0,Math.min(1,(t-a)/(b-a)));return c.values[i]+(c.values[i+1]-c.values[i])*f;}
 const ax=new Vector3(1,0,0),ay=new Vector3(0,1,0),az=new Vector3(0,0,1),tmp=new Quaternion();
 const euler=v=>new Quaternion().setFromAxisAngle(az,v[2]*Math.PI/180).multiply(tmp.setFromAxisAngle(ay,v[1]*Math.PI/180)).multiply(tmp.setFromAxisAngle(ax,v[0]*Math.PI/180));
 function pose(t){
  const out=new Map();
  for(const m of order){
   for(const name of ['RotationOffset','RotationPivot','ScalingOffset','ScalingPivot'])if((m.props[name]||[]).some(v=>Math.abs(v)>1e-6))throw Error('Unsupported pivot '+m.name);
   if((m.props.RotationOrder?.[0]||0)!==0)throw Error('Unexpected Euler order');
   const value=(name,def)=>{const v=m.props[name]||def,c=m.curves[name]||{};return ['X','Y','Z'].map((a,i)=>sample(c[a],t,v[i]));};
   const position=new Vector3(...value('Lcl Translation',[0,0,0])),scale=new Vector3(...value('Lcl Scaling',[1,1,1]));
   const rotation=euler(m.props.PreRotation||[0,0,0]).multiply(euler(value('Lcl Rotation',[0,0,0]))).multiply(euler(m.props.PostRotation||[0,0,0]).invert());
   const local=new Matrix4().compose(position,rotation,scale);
   const matrix=m.parent?new Matrix4().multiplyMatrices(out.get(models.get(m.parent).name).matrix,local):local;
   out.set(m.name,{matrix,position:new Vector3().setFromMatrixPosition(matrix),rotation:new Quaternion().setFromRotationMatrix(new Matrix4().extractRotation(matrix))});
  }return out;
 }
 return {pose,models,times,start,end,duration:end-start,globals:getProps(root('GlobalSettings'))};
}

export { fbxAnimation as readRocketboxFBX };
