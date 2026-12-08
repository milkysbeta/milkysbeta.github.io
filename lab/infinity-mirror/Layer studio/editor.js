import {buildTips,curvePath,handleX,edgeDefaults,validateSvg} from './tips.js';
import {slots,signal} from './slots.js';
import {plates,methods} from './catalog.js';
const slotMenu=document.getElementById('slot'),processMenu=document.getElementById('method');
slotMenu.replaceChildren(...plates.map(([key,,name],i)=>new Option((i+1)+' · '+name,key)));
processMenu.replaceChildren(...methods.map(name=>new Option(name,name)));
slotMenu.onchange=()=>{processMenu.value=plates.find(p=>p[0]===slotMenu.value)[3]};
slotMenu.onchange();
const ns='http://www.w3.org/2000/svg', $=id=>document.getElementById(id);
const keys=['name','slot','method','holder','x','y','scale','angle','words','baseline','size','ink','ending','tipHeight'];
const engineOrigin=location.origin;
let source=null,currentId=null,engine=null,drag=null,revision=0;
const status=s=>{$('status').textContent=s};
function elem(tag,attrs={}){const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);return e}
const db=new Promise((resolve,reject)=>{const req=indexedDB.open('infinity-mirror-artwork',1);req.onupgradeneeded=()=>req.result.createObjectStore('layers',{keyPath:'id'});req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});
async function transact(mode,action){const store=await db;return new Promise((ok,fail)=>{const tx=store.transaction('layers',mode),req=action(tx.objectStore('layers'));tx.oncomplete=()=>ok(req.result);tx.onabort=tx.onerror=()=>fail(tx.error)})}
async function list(){const rows=await transact('readonly',s=>s.getAll());$('library').replaceChildren(...rows.sort((a,b)=>b.updated-a.updated).map(row=>new Option(row.values.slot+' · '+row.values.name,row.id)));if(currentId)$('library').value=currentId}
function values(){return Object.fromEntries(keys.map(k=>[k,$(k).value]))}
function num(key){return Number($(key).value)||0}
const fmt=x=>Number(x.toFixed(4));
const optical=new URLSearchParams(location.search).has('optics');
const plateWidth=optical?136:129,plateHeight=plateWidth*2/Math.sqrt(3);
if(optical)document.querySelector('#holder option[value="cad"]').textContent='Two lower ears · optical bench';
const corners=Array.from({length:6},(_,i)=>{const a=(i*60-90)*Math.PI/180;return [Math.cos(a)*plateHeight/2,Math.sin(a)*plateHeight/2]});
function edgePoint(a,b){const t=4/Math.sqrt(3)/Math.hypot(b[0]-a[0],b[1]-a[1]);return a.map((v,i)=>fmt(v+(b[i]-v)*t)).join(' ')}
const outline=corners.map((v,i)=> (i?'L':'M')+edgePoint(v,corners[(i+5)%6])+' A4 4 0 0 1 '+edgePoint(v,corners[(i+1)%6])).join(' ')+' Z';
function guides(target){
 target.append(elem('path',{d:outline,fill:'none',stroke:'#dfccb2','stroke-width':.48,'stroke-dasharray':'2 1.5'}));
 const holder=$('holder').value;
 const marks=holder==='cad'&&optical?[240,300].map(a=>({x:68.9,y:-4,w:2.5,h:8,rot:-a})):holder==='cad'?[0,2,4].map(i=>({x:61.5,y:-14,w:3,h:10,rot:-i*60})):holder==='feet'?[{x:-25,y:54,w:5,h:3},{x:20,y:54,w:5,h:3}]:holder==='tabs'?[{x:-64,y:5,w:5,h:6},{x:59,y:5,w:5,h:6}]:[];
 for(const m of marks)target.append(elem('rect',{x:m.x,y:m.y,width:m.w,height:m.h,transform:'rotate('+(m.rot||0)+')',fill:'#ffac4c','fill-opacity':.65,stroke:'#4c351a','stroke-width':.4}));
}
let curveY=[...edgeDefaults],handle=null,cutCache=null;
if(window.parent!==window)document.body.classList.add('embedded');
function cutGeometry(){
 const config={x:num('x'),y:num('y'),angle:num('angle'),scale:Math.max(.01,num('scale')/100)*Math.max(plateWidth/source.w,plateHeight/source.h)};
 const key=JSON.stringify([config,curveY,num('tipHeight')]);
 if(cutCache?.source!==source||cutCache.key!==key){
   const result=buildTips(source,config,curveY,num('tipHeight'),outline);
   cutCache={source,key,...result};
 }
 return cutCache;
}
function curveControls(root){
 const h=num('tipHeight');
 for(const [offset,color] of [[0,'#92e7d0'],[h,'#e5b885']]){
  root.append(elem('path',{d:curvePath(curveY,offset),fill:'none',stroke:color,'stroke-width':.55,'stroke-dasharray':offset?'1.5 1':'3 1'}));
 }
 root.append(elem('polyline',{points:handleX.map((x,i)=>x+','+curveY[i]).join(' '),fill:'none',stroke:'#bad9ce','stroke-width':.26}));
 handleX.forEach((x,i)=>root.append(elem('circle',{cx:x,cy:curveY[i],r:2,fill:'#e2f9ed',stroke:'#264d40','stroke-width':.6,'data-handle':i})));
}
function draw(root=$('plate'),exporting=false){
 const tapered=$('ending').value==='tips';$('tipOptions').hidden=!tapered;$('tipValue').value=num('tipHeight')+' mm';$('zoomValue').value=num('scale')+'%';
 root.replaceChildren();const defs=elem('defs'),clip=elem('clipPath',{id:'plateClip'});clip.append(elem('path',{d:outline}));defs.append(clip);root.append(defs);
 if(!exporting)root.append(elem('path',{d:outline,fill:'#202324'}));
 const visible=elem('g',{'clip-path':'url(#plateClip)'});root.append(visible);
 if(source&&tapered){
  try{const cut=(!exporting&&(handle!==null||drag)&&cutCache?.source===source)?cutCache:cutGeometry();
   visible.append(elem('path',{d:cut.d,fill:'#aaa9a2','fill-rule':'evenodd','data-cut':'solid'}));
   if(exporting)visible.lastChild.setAttribute('fill','#161717');
  }catch(e){if(exporting)throw e;status(e.message);}
 }else if(source){
  const scale=Math.max(.01,num('scale')/100)*Math.max(plateWidth/source.w,plateHeight/source.h);
  const group=elem('g',{transform:'translate('+num('x')+' '+num('y')+') rotate('+num('angle')+') scale('+scale+') translate('+(-source.w/2)+' '+(-source.h/2)+')'});
  if(exporting&&source.svg){const v=parse(source.svg);v.setAttribute('width',source.w);v.setAttribute('height',source.h);group.append(document.importNode(v,true))}
  else group.append(elem('image',{width:source.w,height:source.h,href:source.uri}));
  visible.append(group);
 }
 if($('words').value){const t=elem('text',{x:0,y:num('baseline'),'text-anchor':'middle','font-family':'Georgia,serif','font-size':Math.max(1,num('size')),fill:$('ink').value});t.textContent=$('words').value;visible.append(t)}
 if(!exporting&&$('guides').checked)guides(root);
 if(tapered&&!exporting)curveControls(root);
}
function parse(s){const d=new DOMParser().parseFromString(s,'image/svg+xml');if(d.querySelector('parsererror')||d.documentElement.localName!=='svg')throw Error('Could not read that SVG.');return d.documentElement}
function readData(blob){return new Promise((ok,fail)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>fail(r.error);r.readAsDataURL(blob)})}
async function artwork(blob){
 const rev=++revision;let svg=null;
 if(blob.type==='image/svg+xml'){
  if(blob.size>1500000)throw Error('SVG import limit is 1.5 MB. Simplify the paths first.');
  const el=parse(await blob.text());validateSvg(el,blob.size);
  // Preserve paths, gradients and lettering; accept self-contained artwork only.
  if(el.querySelector('script,foreignObject,iframe,style,animate,animateTransform,set')||[el,...el.querySelectorAll('*')].some(n=>[...n.attributes].some(a=>/^on/i.test(a.localName)||(/^(href|src)$/i.test(a.localName)&&!a.value.startsWith('#'))||/url\(\s*['"]?(?!#)[a-z]+:/i.test(a.value))))throw Error('Export a standalone SVG with inline fills and internal references, or import a PNG.');
  svg=new XMLSerializer().serializeToString(el);
 }
 const uri=await readData(blob),img=new Image();img.src=uri;await img.decode();
 if(rev!==revision)return;
 source={svg,uri,w:img.naturalWidth,h:img.naturalHeight};if(!svg)$('ending').value='whole';status('Artwork loaded. Placement stays editable.');draw();
}
function download(blob,suffix){const a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download=($('name').value.trim()||'Mirror plate')+suffix;a.click();setTimeout(()=>URL.revokeObjectURL(url),5000)}
function exportSvg(){const root=elem('svg',{width:plateWidth+'mm',height:plateHeight+'mm',viewBox:[-plateWidth/2,-plateHeight/2,plateWidth,plateHeight].join(' ')});draw(root,true);return new Blob([new XMLSerializer().serializeToString(root)],{type:'image/svg+xml'})}
function guarded(fn){return async(...args)=>{try{await fn(...args)}catch(e){status(e.message||String(e))}}}
$('vector').onclick=guarded(()=>download(exportSvg(),'.svg'));
async function pngArt(){
 const im=new Image();im.src=await readData(exportSvg());await im.decode();
 const c=document.createElement('canvas');c.height=1600;c.width=Math.round(1600*plateWidth/plateHeight);
 c.getContext('2d').drawImage(im,0,0,c.width,c.height);
 return await new Promise(r=>c.toBlob(r));
}
$('raster').onclick=guarded(async()=>download(await pngArt(),'.png'));
$('apply').onclick=guarded(async()=>{
 if(!source&&!$('words').value)throw Error('Add artwork first.');
 const slot=$('slot').value,blob=await pngArt();await slots(s=>s.put({slot,blob,name:$('name').value,method:$('method').value}),'readwrite');
 localStorage.setItem(signal,crypto.randomUUID());status('Applied to '+slot+'. Select Assembly to orbit it.');
});
$('resetSlot').onclick=guarded(async()=>{await slots(s=>s.delete($('slot').value),'readwrite');localStorage.setItem(signal,crypto.randomUUID());status('Restored the original modeled slot.');});
let presetRequest=0;
async function preset(name){const request=++presetRequest;const url={'Coastal ranges':'presets/Jade_hills.svg','Beach edge':'presets/Reeds_and_shoreline.svg','Tidal honeycomb':'presets/Open_honeycomb.svg','Asanoha':'presets/asanoha.svg','Cubes':'presets/cubes.svg','Petal tunnel':'presets/petal.png'}[name];if(!url)return;const plate=plates.find(p=>p[2]===name);if(plate){slotMenu.value=plate[0];slotMenu.onchange();$('ending').value='whole'}const r=await fetch(url);if(!r.ok)throw Error('Snapshot unavailable.');const blob=await r.blob();if(request!==presetRequest)return;await artwork(blob);if(request!==presetRequest)return;$('name').value=name;currentId=null;}
$('preset').onchange=guarded(()=>preset($('preset').value));
$('import').onclick=()=>$('file').click();$('file').onchange=guarded(async()=>{const f=$('file').files[0];if(f)await artwork(f);$('file').value=''});
$('engine').onclick=()=>{engine=window.open(new URL('../mono/#mirror-layer',location.href).href,'mirror-pattern-capture');status(engine?'Choose a look, freeze it, then send its appearance or contours.':'Allow the Pattern Engine window to open.')};
window.addEventListener('message',guarded(async e=>{if(!engine||e.source!==engine||e.origin!==engineOrigin||e.data?.type!=='mono-mirror-art')return;
 const m=e.data;let blob;if(m.kind==='svg')blob=new Blob([m.data],{type:'image/svg+xml'});else if(m.kind==='png'&&m.data.startsWith('data:image/png;base64,'))blob=await (await fetch(m.data)).blob();else return;
 await artwork(blob);if($('name').value==='Untitled plate')$('name').value=m.name+' study';engine.postMessage({type:'mirror-received'},engineOrigin);status('Received '+m.name+' from Pattern Engine.');
}));
async function save(copy){if(!source&&!$('words').value)throw Error('Add artwork or text first.');if(!keys.every(k=>$(k).reportValidity()))return;const id=copy||!currentId?crypto.randomUUID():currentId;await transact('readwrite',s=>s.put({id,source,values:values(),curveY:[...curveY],updated:Date.now()}));currentId=id;await list();status('Layer saved in this browser.')}
$('save').onclick=guarded(()=>save(false));$('new').onclick=guarded(()=>save(true));$('load').onclick=guarded(async()=>{const id=$('library').value;if(!id)return;const r=await transact('readonly',s=>s.get(id));if(!r)return;revision++;source=r.source;currentId=id;curveY=Array.isArray(r.curveY)?r.curveY.slice():[...edgeDefaults];for(const k of keys)$(k).value=r.values[k]??({ending:'whole',tipHeight:9,method:plates.find(p=>p[0]===r.values.slot)?.[3]}[k]??'');draw();status('Loaded '+r.values.name)});
for(const k of [...keys,'guides'])$(k).oninput=()=>draw();
function point(e){return new DOMPoint(e.clientX,e.clientY).matrixTransform($('plate').getScreenCTM().inverse())}
$('plate').onpointerdown=e=>{
 if(e.target.hasAttribute('data-handle'))handle=Number(e.target.getAttribute('data-handle'));
 else{const p=point(e);drag=[p.x,p.y,num('x'),num('y')]}
 $('plate').setPointerCapture(e.pointerId);
};
$('plate').onpointermove=e=>{
 if(handle===null&&!drag)return;const p=point(e);
 if(handle!==null)curveY[handle]=Math.max(-72,Math.min(72,Math.round(p.y*2)/2));
 else{$('x').value=Math.round((p.x-drag[0]+drag[2])*2)/2;$('y').value=Math.round((p.y-drag[1]+drag[3])*2)/2}
 draw();
};
$('plate').onlostpointercapture=()=>{drag=null;handle=null;draw()};
function zoom(factor){$('scale').value=Math.max(1,Math.min(2000,Math.round(num('scale')*factor)));draw()}
$('zoomIn').onclick=()=>zoom(1.2);$('zoomOut').onclick=()=>zoom(1/1.2);
$('resetCurve').onclick=()=>{curveY=[...edgeDefaults];draw()};
$('ending').onchange=()=>{if($('ending').value==='tips'){try{cutGeometry();status('Drag a handle to change the termination curve.')}catch(e){$('ending').value='whole';status(e.message)}}draw()};
draw();await guarded(list)();if(!$('library').options.length&&!source&&!presetRequest){
 $('preset').value='Asanoha';await guarded(()=>preset('Asanoha'))();
 if(source&&$('preset').value==='Asanoha'){$('ending').value='tips';draw();}
}
