/* Geometry is evaluated in plate millimetres. The four handles share fixed X coordinates,
   making the cubic a single-valued height across the plate, even while it is edited. */
const P=new paper.PaperScope();P.setup(new P.Size(2,2));
const xs=[-70,-70/3,70/3,70];
export const edgeDefaults=[-5,-35,21,-10];
export function curvePath(ys,offset=0){return 'M'+xs[0]+' '+(ys[0]+offset)+' C'+xs.slice(1).map((x,i)=>x+' '+(ys[i+1]+offset)).join(' ')}
export const handleX=xs;
let cached=null;
export function invalidateContour(){if(cached){cached.path.remove();cached=null}}
export function validateSvg(el,bytes){
 if(bytes>1_500_000 || el.querySelectorAll('*').length>1800)throw Error('Simplify the SVG to 1.5 MB and 1,800 elements or fewer.');
}
function sourcePath(src){
 if(cached?.source===src)return cached.path;
 invalidateContour();
 if(!src?.svg)throw Error('Choose a filled SVG or send MONO contours to shape its edge.');
 const doc=new DOMParser().parseFromString(src.svg,'image/svg+xml').documentElement;
 if(doc.querySelector('use,filter,mask,clipPath,text,image,linearGradient,radialGradient,pattern'))throw Error('Expand the artwork to simple filled paths before shaping its edge.');
 const svg=P.project.importSVG(doc,{insert:false,expandShapes:true,applyMatrix:true});
 try{
  const items=svg.getItems({class: P.PathItem}).filter(x=>!(x.parent instanceof P.CompoundPath)&&!x.clipMask);
  if(svg instanceof P.PathItem)items.push(svg);
  if(items.some(x=>x.strokeColor&&x.strokeWidth>0))throw Error('Outline strokes in the SVG before using the tapered edge.');
  const dark=items.filter(x=>x.fillColor&&x.fillColor.gray<.65);
  const count=dark.reduce((n,x)=>n+(x.segments?.length??x.children.reduce((k,y)=>k+y.segments.length,0)),0);
  if(!dark.length||count>9000||dark.length>180)throw Error('Taper accepts up to 180 dark filled shapes and 9,000 path segments. Simplify the artwork and try again.');
  let path=null;
  for(const item of dark){
   const global=item.globalMatrix.clone(),part=item.clone({insert:false});part.matrix.reset();part.transform(global);
   if(!path)path=part;else{const merge=path.unite(part,{insert:false});path.remove();part.remove();path=merge}
  }
  cached={source:src,path};return path;
 }finally{svg.remove()}
}
export function buildTips(src,placement,ys,height,outline){
 P.activate();
 const art=sourcePath(src).clone({insert:false});
 try{
  art.translate([-src.w/2,-src.h/2]);art.scale(placement.scale,new P.Point(0,0));art.rotate(placement.angle,new P.Point(0,0));art.translate([placement.x,placement.y]);
  const rim=new P.Path({pathData:outline,insert:false});
  const root=new P.Path({pathData:curvePath(ys,height),insert:false});
  const bottom=new P.Path({pathData:curvePath(ys,height)+' L70 100 L-70 100 Z',insert:false});
  const body=art.intersect(bottom,{insert:false}),curve=root.firstCurve;
  const hits=[0,...root.getIntersections(art).map(hit=>hit.time),1].sort((a,b)=>a-b);
  const tips=new P.CompoundPath({insert:false});let count=0;
  for(let i=1;i<hits.length;i++){
   const a=hits[i-1],b=hits[i];if(b-a<.00005)continue;
   const mid=curve.getPointAtTime((a+b)/2);if(!art.contains(mid))continue;
   const span=curve.getPart(a,b),tip=new P.Path({insert:false});tip.moveTo(span.point1);
   tip.cubicCurveTo(span.point1.add(span.handle1),span.point2.add(span.handle2),span.point2);
   tip.lineTo(mid.subtract([0,height]));tip.closePath();tips.addChild(tip);count++;
  }
  const combined=count?body.unite(tips,{insert:false}):body;
  const cut=combined.intersect(rim,{insert:false});const d=cut.pathData;
  for(const p of new Set([root,bottom,body,tips,combined,rim,cut]))p.remove();
  return {d,count};
 }finally{art.remove()}
}
