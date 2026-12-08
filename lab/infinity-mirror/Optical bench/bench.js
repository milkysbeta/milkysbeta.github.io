export function mount({T,scene,renderer,camera,orbit,canvas,plates,labels,checks,update,draw,getObjects}) {
 const $=id=>document.getElementById(id);
 const panel=document.createElement('div');
 panel.innerHTML=`<style>
 #artSlots label{cursor:pointer;border-radius:5px;padding:5px 8px}#artSlots label.current{background:#414747;box-shadow:inset 2px 0 #b8d9cc}
 .bench-controls{border-block:1px solid #4c5151;padding:8px 0}.bench-controls label{font-size:13px}
 #measureTag{position:absolute;pointer-events:none;background:#1a2022ed;border:1px solid #75817d;border-radius:5px;padding:5px 8px;font:12px system-ui;max-width:240px;color:white}
 </style><div class="bench-controls"><h2>Layer finish</h2><select id="activePlate" aria-label="Selected artwork"></select><div id="finishSliders"></div></div>
 <h2>Perimeter light</h2><a href="Optical%20bench/diffuser.html">Diffuser and grass study ↗</a><a href="Optical%20bench/led-layout.html">Numbered LED layout ↗</a><div id="lightSliders"></div><label><input id="accentOn" type="checkbox"> Green mountain spotlight</label><label><input id="shadows" type="checkbox"> Cast shadows</label><label><input id="rays" type="checkbox"> Show first light hits</label>
 <h2>Mirror liners</h2><div id="linerSliders"></div>
 <label>Mirror flat <select id="mirrorFlat" aria-label="Mirror flat to trim"></select></label><div id="mirrorTrimControls"></div>
 <label><input id="mirrorPaths" type="checkbox"> Trace mirror bounces</label><button id="reflect">Sample scene reflection</button>

 <p class="hint">Positive toe moves the front edge away from the centre. The linked setting starts all six flats at the same angle.</p>
 <details><summary>Measurements and scale</summary><p class="hint">Hover over a part for its dimensions. Width scales the entire preview, including hardware.</p><label>Overall width (mm) <input id="benchWidth" type="number" min="60" max="1600" step=".1" value="153.6" style="width:82px"></label></details>`;
 $('artSlots').after(panel);
 const tag=document.createElement('div');tag.id='measureTag';tag.hidden=true;canvas.parentElement.append(tag);
 const sensorVariant=new URLSearchParams(location.search).get('sensor');
 const sensorStudy=sensorVariant!==null;
 document.querySelector('header p').textContent=sensorStudy?'Front ultrasonic fit study · 153.6 mm across flats':'Optical bench · 153.6 mm across flats';
 if(sensorStudy){

  const compare=document.createElement('a');compare.href=sensorVariant==='dock'?'?optics=1&sensor=1':'?optics=1&sensor=dock';
  compare.textContent=sensorVariant==='dock'?'Compare the original pigtail':'Compare spring contacts';panel.prepend(compare);
 }
 $('shell').disabled=true;
 const settings=JSON.parse(localStorage.getItem('mirror-optical-finish-v1')||'{}');
 let active=plates[4][1],modelWidth=153.6;
 const defaults={opacity:100,roughness:65,scuff:0,size:100};
 const state=()=>settings[active]??={...defaults};
 const ranges={};
 function slider(parent,id,title,min,max,value,unit,change,step=1){
  const label=document.createElement('label'),range=document.createElement('input'),out=document.createElement('output');
  range.id=id;range.type='range';Object.assign(range,{min,max,step,value});
  label.htmlFor=id;label.append(title,out);$(parent).append(label,range);
  const show=()=>out.value=range.value+unit;
  range.oninput=()=>{show();change(+range.value)};show();
  ranges[id]={range,show};return range;
 }
 for(const [key,title,min,max,unit] of [['opacity','Opacity',0,100,'%'],['roughness','Matte finish',0,100,'%'],['scuff','Surface scuff',0,100,'%'],['size','Artwork scale',70,105,'%']]){
  slider('finishSliders',key,title,min,max,defaults[key],unit,v=>{state()[key]=v;localStorage.setItem('mirror-optical-finish-v1',JSON.stringify(settings));update()});
 }
 function select(group){active=group;$('activePlate').value=group;for(const [key,v] of Object.entries({...defaults,...state()})){
  ranges[key].range.value=v;ranges[key].show()
 }for(const [key,g] of plates)labels.get(key).closest('label').classList.toggle('current',g===group)}
 for(const [key,g,title] of plates){$('activePlate').add(new Option(title,g));labels.get(key).parentElement.onclick=e=>{e.preventDefault();select(g)}}
 $('activePlate').onchange=e=>select(e.target.value);select(active);
 const depth=slider('lightSliders','stripDepth','Depth from rear',22,43,42,' mm',update,.5);
 const tilt=slider('lightSliders','stripTilt','Aim toward rear',0,80,32,'°',update);
 const power=slider('lightSliders','stripPower','Simulated output',0,100,60,'%',update);
 const frost=slider('lightSliders','stripSpread','Diffusion half-angle',15,75,46,'°',update);
 const tint=slider('linerSliders','linerOpacity','Smoked glass opacity',0,55,8,'%',update);
 const reach=slider('linerSliders','skyReach','Upper liner depth',25,100,100,'%',update);
 const toe=slider('linerSliders','mirrorToe','Linked toe angle',-.5,3,0,'°',update,.25);
 const trims=Array(6).fill(0);
 for(let i=0;i<6;i++)$('mirrorFlat').add(new Option('Flat '+(i+1),i));
 const trim=slider('mirrorTrimControls','mirrorTrim','Selected flat trim',-1,1,0,'°',v=>{trims[+$('mirrorFlat').value]=v;update()},.25);
 $('mirrorFlat').onchange=()=>{trim.value=trims[+$('mirrorFlat').value];ranges.mirrorTrim.show()};
 const scratch=document.createElement('canvas');scratch.width=scratch.height=128;
 const ctx=scratch.getContext('2d');ctx.fillStyle='#999';ctx.fillRect(0,0,128,128);
 for(let i=1;i<2400;i++){const x=(i*97)%127,y=(i*i*19+i*29)%131;ctx.fillStyle=i%3?'#828282':'#b6b6b6';ctx.fillRect(x,y,1+i%6,1)}
 const grain=new T.CanvasTexture(scratch);grain.wrapS=grain.wrapT=T.RepeatWrapping;
 const scratchMaterials=new WeakSet();
 // Six distributed spot sources approximate the six addressable runs.
 const lamps=[],guides=new T.Group();scene.add(guides);
 for(let i=0;i<6;i++){const lamp=new T.SpotLight(0xffdbc0,0,.22,1,.7,2);lamp.shadow.mapSize.set(256,256);lamp.shadow.camera.near=.001;lamp.shadow.bias=-.0002;scene.add(lamp,lamp.target);lamps.push(lamp)}
 const accent=new T.SpotLight(0x98ed92,0,.23,.34,.8,2);
 scene.add(accent,accent.target);
 $('accentOn').onchange=$('mirrorPaths').onchange=update;
 const mirrorRayMaterial=new T.LineBasicMaterial({color:0x83e6df});
 const caster=new T.Raycaster(),pointer=new T.Vector2(),axis=new T.Vector3(),pivot=new T.Vector3(),turn=new T.Quaternion();
 const imageTarget=new T.WebGLCubeRenderTarget(128,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
 const probe=new T.CubeCamera(.0005,.5,imageTarget);scene.add(probe);
 let reflection=false;
 $('reflect').onclick=()=>{
  const hidden=[];for(const {obj,group} of getObjects())if(obj.visible&&['Smoked liners','Front glazing'].includes(group)){hidden.push(obj);obj.visible=false}
  probe.position.z=.034;probe.update(renderer,scene);hidden.forEach(o=>o.visible=true);reflection=true;update()
 };
 $('shadows').onchange=()=>{renderer.shadowMap.enabled=$('shadows').checked;renderer.shadowMap.type=T.PCFSoftShadowMap;for(const l of lamps)l.castShadow=renderer.shadowMap.enabled;update()};
 $('rays').onchange=update;
 $('benchWidth').onchange=()=>{const input=$('benchWidth');if(!input.reportValidity()||!input.value)return;
  const width=+input.value,ratio=width/modelWidth;modelWidth=width;scene.scale.setScalar(width/153.6);camera.position.multiplyScalar(ratio);orbit.target.multiplyScalar(ratio);camera.far=Math.max(3,width/100);camera.updateProjectionMatrix();orbit.maxDistance=width/153.6;orbit.update();
  document.querySelector('header p').textContent='Optical bench · '+width+' mm across flats';update()};
 function visibleMeshes(filter=()=>true){const meshes=[];for(const item of getObjects())if(item.obj.visible&&filter(item))item.obj.traverse(m=>{if(m.isMesh)meshes.push(m)});return meshes}
 canvas.addEventListener('pointermove',e=>{
  const rect=canvas.getBoundingClientRect();pointer.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);
  caster.setFromCamera(pointer,camera);const hit=caster.intersectObjects(visibleMeshes(),false)[0];tag.hidden=!hit;if(!hit)return;
  const mesh=hit.object;mesh.geometry.computeBoundingBox();const dim=mesh.geometry.boundingBox.getSize(new T.Vector3()).multiply(mesh.getWorldScale(new T.Vector3())).multiplyScalar(1000);
  tag.textContent=mesh.name.replaceAll('_',' ')+' · '+dim.toArray().map(n=>n.toFixed(1)).join(' × ')+' mm';
  tag.style.left=Math.max(3,Math.min(rect.width-245,e.clientX-rect.left+12))+'px';tag.style.top=Math.max(4,e.clientY-rect.top-44)+'px'
 });canvas.addEventListener('pointerleave',()=>tag.hidden=true);
 return {update(objects,sep){
  const z=+depth.value*.001+3*sep*.001,angle=+tilt.value*Math.PI/180,sc=modelWidth/153.6;
  for(const {obj,group,home} of objects){
   const style=settings[group]||defaults;
   const isArt=plates.some(p=>p[1]===group);
   if(isArt){obj.scale.x=obj.scale.y=(style.size??100)/100}
   if(group==='Perimeter LEDs'){
    const side=Number(obj.name.split('_')[2]),a=side*Math.PI/3;axis.set(-Math.sin(a),Math.cos(a),0);pivot.set(.0728*Math.cos(a),.0728*Math.sin(a),.042);
    turn.setFromAxisAngle(axis,-angle);obj.quaternion.copy(turn);obj.position.copy(home).sub(pivot).applyQuaternion(turn).add(pivot);obj.position.z+=z-.042
   }
   if(group==='Smoked liners'){
    const side=+obj.name.split('_')[2],a=side*Math.PI/3;
    const degrees=T.MathUtils.clamp(+toe.value+trims[side],-.5,3);
    // The GLB stores dimensions in mesh coordinates. The local rear edge is the pivot.
    const rear=(side===1||side===2)? .02335 : [.02335,.02935,.03535,.04135][+obj.name.split('_')[3]];
    axis.set(-Math.sin(a),Math.cos(a),0);pivot.set(.06855*Math.cos(a),.06855*Math.sin(a),rear);
    turn.setFromAxisAngle(axis,degrees*Math.PI/180);
    const k=(side===1||side===2)?+reach.value/100:1;
    obj.scale.z=k;
    obj.position.copy(home).add(new T.Vector3(0,0,rear*(1-k))).sub(pivot).applyQuaternion(turn).add(pivot);
    obj.position.z+=2*sep*.001;
    obj.quaternion.copy(turn);
   }
   obj.traverse(m=>{if(!m.isMesh)return;m.receiveShadow=m.castShadow=!['Front glazing','Smoked liners','Perimeter LEDs'].includes(group);
    const mat=m.material;
    if(group==='Smoked liners'){mat.transparent=true;mat.opacity=+tint.value/100;mat.depthWrite=false;mat.side=T.DoubleSide;mat.roughness=.14;mat.metalness=.25;
     if(reflection&&mat.envMap!==imageTarget.texture){mat.envMap=imageTarget.texture;mat.envMapIntensity=1.4;mat.needsUpdate=true}
    }
    if(isArt){mat.transparent=true;mat.opacity=(style.opacity??100)/100;mat.depthWrite=mat.opacity>.98;mat.roughness=Math.min(1,(style.roughness??65)/100+(style.scuff||0)/240);
     if(!scratchMaterials.has(mat)){mat.bumpMap=grain;mat.needsUpdate=true;scratchMaterials.add(mat)}mat.bumpScale=(style.scuff||0)*.000003}
    if(group==='Perimeter LEDs'&&mat.emissive)mat.emissiveIntensity=+power.value/28
   })
  }
  for(const line of [...guides.children]){guides.remove(line);line.geometry.dispose();if(line.material!==mirrorRayMaterial)line.material.dispose()}
  accent.position.set(.047,-.052,.044+3*sep*.001);
  accent.target.position.set(.008,-.023,.035+4*sep*.001);
  accent.distance=.23*sc;accent.intensity=$('accentOn').checked?.0017*sc*sc:0;
  scene.updateMatrixWorld(true);
  if($('mirrorPaths').checked){
   const mirrors=visibleMeshes(item=>item.group==='Smoked liners');
   const blockers=visibleMeshes(item=>!['Smoked liners','Front glazing','Perimeter LEDs'].includes(item.group));
   const candidates=[...mirrors,...blockers],mirrorMeshes=new Set(mirrors);
   for(const heading of [.47,1.37,2.26]){
    const origin=new T.Vector3(.006,.02,.0431+2*sep*.001).multiplyScalar(sc);
    const dir=new T.Vector3(Math.cos(heading),Math.sin(heading),-.014).normalize();
    const path=[origin.clone().divideScalar(sc)];
    for(let bounce=0;bounce<6;bounce++){
     caster.set(origin,dir);
     const hit=caster.intersectObjects(candidates,false)[0];
     if(!hit){path.push(origin.clone().addScaledVector(dir,.06*sc).divideScalar(sc));break}
     path.push(hit.point.clone().divideScalar(sc));
     if(!mirrorMeshes.has(hit.object)||!hit.face)break;
     const normal=hit.face.normal.clone().applyNormalMatrix(new T.Matrix3().getNormalMatrix(hit.object.matrixWorld));
     dir.reflect(normal).normalize();origin.copy(hit.point).addScaledVector(dir,.00012*sc);
    }
    guides.add(new T.Line(new T.BufferGeometry().setFromPoints(path),mirrorRayMaterial));
   }
  }
  const targets=$('rays').checked?visibleMeshes().filter(m=>!/^LED_|Smoked_liner|Front_glazing/.test(m.name)):[], enabled=checks.get('Perimeter LEDs').checked;
  lamps.forEach((lamp,i)=>{const a=i*Math.PI/3,normal=new T.Vector3(Math.cos(a),Math.sin(a),0),dir=normal.clone().multiplyScalar(-Math.cos(angle));dir.z=-Math.sin(angle);
   lamp.position.copy(normal).multiplyScalar(.0718);lamp.position.z=z;lamp.target.position.copy(lamp.position).addScaledVector(dir,.07);lamp.intensity=enabled?+power.value*.000014*sc*sc:0;lamp.distance=.22*sc;lamp.angle=+frost.value*Math.PI/180;
   if(enabled&&targets.length){const origin=lamp.position.clone();if(i>=4)origin.addScaledVector(new T.Vector3(-normal.y,normal.x,0),.012);
    caster.set(origin.clone().multiplyScalar(sc),dir);const hit=caster.intersectObjects(targets,false)[0];
    const end=origin.clone().addScaledVector(dir,hit?hit.distance/sc:.13);guides.add(new T.Line(new T.BufferGeometry().setFromPoints([origin,end]),new T.LineBasicMaterial({color:0xffbd6a})))}
  });
 }}
}