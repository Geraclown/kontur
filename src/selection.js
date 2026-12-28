const inBox=(b,x,y)=>x>=b.x&&y>=b.y&&x<=b.x+b.w&&y<=b.y+b.h;
const inCells=(b,x,y)=>covers(b,x,y)&&(!b.mask||b.mask.has(keyOf(x,y)));
const corners=b=>[[b.x,b.y],[b.x+b.w,b.y],[b.x+b.w,b.y+b.h],[b.x,b.y+b.h]];
function handleAt(b,p){
  if(!b||!p)return -1;
  return corners(b).findIndex(([x,y])=>Math.hypot(p.x-x,p.y-y)*layout.cell<=10);
}
function containsEdge(b,s){
  const [x,y,u,v,n]=s;
  if(n)return false; // Select groups of arcs as a unit below.
  if(!inBox(b,x,y)||!inBox(b,u,v))return false;
  if(!b.mask)return true;
  const a=(x+u)/2,c=(y+v)/2;
  return [Math.floor(a),Math.ceil(a)-1].some(i=>[Math.floor(c),Math.ceil(c)-1].some(j=>inCells(b,i,j)));
}
function getSelection(b){
  const l=layer(),edges=new Map([...l.edges].filter(([,e])=>containsEdge(b,e.s)));
  let shape=null;
  for(const group of curveGroups(l.edges)){
    const {x,y,w,h,cx,cy}=group;
    if(!inBox(b,x,y)||!inBox(b,x+w,y+h))continue;
    const i=clamp(Math.floor(cx),x,x+w-1),j=clamp(Math.floor(cy),y,y+h-1);
    if(!inCells(b,i,j))continue;
    for(const e of group.arcs)edges.set(e.s.join(","),e);
    if(sameBounds(group,b))shape=group;
  }
  const cells=new Set();
  eachCell(b,(k,x,y)=>{if(inCells(b,x,y))cells.add(k)});
  const marks=new Set(l.marks.filter(m=>{
    if(m.points&&(!inBox(b,m.x,m.y)||!inBox(b,m.x+m.w,m.y+m.h)))return false;
    let ok=true;eachCell(m,k=>{if(!cells.has(k))ok=false});return ok;
  }));
  const round=[...edges.values()].some(e=>e.s.length===5);
  const ink=new Set(l.ink.filter(area=>area.rings.every(ring=>ring.every(([x,y])=>{
    if(!inBox(b,x,y))return false;
    return !b.mask||cells.has(keyOf(Math.min(b.x+b.w-1,Math.floor(x)),Math.min(b.y+b.h-1,Math.floor(y))));
  }))));
  if(!edges.size&&!marks.size&&!ink.size&&![...cells].some(k=>l.free.has(k)||l.materials.has(k)))return null;
  return {...b,edges,marks,cells,ink,round,shape};
}
function beginSelection(d,p){
  d.mode="selection";
  const corner=handleAt(selection,p);
  if(corner!==-1){d.action="resize";d.anchor=corners(selection)[(corner+2)%4];d.corner=corner}
  else if(selection&&inBox(selection,p.x,p.y))d.action="move";
  else {selection=null;d.action="box"}
  moveSelection(d,p);
}
function moveSelection(d,p){
  const [a,b]=nodeOf(p),s=selection;
  if(d.action==="box"){
    const [x,y]=d.start;
    d.box={x:Math.min(x,a),y:Math.min(y,b),w:Math.abs(a-x),h:Math.abs(b-y)};
    return;
  }
  if(d.action==="move"){
    d.box={x:clamp(s.x+Math.round(p.x-d.origin.x),0,doc.cols-s.w),y:clamp(s.y+Math.round(p.y-d.origin.y),0,doc.rows-s.h),w:s.w,h:s.h};
  }else{
    const [x,y]=d.anchor,dx=[1,2].includes(d.corner)?1:-1,dy=d.corner>1?1:-1;
    const maxW=dx>0?doc.cols-x:x,maxH=dy>0?doc.rows-y:y;
    let w=clamp((a-x)*dx,1,maxW),h=clamp((b-y)*dy,1,maxH);
    if(s.shape?.side){
      const horizontal=across(s.shape.side);
      const long=horizontal?w:h,short=horizontal?h:w,diam=s.shape.r*2;
      const size=clamp(Math.abs(long-diam)>=Math.abs(short-Math.ceil(diam/2))*2?long:2*short,
        1,horizontal?Math.min(maxW,2*maxH):Math.min(maxH,2*maxW));
      w=horizontal?size:Math.ceil(size/2);h=horizontal?Math.ceil(size/2):size;
    }else if(s.round){
      const factor=Math.min(maxW/s.w,maxH/s.h,Math.max(w/s.w,h/s.h));
      w=Math.max(1,Math.round(s.w*factor));h=Math.max(1,Math.round(s.h*factor));
    }
    d.box={x:dx>0?x:x-w,y:dy>0?y:y-h,w,h};
  }
  const k=[d.box.x,d.box.y,d.box.w,d.box.h].join(",");
  if(k!==d.key){
    d.key=k;d.changed=k!==[s.x,s.y,s.w,s.h].join(",");
    d.ghost=d.changed?transformSelection(s,d.box):null;
  }
}
function transformSelection(s,b){
  const l=layer(),edges=new Map(l.edges),free=new Set(l.free),materials=new Map(l.materials);
  const marks=l.marks.filter(m=>!s.marks.has(m));
  for(const k of s.edges.keys())edges.delete(k);
  for(const k of s.cells){free.delete(k);materials.delete(k)}
  if(!b)return {edges,free,materials,marks,ink:l.ink.filter(stroke=>!s.ink.has(stroke))};
  const sx=b.w/s.w,sy=b.h/s.h;
  const movedInk=new Set();
  const ink=l.ink.map(stroke=>{
    if(!s.ink.has(stroke))return stroke;
    const rings=stroke.rings.map(ring=>ring.map(([x,y])=>[inkCoord(b.x+(x-s.x)*sx),inkCoord(b.y+(y-s.y)*sy)]));
    const next={...stroke,rings};
    movedInk.add(next);return next;
  });
  const X=x=>b.x+Math.round((x-s.x)*sx),Y=y=>b.y+Math.round((y-s.y)*sy);
  const moved=new Map(),circles=new Map();
  let nextShape=null;
  for(const group of curveGroups(s.edges)){
    const {r,side}=group;
    const bounds={x:X(group.x),y:Y(group.y),w:X(group.x+group.w)-X(group.x),h:Y(group.y+group.h)-Y(group.y)};
    const horizontal=across(side);
    let diam=side?(horizontal?bounds.w:bounds.h):Math.round(2*r*Math.min(sx,sy));
    const maxD=side?(horizontal?Math.min(b.w,2*b.h):Math.min(b.h,2*b.w)):Math.min(b.w,b.h);
    diam=clamp(diam,1,maxD);
    const width=side&&!horizontal?Math.ceil(diam/2):diam,height=side&&horizontal?Math.ceil(diam/2):diam;
    const frame={x:clamp(bounds.x,b.x,b.x+b.w-width),y:clamp(bounds.y,b.y,b.y+b.h-height),w:width,h:height};
    const center=curveCenter(frame,side,diam);
    if(s.shape&&sameBounds(s,group))nextShape={...frame,...center,side};
    const circleParts=circle(center.cx,center.cy,center.r);
    for(const edge of group.arcs)circles.set(edge.s,circleParts);
  }
  for(const {s:segment,t} of runs(s.edges).sort((a,b)=>isWall(b.t)-isWall(a.t))){
    const [x,y,u,v,n]=segment;
    if(n){
      const seg=circles.get(segment),i=Math.round(v*seg.length/n),j=Math.round((v+1)*seg.length/n);
      const parts=seg.slice(i,j);
      if(!parts.length&&!isWall(t))parts.push(seg[Math.floor((v+.5)*seg.length/n)]);
      paint(moved,parts,t);
    }else{
      let a=X(x),c=Y(y),z=X(u),f=Y(v);
      if(!isWall(t)&&z===a&&c===f){
        if(x!==u)z+=a===b.x+b.w?-1:1;
        else f+=c===b.y+b.h?-1:1;
      }
      paint(moved,line(a,c,z,f),t);
    }
  }
  for(const {s:seg,t} of moved.values())paint(edges,[seg],t,isWall(t));
  const mask=new Set(),roundRoom=s.mask&&nextShape;
  const movedMarks=new Set();
  eachCell(b,(k,x,y)=>{
    const ox=s.x+Math.floor((x-b.x+.5)/sx),oy=s.y+Math.floor((y-b.y+.5)/sy);
    let src=keyOf(ox,oy);
    if(roundRoom&&Math.hypot(x+.5-nextShape.cx,y+.5-nextShape.cy)>nextShape.r+1e-7)return;
    if(roundRoom&&!s.cells.has(src)){
      const stepX=Math.sign(s.shape.cx-ox-.5),stepY=Math.sign(s.shape.cy-oy-.5);
      src=[keyOf(ox+stepX,oy),keyOf(ox,oy+stepY),keyOf(ox+stepX,oy+stepY)].find(k=>s.cells.has(k));
    }
    if(!s.cells.has(src))return;
    mask.add(k);
    if(l.free.has(src))free.add(k);
    if(l.materials.has(src))materials.set(k,l.materials.get(src));
  });
  let conflict="";
  for(const m of s.marks){
    const point=m.kind!=="prop";
    const x=clamp(point?Math.floor(b.x+(m.x-s.x+.5)*sx):X(m.x),b.x,b.x+b.w-1);
    const y=clamp(point?Math.floor(b.y+(m.y-s.y+.5)*sy):Y(m.y),b.y,b.y+b.h-1);
    const next={...m,x,y,w:point?1:Math.max(1,X(m.x+m.w)-x),h:point?1:Math.max(1,Y(m.y+m.h)-y)};
    if(m.points&&(sx!==1||sy!==1)){
      const vertices=m.points.map(([u,v])=>m.freehand?[inkCoord(u*next.w/m.w),inkCoord(v*next.h/m.h)]:[X(m.x+u)-x,Y(m.y+v)-y]);
      if(!validPropPoints(vertices,next.w,next.h,m.freehand)){
        conflict="При таком размере вершины совпадают или стороны пересекаются.";
        marks.push(m);continue;
      }
      next.points=vertices;
    }
    movedMarks.add(next);marks.push(next);
  }
  const used={prop:new Set(),light:new Set(),room:new Set(),note:new Set()};
  for(const m of marks)eachCell(m,k=>{
    if(used[m.kind].has(k))conflict="Метки накладываются друг на друга.";
    if(m.kind==="prop"&&free.has(k)){
      if(movedMarks.has(m))free.delete(k);
      else conflict="Нельзя перенести разметку «Свободно» на объект.";
    }
    used[m.kind].add(k);
  });
  return {edges,free,materials,marks,ink,mask,moved,movedMarks,movedInk,conflict,nextShape};
}
function finishSelection(d){
  if(d.action==="box"){
    let b=d.box;
    if(!b.w||!b.h){
      const region=enclosed(cellAt(d.origin));
      if(region.open){notify("Обведите нужную область рамкой или щёлкните внутри замкнутой комнаты.");return}
      b={...region.box,mask:region.cells};
    }
    selection=getSelection(b);
    if(!selection)notify("В этой области нет целых стен или разметки.");
  }else if(d.changed){
    const {mask,moved,movedMarks,movedInk,conflict,nextShape,...patch}=d.ghost;
    if(conflict){notify(conflict+" Выберите другое место или размер.");return}
    const round=selection.round,masked=!!selection.mask;
    editLayer(patch);
    selection={...d.box,mask:masked?mask:null,cells:mask,marks:movedMarks,ink:movedInk,edges:moved,round,shape:nextShape};
  }
  render();
}
function drawSelection(c,p){
  const b=drag?.mode==="selection"?drag.box:selection;
  const bar=$("selActions");
  bar.hidden=!b||!!drag||!!aligning||hand;
  if(!b||aligning)return;
  c.save();c.translate(layout.left,layout.top);
  c.fillStyle="#7057ff1e";c.fillRect(b.x*p,b.y*p,b.w*p,b.h*p);
  c.lineWidth=3;c.strokeStyle="#fff";c.strokeRect(b.x*p,b.y*p,b.w*p,b.h*p);
  c.lineWidth=2;c.strokeStyle="#6641d9";c.setLineDash([7,4]);c.strokeRect(b.x*p,b.y*p,b.w*p,b.h*p);
  c.setLineDash([]);c.fillStyle="white";
  for(const [x,y] of corners(b)){c.fillRect(x*p-5,y*p-5,10,10);c.strokeRect(x*p-5,y*p-5,10,10)}
  c.restore();
  if(!bar.hidden){
    $("selSize").textContent=b.w+" × "+b.h;
    bar.style.left=clamp(layout.left+(b.x+b.w/2)*p-bar.offsetWidth/2,2,layout.w-bar.offsetWidth-2)+"px";
    const y=layout.top+b.y*p-46;
    bar.style.top=clamp(y<0?layout.top+(b.y+b.h)*p+12:y,2,layout.h-37)+"px";
  }
}
$("delSel").onclick=()=>{if(selection)editLayer(transformSelection(selection,null))};
$("endSel").onclick=()=>{selection=null;render()};
