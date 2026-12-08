export function mount({camera,orbit,checks,update}){
 const key='infinity-optical-poses-v1';
 let poses;
 try{poses=JSON.parse(localStorage.getItem(key)||'{}')}catch{poses={}}
 const panel=document.createElement('details');
 panel.innerHTML='<summary>Saved camera poses</summary><label>Pose name <input id="poseName" maxlength="40" size="12"></label><button id="savePose">Save current</button> <select id="poseSelect" aria-label="Saved camera pose"></select> <button id="loadPose">Recall</button><p class="hint">Saves view, layer spacing and visibility on this browser.</p>';
 document.getElementById('artSlots').after(panel);
 const get=id=>panel.querySelector('#'+id);
 const select=get('poseSelect'),save=get('savePose'),load=get('loadPose'),name=get('poseName');
 const spacing=document.getElementById('explode');
 const width=document.getElementById('benchWidth');
 function list(selected){
   select.replaceChildren(...Object.keys(poses).map(title=>new Option(title,title)));
   select.value=selected||select.options[0]?.value||'';load.disabled=!select.value;
 }
 list('');
 save.onclick=()=>{
   const label=name.value.trim();if(!label){name.focus();return}
   poses=Object.fromEntries([...Object.entries(poses),[label,{
     eye:camera.position.toArray(),target:orbit.target.toArray(),
     width:width.value,spacing:spacing.value,
     visibility:[...checks].map(([group,input])=>[group,input.checked]),
   }]]);
   localStorage.setItem(key,JSON.stringify(poses));list(label);
 };
 load.onclick=()=>{
   const pose=poses[select.value];if(!pose)return;
   if(width.value!==pose.width){width.value=pose.width;width.dispatchEvent(new Event('change'))}
   camera.position.fromArray(pose.eye);orbit.target.fromArray(pose.target);
   spacing.value=pose.spacing;
   for(const [group,visible] of pose.visibility){const input=checks.get(group);if(input)input.checked=visible}
   orbit.update();update();
 };
}
