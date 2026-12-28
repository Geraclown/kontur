function locate(e,bound=false){
  const r=board.getBoundingClientRect();
  const mx=e.clientX-r.left,my=e.clientY-r.top;
  const x=(mx-layout.left)/layout.cell,y=(my-layout.top)/layout.cell;
  const margin=Math.min(.45,8/layout.cell);
  if(!bound&&(x< -margin||x>doc.cols+margin||y< -margin||y>doc.rows+margin))return null;
  return {mx,my,x:clamp(x,0,doc.cols),y:clamp(y,0,doc.rows)};
}
const nodeOf=p=>[Math.round(p.x),Math.round(p.y)];
function closestSide({x,y}){
  if(Math.abs(x-Math.round(x))<Math.abs(y-Math.round(y))){
    const j=clamp(Math.floor(y),0,doc.rows-1);
    return [Math.round(x),j,Math.round(x),j+1];
  }
  const i=clamp(Math.floor(x),0,doc.cols-1);
  return [i,Math.round(y),i+1,Math.round(y)];
}
function nearest(p){
  let best=null,dist=clamp(10/layout.cell,.21,.44);
  for(const {s,t} of layer().edges.values()){
    const [a,b,u,v,n]=s;
    let d;
    if(n&&t!=="door"&&t!=="secret"){
      const ang=((Math.atan2(p.y-b,p.x-a)/TAU+1)%1)*n;
      if(ang<v||ang>=v+1)continue;
      d=Math.abs(Math.hypot(p.x-a,p.y-b)-u);
    }else{
      const [x,y,x2,y2]=endpoints(s),dx=x2-x,dy=y2-y;
      const k=clamp(((p.x-x)*dx+(p.y-y)*dy)/(dx**2+dy**2),0,1);
      d=Math.hypot(p.x-x-k*dx,p.y-y-k*dy);
    }
    if(d<dist){dist=d;best=s}
  }
  return best;
}
function addStroke(d,p){
  const steps=Math.ceil(Math.hypot(p.x-d.last.x,p.y-d.last.y)*5)||1;
  for(let i=1;i<=steps;i++){
    const q={x:d.last.x+(p.x-d.last.x)*i/steps,y:d.last.y+(p.y-d.last.y)*i/steps};
    const hit=nearest(q);if(hit)d.stroke.set(hit.join(","),hit);
  }
  d.last=p;
  // For drags along a grid line, exclude edges just touching the endpoints.
  // A stroke starting at a junction must not recolor a perpendicular wall.
  const x0=d.origin.x,y0=d.origin.y,dx=Math.abs(x0-p.x),dy=Math.abs(y0-p.y);
  const horizontal=dx>dy;
  const cross=horizontal?y0:x0,other=horizontal?p.y:p.x;
  const k=Math.round(cross);
  if(Math.max(dx,dy)>.42&&Math.max(Math.abs(k-cross),Math.abs(k-other))<.23){
    const a=horizontal?x0:y0,b=horizontal?p.x:p.y;
    const from=Math.floor(Math.min(a,b)+.19),to=Math.ceil(Math.max(a,b)-.19);
    const spans=horizontal?line(from,k,to,k):line(k,from,k,to);
    const hits=spans.filter(s=>layer().edges.has(s.join(",")));
    if(hits.length)return hits;
  }
  return [...d.stroke.values()];
}
function moveStroke(p,shift){
  const d=drag;
  d.pointer=p;
  const [x,y]=d.start;
  let [u,v]=nodeOf(p);
  let label="";
  const dx=Math.abs(u-x),dy=Math.abs(v-y);
  if(d.stroke){
    d.preview=addStroke(d,p);
  }else if(d.type==="rect"){
    d.preview=dx&&dy?box(x,y,u,v):[];
    label=dx+" × "+dy;
  }else if(d.type==="round"){
    const sx=u===x?(x+dy<=doc.cols?1:-1):Math.sign(u-x);
    const sy=v===y?(y+dx<=doc.rows?1:-1):Math.sign(v-y);
    const side=Math.min(Math.max(dx,dy),sx>0?doc.cols-x:x,sy>0?doc.rows-y:y);
    u=x+side*sx;v=y+side*sy;
    d.preview=side?circle((x+u)/2,(y+v)/2,side/2):[];
    label="Ø "+side;
  }else if(d.type==="semi"){
    const half=semicircle(x,y,u,v,shift);
    d.preview=half.segments;d.half=half;
    [u,v]=half.end;
    if(half.r)label="Ø "+half.r*2+" · R "+half.r;
    else if(dx||dy)label="Нет места для дуги";
  }else{
    if(isWall(d.type)){
      if(shift){
        const threshold=Math.SQRT2-1;
        if(dy<=dx*threshold)v=y;
        else if(dx<=dy*threshold)u=x;
        else{
          const size=Math.min(Math.round((dx+dy)/2),u>x?doc.cols-x:x,v>y?doc.rows-y:y);
          u=x+Math.sign(u-x)*size;v=y+Math.sign(v-y)*size;
        }
      }
    }else if(!shift){if(dx>=dy)v=y;else u=x}
    d.preview=line(x,y,u,v);
    if(!d.preview.length){
      const s=nearest(d.origin);
      d.preview=[s||closestSide(d.origin)];
    }else label=String(+Math.hypot(x-u,y-v).toFixed(1));
  }
  d.end=[u,v];
  const badge=$("measure");badge.hidden=!label;
  if(label){
    badge.textContent=label;
    badge.style.left=clamp(p.mx+16,2,layout.w-badge.offsetWidth-2)+"px";
    badge.style.top=clamp(p.my+16,2,layout.h-badge.offsetHeight-2)+"px";
  }
}
board.addEventListener("pointerdown",e=>{
  if(drag||e.button>2)return;
  e.preventDefault();document.activeElement?.blur();
  geometry();
  const pan=e.button===1||space||hand;
  const p=locate(e,pan||aligning);
  if(!p)return;
  const mode=pan?"pan":aligning||"draw";
  const type=e.button===2?"erase":tool;
  board.setPointerCapture(e.pointerId);hover=p;
  drag={id:e.pointerId,mode,origin:p,last:p,start:nodeOf(p),type,preview:[],dx:view.dx,dy:view.dy,ix:underlay?.x,iy:underlay?.y};
  if(mode==="draw"&&planning.includes(tool))beginMarkup(drag,p,e.button===2);
  else if(mode==="draw"&&tool==="select"&&e.button===0)beginSelection(drag,p);
  else if(mode==="draw"){
    if(type==="erase"||(["door","window","secret"].includes(type)&&nearest(p)))drag.stroke=new Map();
    moveStroke(p,e.shiftKey);
  }
  render();
});
function pointerMove(e){
  if(drag&&drag.id!==e.pointerId)return;
  const p=locate(e,!!drag);
  hover=p;
  if(drag){
    const dx=p.mx-drag.origin.mx,dy=p.my-drag.origin.my;
    if(drag.mode==="pan"){
      view.dx=drag.dx+dx;view.dy=drag.dy+dy;hover=null;
    }else if(drag.mode==="align"){
      underlay.x=drag.ix+dx/layout.cell;underlay.y=drag.iy+dy/layout.cell;
    }else if(drag.mode==="pull"){
      drag.lastPointerX=p.mx;drag.lastPointerY=p.my;
      drag.target=targetPoint(p,e.altKey);
    }else if(drag.ink){
      if(e.type==="pointermove"&&!drag.erase)
        for(const sample of e.getCoalescedEvents?.()||[])moveInk(drag,locate(sample,true));
      moveInk(drag,p);
    }else if(drag.mode==="markup")moveMarkup(drag,p);
    else if(drag.mode==="selection")moveSelection(drag,p);
    else moveStroke(p,e.shiftKey);
  }
  render();
}
board.addEventListener("pointermove",pointerMove);
function release(){
  if(!drag)return;
  const id=drag.id;drag=null;
  if(board.hasPointerCapture(id))board.releasePointerCapture(id);
  $("measure").hidden=true;hover=null;render();
}
board.addEventListener("pointerup",e=>{
  if(!drag||e.pointerId!==drag.id)return;
  pointerMove(e);
  const d=drag;release();
  if(d.mode==="markup"){finishMarkup(d);return}
  if(d.mode==="selection"){finishSelection(d);return}
  if(d.mode==="pull"){applyPull(d);return}
  if(d.mode==="align"){
    if(underlay.x!==d.ix||underlay.y!==d.iy)recordAdjustment({x:d.ix,y:d.iy,scale:underlay.scale});
    updateImageUI();
    return;
  }
  if(d.mode!=="draw"||!d.preview.length)return;
  const edges=new Map(layer().edges);
  const room=isRoom(d.type);
  paint(edges,d.preview,room?"wall":d.type,room);
  if(d.preview.some(s=>edges.get(s.join(","))?.t!==layer().edges.get(s.join(","))?.t))editLayer({edges});
});
board.addEventListener("lostpointercapture",e=>{if(e.pointerId===drag?.id)release()});
board.addEventListener("pointercancel",release);
board.addEventListener("pointerleave",()=>{if(!drag){hover=null;render()}});
board.addEventListener("wheel",e=>{
  e.preventDefault();
  const p=locate(e,true);
  zoomAt(Math.exp(-clamp(e.deltaY*(e.deltaMode?16:1),-200,200)*.0019),p.mx,p.my);
},{passive:false});
board.oncontextmenu=e=>e.preventDefault();
$("zoom").onclick=$("fit").onclick=fit;
$("hand").onclick=()=>{hand=!hand;hover=null;updateImageUI();render()};
$("plus").onclick=()=>zoomAt(1.25);
$("minus").onclick=()=>zoomAt(.8);
$("undo").onclick=()=>draftPoints.length?undoPoint():stepHistory(historyBack,historyNext);
$("redo").onclick=()=>stepHistory(historyNext,historyBack);
$("toggleGrid").onclick=()=>{gridVisible=!gridVisible;syncGrid();render()};
$("clear").onclick=()=>ask("Очистить этаж?","Стены, проёмы и разметка текущего этажа будут удалены. Размер сетки сохранится.","Очистить",()=>editLayer({edges:new Map(),marks:[],ink:[],free:new Set(),materials:new Map()}));
function replacePlan(next,initialTool="wall"){
  const replace=()=>{newPlan(next);selectTool(initialTool)};
  if(doc.levels.length===1&&!hasArt(layer())&&!underlay&&!doc.description&&
    (next.customMaterials===doc.customMaterials||!Object.keys(doc.customMaterials).length)){replace();return}
  ask("Открыть другой план?",doc.levels.some(l=>l.photo.value)?"Подложки будут сняты. Сохраните их отдельно, если они нужны.":"Текущий чертёж можно вернуть через Ctrl+Z, пока вкладка открыта.","Продолжить",replace);
}
$("new").onclick=()=>replacePlan({...blank(doc.cols,doc.rows,doc.px),units:doc.units,distance:doc.distance,gridType:doc.gridType,customMaterials:doc.customMaterials});
$("annotated").onclick=()=>{$("helpBox").close();replacePlan(annotatedDemo(),"room")};
$("example").onclick=()=>{$("helpBox").close();replacePlan(demo())};
$("help").onclick=()=>$("helpBox").showModal();
for(const k of ["cols","rows","px"])$(k).onchange=()=>changeGrid(k);
$("name").onchange=e=>{
  const name=e.target.value.trim()||"Новый план";
  e.target.value=name;
  if(name!==doc.name)commit({...doc,name});
};
document.querySelectorAll("dialog .close").forEach(b=>b.onclick=()=>b.closest("dialog").close());
document.querySelectorAll("dialog").forEach(d=>d.addEventListener("click",e=>{
  if(e.target!==d)return;
  const r=d.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();
}));
window.addEventListener("keydown",e=>{
  if(document.querySelector("dialog[open]"))return;
  const mod=e.ctrlKey||e.metaKey;
  if(["INPUT","TEXTAREA","SELECT"].includes(e.target.tagName)){
    if(e.code==="Enter"){e.preventDefault();e.target.blur()}
    if(e.code==="Escape"){e.target.value=doc[e.target.id]??e.target.value;e.target.blur()}
    if(!mod||!["KeyS","KeyO"].includes(e.code))return;
    e.target.blur();
  }
  if(e.code==="Escape"){release();draftPoints=[];selection=null;repeatMark=null;syncMarkup();aligning=false;hand=false;updateImageUI();render();return}
  if(drag){
    if(e.key==="Shift"&&drag.mode==="draw"&&!e.repeat){moveStroke(drag.pointer,true);render()}
    return;
  }
  if(draftPoints.length&&["Enter","NumpadEnter","Backspace"].includes(e.code)){
    e.preventDefault();if(e.code==="Backspace")undoPoint();else closePolygon();return;
  }
  if(mod){
    if(aligning&&e.code==="KeyZ"&&!e.shiftKey){
      e.preventDefault();$("revert").click();return;
    }
    const b=({KeyZ:e.shiftKey?"redo":"undo",KeyY:"redo",KeyS:"save",KeyO:"open"})[e.code];
    if(b){e.preventDefault();$(b).click()}return;
  }
  if(e.altKey)return;
  if(e.code==="Space"){space=true;e.preventDefault();render()}
  const action=shortcutAction(shortcuts,shortcutKey(e.code));
  if(action&&!e.repeat&&!e.isComposing){
    if(action==="fit")fit();
    else if(action==="toggleGrid")$("toggleGrid").click();
    else if(action==="showHex"){
      if(doc.gridType!==1)showGameGrid(!hexVisible||!gridVisible);
    }else selectTool(action);
  }
  if(selection&&e.code==="Delete")$("delSel").click();
  if(aligning==="align"&&e.code.startsWith("Arrow")){
    e.preventDefault();const n=(e.shiftKey?10:1)/doc.px;
    if(!e.repeat)recordAdjustment(currentTransform());
    underlay.x+=e.code==="ArrowLeft"?-n:e.code==="ArrowRight"?n:0;
    underlay.y+=e.code==="ArrowUp"?-n:e.code==="ArrowDown"?n:0;
    updateImageUI();render();
  }
});
window.addEventListener("keyup",e=>{
  if(e.code==="Space"){space=false;render()}
  if(e.key==="Shift"&&drag?.mode==="draw"){moveStroke(drag.pointer,false);render()}
});
window.addEventListener("blur",()=>{space=false;release();render()});
