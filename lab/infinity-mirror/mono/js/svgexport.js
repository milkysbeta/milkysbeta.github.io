/* MONO — SVG export
   The shader renders the RAW signed pattern value on an explicit sample grid
   (16-bit packed), marching squares traces the zero contour with sub-pixel
   interpolation, loops are simplified (RDP) and written as smooth cubic
   beziers (Catmull-Rom) or exact polygons. Fill: black, even-odd — the format
   Lighter Sleeve Studio's "Import artwork" expects.

   TILE mode exports an EXACT seamless repeat: the width is a whole number of
   lattice periods, and everything that would break periodicity (rotation,
   drift, tilt, warp, radial/noise/image fields, per-cell ripple phases) is
   neutralised for the export only. Linear/wave fields are kept but turned
   vertical, so a top-to-bottom gradient survives and still wraps seamlessly
   around the lighter. */
"use strict";

/* horizontal / vertical period of the dominant pattern, in shader p-units */
function tilePeriod(){
  const on=PATTERN_KEYS.filter(k=>state[k]>0.001);
  if(on.length!==1) return {err:"tile needs a single pattern (mix is "+on.length+" patterns)"};
  const k=on[0], s=state.scale, R3=Math.sqrt(3);
  if(["wHalftone","wHive","wAsanoha","wTripod","wCubes"].includes(k)) return {k,px:1/s,py:R3/s};
  if(k==="wMeander") return {k,px:1/(0.62*s),py:R3/(0.62*s)};
  if(k==="wOrb"&&state.orbTile>0.5){const S=state.orbSize*2.25;return {k,px:S,py:S*R3};}
  if(k==="wCoral") return {k,px:canvas.width/canvas.height,py:1};
  return {err:PATTERN_NAMES[PATTERN_KEYS.indexOf(k)]+" is a composition, not a lattice — use SVG · VIEW"};
}

/* overrides that make a single-pattern frame exactly periodic */
function tileOverrides(){
  const vert=a=>Math.sin(a)>=0?Math.PI/2:-Math.PI/2;
  return {rotation:0,drift:0,tiltX:0,tiltY:0,dispAmt:0,fRadial:0,fNoise:0,fImage:0,
          fieldAngle:vert(state.fieldAngle),meanderWave:0,cubeWave:0,triWobble:0,asaFrame:0};
}

/* render the raw field on an nx*ny grid: sample (i,j) sits at origin+(i,j)*step */
function renderRaw(nx,ny,origin,step,overrides){
  const saved={}, savedW={...wanderOff};
  if(overrides){
    for(const k in overrides){saved[k]=state[k];state[k]=overrides[k];}
    for(const k in wanderOff) wanderOff[k]=0;      /* wander drifts rotation etc. */
  }
  const max=gl.getParameter(gl.MAX_TEXTURE_SIZE);
  if(nx>max||ny>max) throw new Error("grid too large");
  const tgt=makeTarget(nx,ny);
  gl.bindFramebuffer(gl.FRAMEBUFFER,tgt.fbo);
  gl.viewport(0,0,nx,ny);
  gl.useProgram(scenePr.prog);
  setUniforms(scenePr,canvas.width,canvas.height,simTime);
  gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,imgTex);
  gl.uniform1i(scenePr.uni["u_imgTex"],2);
  gl.uniform1f(scenePr.uni["u_imgOn"],imgOn?1:0);
  gl.uniform1f(scenePr.uni["u_imgAspect"],imgAspect);
  gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,rd.a?rd.a.tex:imgTex);
  gl.uniform1i(scenePr.uni["u_rdTex"],3);
  gl.uniform2f(scenePr.uni["u_rdRes"],rd.w||1,rd.h||1);
  gl.uniform1f(scenePr.uni["u_rdAspect"],canvas.width/canvas.height);
  bindArt();
  gl.uniform2f(scenePr.uni["u_jitter"],0,0);
  gl.uniform1f(scenePr.uni["u_passWeight"],1);
  gl.uniform1f(scenePr.uni["u_rawMode"],1);
  gl.uniform2f(scenePr.uni["u_rawOrigin"],origin[0],origin[1]);
  gl.uniform2f(scenePr.uni["u_rawStep"],step[0],step[1]);
  drawFS();
  const px=new Uint8Array(nx*ny*4);
  gl.readPixels(0,0,nx,ny,gl.RGBA,gl.UNSIGNED_BYTE,px);
  gl.uniform1f(scenePr.uni["u_rawMode"],0);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.deleteTexture(tgt.tex);gl.deleteFramebuffer(tgt.fbo);
  for(const k in saved) state[k]=saved[k];
  Object.assign(wanderOff,savedW);
  /* decode, flipping rows so j=0 is the TOP (SVG y-down) */
  const f=new Float32Array(nx*ny);
  for(let j=0;j<ny;j++){
    const src=(ny-1-j)*nx;
    for(let i=0;i<nx;i++){
      const o=(src+i)*4;
      f[j*nx+i]=((px[o]+px[o+1]/255)/255)*2-1;
    }
  }
  return f;
}

/* marching squares on a grid padded with paper (+1), so every loop closes */
function traceLoops(f,nx,ny){
  const W=nx+2,H=ny+2, g=new Float32Array(W*H).fill(1);
  for(let j=0;j<ny;j++) for(let i=0;i<nx;i++) g[(j+1)*W+i+1]=f[j*nx+i];
  const V=(i,j)=>g[j*W+i];
  /* edge ids: horizontal edge (i,j)-(i+1,j) = 2*(j*W+i), vertical (i,j)-(i,j+1) = +1 */
  const pts=new Map(), next=new Map();
  const ep=(i0,j0,i1,j1)=>{               /* zero crossing on an edge, in padded coords */
    const a=V(i0,j0), b=V(i1,j1), t=a/(a-b);
    return [i0+(i1-i0)*t-1, j0+(j1-j0)*t-1];
  };
  const eid=(i,j,vert)=>2*(j*W+i)+(vert?1:0);
  const link=(e0,e1)=>{next.set(e0,e1);};
  for(let j=0;j<H-1;j++) for(let i=0;i<W-1;i++){
    const a=V(i,j),b=V(i+1,j),c=V(i+1,j+1),d=V(i,j+1);
    const code=(a<0?1:0)|(b<0?2:0)|(c<0?4:0)|(d<0?8:0);
    if(code===0||code===15) continue;
    const T=eid(i,j,0), R=eid(i+1,j,1), B=eid(i,j+1,0), L=eid(i,j,1);
    if(!pts.has(T)&&(a<0)!==(b<0)) pts.set(T,ep(i,j,i+1,j));
    if(!pts.has(R)&&(b<0)!==(c<0)) pts.set(R,ep(i+1,j,i+1,j+1));
    if(!pts.has(B)&&(d<0)!==(c<0)) pts.set(B,ep(i,j+1,i+1,j+1));
    if(!pts.has(L)&&(a<0)!==(d<0)) pts.set(L,ep(i,j,i,j+1));
    /* consistent orientation: ink on the left while walking */
    switch(code){
      case 1: link(L,T);break;  case 2: link(T,R);break;  case 3: link(L,R);break;
      case 4: link(R,B);break;  case 6: link(T,B);break;  case 7: link(L,B);break;
      case 8: link(B,L);break;  case 9: link(B,T);break;  case 11: link(B,R);break;
      case 12: link(R,L);break; case 13: link(R,T);break; case 14: link(T,L);break;
      case 5: case 10: {        /* saddle: resolve with the cell-centre average */
        const ctr=(a+b+c+d)*0.25<0;
        if(code===5){ if(ctr){link(L,B);link(R,T);} else {link(L,T);link(R,B);} }
        else        { if(ctr){link(T,L);link(B,R);} else {link(T,R);link(B,L);} }
        break;}
    }
  }
  const loops=[], seen=new Set();
  for(const start of next.keys()){
    if(seen.has(start)) continue;
    const loop=[]; let e=start, guard=0;
    while(e!==undefined&&!seen.has(e)&&guard++<1e7){seen.add(e);loop.push(pts.get(e));e=next.get(e);}
    if(loop.length>2) loops.push(loop);
  }
  return loops;
}

/* Ramer-Douglas-Peucker on a closed loop */
function rdp(pts,eps){
  if(pts.length<5) return pts;
  const keep=new Uint8Array(pts.length); keep[0]=1;
  /* split the loop at the point farthest from pts[0] */
  let far=0,fd=-1;
  for(let i=1;i<pts.length;i++){const dx=pts[i][0]-pts[0][0],dy=pts[i][1]-pts[0][1],d=dx*dx+dy*dy;if(d>fd){fd=d;far=i;}}
  keep[far]=1;
  const stack=[[0,far],[far,pts.length]];
  while(stack.length){
    const [s,e]=stack.pop(); const P=pts[s], Q=pts[e%pts.length];
    const dx=Q[0]-P[0], dy=Q[1]-P[1], L=Math.hypot(dx,dy)||1e-9;
    let mi=-1,md=eps;
    for(let i=s+1;i<e;i++){
      const d=Math.abs((pts[i][0]-P[0])*dy-(pts[i][1]-P[1])*dx)/L;
      if(d>md){md=d;mi=i;}
    }
    if(mi>=0){keep[mi]=1;stack.push([s,mi],[mi,e]);}
  }
  return pts.filter((_,i)=>keep[i]);
}
function area(p){let a=0;for(let i=0,n=p.length;i<n;i++){const q=p[(i+1)%n];a+=p[i][0]*q[1]-q[0]*p[i][1];}return a/2;}
const N2=v=>(Math.round(v*100)/100).toString();
/* closed Catmull-Rom -> cubic beziers through every simplified point.
   Corner-preserving: at a sharp turn the handle collapses onto the point, so
   hex corners / star tips stay crisp while curves stay smooth (no wobble on
   straight edges next to a corner). */
function sharp(a,b,c){
  const ux=b[0]-a[0],uy=b[1]-a[1],vx=c[0]-b[0],vy=c[1]-b[1];
  const cos=(ux*vx+uy*vy)/((Math.hypot(ux,uy)*Math.hypot(vx,vy))||1);
  return cos<0.77;                                   /* turn sharper than ~40° */
}
function pathBezier(p){
  const n=p.length; let d="M"+N2(p[0][0])+" "+N2(p[0][1]);
  const sh=p.map((q,i)=>sharp(p[(i-1+n)%n],q,p[(i+1)%n]));
  for(let i=0;i<n;i++){
    const i2=(i+1)%n, p0=p[(i-1+n)%n],p1=p[i],p2=p[i2],p3=p[(i+2)%n];
    const c1=sh[i]?p1:[p1[0]+(p2[0]-p0[0])/6,p1[1]+(p2[1]-p0[1])/6];
    const c2=sh[i2]?p2:[p2[0]-(p3[0]-p1[0])/6,p2[1]-(p3[1]-p1[1])/6];
    d+="C"+N2(c1[0])+" "+N2(c1[1])+" "+N2(c2[0])+" "+N2(c2[1])+" "+N2(p2[0])+" "+N2(p2[1]);
  }
  return d+"Z";
}
function pathPoly(p){return "M"+p.map(q=>N2(q[0])+" "+N2(q[1])).join("L")+"Z";}

function buildSVG(loops,vbW,vbH,offX,offY,smooth,meta){
  const parts=[]; let kept=0;
  for(const L of loops){
    const s=rdp(L,smooth?0.35:0.15);
    if(s.length<3||Math.abs(area(s))<5) continue;            /* drop specks */
    const sh=s.map(q=>[q[0]-offX,q[1]-offY]);
    parts.push(smooth?pathBezier(sh):pathPoly(sh)); kept++;
  }
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vbW} ${vbH}" width="${vbW}" height="${vbH}">\n`+
    `<!-- MONO pattern engine · ${meta} -->\n`+
    `<rect width="100%" height="100%" fill="#fff"/>\n`+
    `<path fill="#000" fill-rule="evenodd" d="${parts.join("")}"/>\n</svg>\n`;
  return {svg,count:kept};
}

function download(text,name){
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob([text],{type:"image/svg+xml"}));
  a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),4000);
}
function patternName(){
  const k=PATTERN_KEYS.reduce((a,b)=>state[a]>=state[b]?a:b);
  return PATTERN_NAMES[PATTERN_KEYS.indexOf(k)].toLowerCase();
}

/* SVG · VIEW — exactly the current frame */
function exportSVGView(saveFile=true){
  const detail=parseInt($("svgDetail").value), A=canvas.width/canvas.height;
  const ny=Math.round(A>=1?detail/A:detail)+1, nx=Math.round((ny-1)*A)+1;
  const st=1/(ny-1);
  const f=renderRaw(nx,ny,[-0.5*A,-0.5],[st,st],null);
  const loops=traceLoops(f,nx,ny);
  const smooth=$("svgSmooth").checked;
  const r=buildSVG(loops,nx-1,ny-1,0,0,smooth,"view "+patternName());
  if(saveFile) download(r.svg,"mono_"+patternName()+"_view_"+Date.now()+".svg");
  return r;
}

/* SVG · TILE — exact seamless repeat, N periods across */
function exportSVGTile(){
  const P=tilePeriod();
  if(P.err){toast(P.err.toUpperCase());return null;}
  const across=parseInt($("svgAcross").value);
  const rows=parseInt($("svgRows").value)||Math.max(1,Math.round(across*P.px/P.py));
  const Wp=across*P.px, Hp=rows*P.py;
  const detail=parseInt($("svgDetail").value);
  const st=Math.max(Wp,Hp)/detail;                 /* world units per sample */
  const sx=Wp/Math.max(1,Math.round(Wp/st)), sy=Hp/Math.max(1,Math.round(Hp/st));
  const cw=Math.round(Wp/sx), ch=Math.round(Hp/sy), m=3;
  /* sample beyond the tile on every side; the viewBox crops exactly at the period */
  const nx=cw+2*m+1, ny=ch+2*m+1;
  const x0=-Wp/2, yTop=Hp/2;
  const f=renderRaw(nx,ny,[x0-m*sx, yTop-(ny-1-m)*sy],[sx,sy],tileOverrides());
  const loops=traceLoops(f,nx,ny);
  const smooth=$("svgSmooth").checked;
  const meta=`seamless tile ${patternName()} · ${across} across × ${rows} rows · repeat as-is`;
  const r=buildSVG(loops,cw,ch,m,m,smooth,meta);
  download(r.svg,"mono_"+patternName()+"_tile_"+across+"x"+rows+"_"+Date.now()+".svg");
  return r;
}

function svgStatus(){
  const P=tilePeriod();
  $("svgInfo").textContent=P.err?("TILE: "+P.err):"TILE ready · seamless left↔right (and top↔bottom with no vertical field)";
}
$("svgView").onclick=()=>{try{const r=exportSVGView();toast("SVG · "+r.count+" SHAPES");}catch(e){toast("SVG FAILED: "+e.message);}};
$("svgTile").onclick=()=>{try{const r=exportSVGTile();if(r)toast("TILE SVG · "+r.count+" SHAPES");}catch(e){toast("SVG FAILED: "+e.message);}};
setInterval(svgStatus,1000); svgStatus();
