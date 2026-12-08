import {plates} from './Layer studio/catalog.js';
import {channels,slots,signal} from './Layer studio/slots.js';
import * as T from 'three';
import {OrbitControls} from './lib/OrbitControls.js';
import {GLTFLoader} from './lib/loaders/GLTFLoader.js';
const $=id=>document.getElementById(id);
const params=new URLSearchParams(location.search);
const sensorFit=params.has('sensor');
const sensorDock=params.get('sensor')==='dock';
const optical=params.has('optics')||sensorFit;
let bench;
const canvas=document.querySelector('canvas'), scene=new T.Scene();
const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.outputColorSpace=T.SRGBColorSpace;
renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.2;
const camera=new T.PerspectiveCamera(33,1,.005,3);
const orbit=new OrbitControls(camera,canvas);orbit.minDistance=.12;orbit.maxDistance=1;
function pose(rear){orbit.target.set(0,0,.026+Number($('explode').value)*.002);
camera.position.copy(orbit.target).add(new T.Vector3(rear?.13:.12,.044,rear?-.39:.39));orbit.update()}
pose(false);$('front').onclick=()=>pose(false);$('back').onclick=()=>pose(true);
scene.add(new T.HemisphereLight(0xffe6d9,0x596787,2));
for(const [x,y,z,c,p] of [[-.17,.22,.32,0xffe2ce,3],[.2,.06,.12,0xffaac8,1.3],[.1,.2,-.25,0xd1d5ff,1.8]]){
 const l=new T.DirectionalLight(c,p);l.position.set(x,y,z);scene.add(l)}
const textureLoader=new T.TextureLoader();
const sky=textureLoader.load('./Cloud%20artwork.png',draw);sky.colorSpace=T.SRGBColorSpace;
sky.flipY=false;sky.repeat.y=1.22;sky.offset.y=.08;
function drawnTexture(width,height,paint){
 const c=document.createElement('canvas');c.width=width;c.height=height;paint(c.getContext('2d'));const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;return tex}
const water=drawnTexture(16,256,ctx=>{const g=ctx.createLinearGradient(0,0,0,256);
for(const [y,c] of [[0,'transparent'],[.701,'transparent'],[.71,'#acdcd7'],[.76,'#30bace'],[1,'#11477e']])g.addColorStop(y,c);ctx.fillStyle=g;ctx.fillRect(0,0,16,256)});
water.flipY=false;
const glow=drawnTexture(512,512,ctx=>{ctx.filter='blur(19px)';ctx.lineWidth=24;ctx.strokeStyle='#e14894';ctx.beginPath();
for(let i=0;i<6;i++){const a=i*Math.PI/3-Math.PI/2;const x=256+180*Math.cos(a),y=256+180*Math.sin(a);i?ctx.lineTo(x,y):ctx.moveTo(x,y)}ctx.closePath();ctx.stroke()});
const halo=new T.Mesh(new T.PlaneGeometry(.242,.242),new T.MeshBasicMaterial({map:glow,transparent:true,opacity:.55,depthWrite:false,side:T.FrontSide}));halo.position.z=-.009;scene.add(halo);
const groups=[
 ['Rear guide and baffle',/Rear_opal|Rear_light/],['Rear cover',/Removable_rear/],['Magnet pairs',/Bezel_magnet|Tray_magnet/],['Wall bracket and pin',/Wall_backplate|Door_pivot_pin/],['Housing',/Printed_rear/],['Electronics',/ESP32|DC_converter|LED_strip/],['Plate supports',/Lower_comb|Shelf|Keyed|Top_keeper/],['Rear reflector',/Rear_reflector/],['Sunset clouds',/Sunset_clouds/],['Honeycomb',/Open_honeycomb/],['Jade hills',/Jade_hills/],['Shoreline',/Reeds_and|Shoreline/],['Front glazing',/Front_glazing/],['Front diffuser',/Opal_perimeter/],['Front bezel',/Printed_front/]];
if(optical)groups.push(['Smoked liners',/Smoked_liner/],['Perimeter LEDs',/LED_carrier/]);
if(sensorFit){
 groups.push(['Front sensor and cable',/Module envelope|pigtail|harness|Plug envelope|Dock base|Dock pin|Bezel contact carrier|Bezel pad/]);
 const release=$('release');
 release.textContent=sensorDock?'Lift bezel (contacts separate)':'Lift bezel (unplugged)';
 const note=document.createElement('p');
 note.className='hint';note.id='sensorServiceNote';
 note.textContent=sensorDock?'The four contact pairs separate as the bezel lifts. Each side keeps its own wiring.':'The 28 mm service view assumes the plug has been disconnected. The modeled cable can straighten to at most 7.8 mm of connected lift.';
 release.setAttribute('aria-describedby',note.id);
 release.after(note);
}
const labels=new Map();
const checks=new Map();let objects=[],model=null,serial=0,currentUrl='',stamp='';
for(const [i,[key,name,title,method]] of plates.entries()){
 const label=document.createElement('label'),box=document.createElement('input'),span=document.createElement('span'),detail=document.createElement('small');
 box.type='checkbox';box.checked=true;box.onchange=update;span.append((i+1)+' · '+title,detail);
 detail.textContent=(name.includes('accent')?'Empty':'Default')+' · '+method;
 label.append(box,span);$('artSlots').append(label);checks.set(name,box);labels.set(key,detail);
}
for(const [name] of groups){if(checks.has(name))continue;const box=document.createElement('input');box.type='checkbox';box.checked=true;const label=document.createElement('label');label.append(box,name);$('layerList').append(label);checks.set(name,box);box.onchange=update}
function draw(){renderer.render(scene,camera)}
function update(){
 const separation=+$('explode').value,brightness=+$('light').value/100;
 const service=Number($('door').value);
 const pull=.006*Math.min(service/20,1),angle=82*Math.max((service-20)/80,0);
 const rot=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),-angle*Math.PI/180);
 const pivot=new T.Vector3(-.0802,0,-.0015);
 for(const {obj,home,orientation,group,stage} of objects){
   obj.visible=(checks.get(group)?.checked??true) && (!applied.has(group)||obj.userData.artPreview===true);
   obj.position.copy(home);obj.quaternion.copy(orientation);
   obj.position.z+=stage*separation*.001+(obj.userData.serviceLift||0);
   if(obj.name==='Door_pivot_pin')obj.position.z+=pull;
   else if(obj.name!=='Wall_backplate'){
     obj.position.sub(pivot).applyQuaternion(rot).add(pivot);obj.position.z+=pull;obj.quaternion.premultiply(rot);
   }
 }
 bench?.update(objects,separation);
 $('dv').value=service===0?'Closed':service<=20?(pull*1000).toFixed(1)+' mm':angle.toFixed(0)+'°';
 halo.visible=checks.get('Rear guide and baffle').checked&&checks.get('Housing').checked;halo.material.opacity=brightness*(1-service/100)*(optical?.24:1);
 $('ev').value=separation+' mm';$('lv').value=Math.round(brightness*100)+'%';draw()}
function dispose(root){const mats=new Set(),tex=new Set();root.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material)mats.add(o.material)});for(const mat of mats){for(const v of Object.values(mat))if(v?.isTexture&&v!==sky&&v!==water)tex.add(v);mat.dispose()}for(const t of tex)t.dispose()}
async function attachSensorFit(root){
 const response=await fetch('Optical%20bench/'+(sensorDock?'sensor-dock.json':'sensor-fit.json'));
 if(!response.ok)throw Error('Sensor study unavailable');
 const parts=await response.json();
 for(const [name,data] of Object.entries(parts)){
   let obj=root.getObjectByName(name),material;
   if(obj){
     const meshes=[];
     obj.traverse(m=>{if(m.isMesh)meshes.push(m)});
     material=meshes[0]?.material;
     for(const mesh of meshes){mesh.geometry.dispose();if(mesh===obj){mesh.geometry=new T.BufferGeometry()}else mesh.removeFromParent()}
   }else{
     obj=new T.Group();obj.name=name;root.add(obj);
     obj.userData.stack=/Module|pigtail|Bezel contact carrier|Bezel pad/.test(name)?8:0;
     material=new T.MeshStandardMaterial({color:name==='Module envelope'?0x283e43:/Dock base|Plug envelope|Bezel contact carrier/.test(name)?0x8d9b9c:0xe6a759,roughness:.54});
   }
   const geometry=new T.BufferGeometry();
   geometry.setAttribute('position',new T.Float32BufferAttribute(data.v.flat().map(mm=>mm*.001),3));
   geometry.setIndex(data.t.flat());geometry.computeVertexNormals();
   const mesh=new T.Mesh(geometry,material);mesh.name=name+' · fit study';obj.add(mesh);
 }
}
async function load(){
 const straight=$('shell').value==='straight';$('radius').disabled=straight;$('door').disabled=straight;
 if(straight)$('door').value=0;
 const id=++serial,r=straight?13:[8,13,18][+$('radius').value],url=(optical?'Optical%20bench/':straight?'Front%20cassette/':r===13?'':'R'+r+'/')+'Assembly.glb';
 $('rv').value=r+' mm';$('status').textContent='Loading '+r+' mm model…';
 try{const head=await fetch(url,{method:'HEAD',cache:'no-store'});if(!head.ok)throw Error(head.status);
 const tag=head.headers.get('Last-Modified')||'';const gltf=await new GLTFLoader().loadAsync(url+'?v='+encodeURIComponent(tag));
 if(sensorFit)await attachSensorFit(gltf.scene);
 if(id!==serial){dispose(gltf.scene);return}if(model){scene.remove(model);dispose(model)}
 model=gltf.scene;objects=[];$('release').setAttribute('aria-pressed','false');model.traverse(obj=>{
 if(!Object.hasOwn(obj.userData,'stack'))return;
 const group=groups.find(g=>g[1].test(obj.name))?.[0];objects.push({obj,group,home:obj.position.clone(),orientation:obj.quaternion.clone(),stage:obj.userData.stack});
 obj.traverse(mesh=>{if(!mesh.isMesh)return;
 if(group==='Sunset clouds'){mesh.material=new T.MeshStandardMaterial({map:sky,emissive:0xffffff,emissiveMap:sky,emissiveIntensity:.3})}
 if(group==='Front glazing'){mesh.material=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{},vertexShader:`varying vec3 eye; varying vec3 norm; void main(){vec4 p=modelViewMatrix*vec4(position,1.); eye=-p.xyz;norm=normalMatrix*normal;gl_Position=projectionMatrix*p;}`,fragmentShader:`varying vec3 eye; varying vec3 norm; void main(){vec3 r=reflect(-normalize(eye),normalize(norm));float streak=smoothstep(.20,.29,r.x+.46*r.y)*(1.-smoothstep(.31,.50,r.x+.46*r.y));float edge=pow(1.-abs(dot(normalize(eye),normalize(norm))),3.);gl_FragColor=vec4(.81,.88,.93,.023+.14*streak+.20*edge);}`})}
 if(obj.name.startsWith('Reeds_and')){mesh.material=new T.MeshStandardMaterial({color:0xc19c7c,side:T.DoubleSide})}
 if(group==='Jade hills'){mesh.material=new T.MeshStandardMaterial({color:0x465a48,roughness:.82,metalness:.04})}
 });});
 scene.add(model);currentUrl=url;stamp=tag;update();await syncArt();$('status').textContent='Drag to orbit · Scroll to zoom';
 }catch(e){if(id===serial)$('status').textContent='Model unavailable · '+e.message}}
$('shell').onchange=load;$('radius').oninput=load;$('explode').oninput=update;$('light').oninput=update;$('door').oninput=update;
orbit.addEventListener('change',draw);
new ResizeObserver(()=>{const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();draw()}).observe(canvas);
const applied=new Map();let artVersion=0;
async function syncArt(){
 const version=++artVersion;
 const rows=await slots(s=>s.getAll());
 for(const [key,group,,method] of plates){const row=rows.find(r=>r.slot===key);labels.get(key).textContent=row?(row.name||'Custom artwork')+' · '+(row.method||method):(group.includes('accent')?'Empty':'Default')+' · '+method}
 const overlays=await Promise.all(rows.map(async row=>{
   const [group,z,stage]=channels[row.slot],bitmap=await createImageBitmap(row.blob,{imageOrientation:'flipY'});
   const texture=new T.Texture(bitmap);texture.colorSpace=T.SRGBColorSpace;texture.needsUpdate=true;
   const obj=new T.Mesh(new T.PlaneGeometry(optical?.136:.129,optical?.15704:.148956),new T.MeshStandardMaterial({map:texture,side:T.DoubleSide,transparent:true,alphaTest:.03}));
   obj.geometry.translate(0,0,z);obj.userData.artPreview=true;
   return {obj,group,home:obj.position.clone(),orientation:obj.quaternion.clone(),stage};
 }));
 function release(item){const m=item.obj.material;m.map.image.close();m.map.dispose();m.dispose();item.obj.geometry.dispose();scene.remove(item.obj)}
 if(version!==artVersion){overlays.forEach(release);return}
 for(const item of applied.values())release(item);applied.clear();
 objects=objects.filter(i=>!i.obj.userData.artPreview);
 for(const item of overlays){applied.set(item.group,item);objects.push(item);scene.add(item.obj)}update();
}
window.addEventListener('storage',e=>{if(e.key===signal)syncArt().catch(console.error)});
if(optical){
 const module=await import('./Optical bench/bench.js');
 bench=module.mount({T,scene,renderer,camera,orbit,canvas,plates,labels,checks,update,draw,getObjects:()=>objects});
 const poses=await import('./Optical bench/poses.js');
 poses.mount({camera,orbit,checks,update});
}
load();

let step=groups.length-1;
function through(delta){step=Math.max(0,Math.min(groups.length-1,step+delta));groups.forEach(([n],i)=>checks.get(n).checked=i<=step);update();$('stepLabel').textContent=groups[step][0]}
$('prev').onclick=()=>through(-1);$('next').onclick=()=>through(1);
$('release').onclick=()=>{
 const releasing=$('release').getAttribute('aria-pressed')!=='true';
 $('release').setAttribute('aria-pressed',String(releasing));
 for(const item of objects){
   if(item.obj.name.startsWith('Printed_front_bezel')||item.obj.name.startsWith('Bezel_magnet')||(sensorFit&&/Module envelope|Front pigtail|Bezel contact carrier|Bezel pad/.test(item.obj.name))){
     item.obj.userData.serviceLift=releasing ? .028 : 0;
   }
 }
 update();
};