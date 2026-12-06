/* An editor-launched window can freeze its current look and return either representation. */
if (location.hash==='#mirror-layer' && window.opener) {
  const origin=location.origin;
  const bar=document.createElement('div');
  bar.style.cssText='position:fixed;z-index:1000;top:12px;left:12px;display:flex;gap:6px;background:#262626;color:white;padding:8px;border-radius:6px';
  document.body.append(bar);
  function button(text,action){const b=document.createElement('button');b.textContent=text;b.onclick=action;bar.append(b);return b}
  let still=null;
  const toggle=button('Freeze frame',()=>{
    window.mirrorFramePaused=!window.mirrorFramePaused;
    if(window.mirrorFramePaused) still=canvas.toDataURL('image/png');
    toggle.textContent=window.mirrorFramePaused?'Resume':'Freeze frame';
    png.disabled=svg.disabled=!window.mirrorFramePaused;
  });
  function send(kind){
    try{
      const data=kind==='svg'?exportSVGView(false).svg:still;
      window.opener.postMessage({type:'mono-mirror-art',kind,data,name:patternName()},origin);
    }catch(e){toast(e.message)}
  }
  const png=button('Send appearance (PNG)',()=>send('png'));
  const svg=button('Send contours (SVG)',()=>send('svg'));
  png.disabled=svg.disabled=true;
  window.addEventListener('message',e=>{if(e.origin===origin && e.source===window.opener && e.data?.type==='mirror-received')toast('FRAME RECEIVED BY LAYER STUDIO')});
}
