// Cell keys do not change when the sheet is resized.
const keyOf=(x,y)=>200*y+x;
const cellAt=p=>({x:clamp(Math.floor(p.x),0,doc.cols-1),y:clamp(Math.floor(p.y),0,doc.rows-1)});
const cellBox=(a,b)=>({x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:Math.abs(a.x-b.x)+1,h:Math.abs(a.y-b.y)+1});
function covers(m,x,y){
  if(x<m.x||x>=m.x+m.w||y<m.y||y>=m.y+m.h)return false;
  if(m.points)return polygonData(m).cells.has(keyOf(x-m.x,y-m.y));
  return !m.oval||((x+.5-m.x)*2/m.w-1)**2+((y+.5-m.y)*2/m.h-1)**2<=1.00001;
}
function eachCell(m,fn){
  for(let y=m.y;y<m.y+m.h;y++)for(let x=m.x;x<m.x+m.w;x++)if(covers(m,x,y))fn(keyOf(x,y),x,y);
}
// Intersect wall segments with the links between adjacent cell centres.
// Doors and windows bound a room too.
function enclosed(start){
  const blocked=new Set(),stride=201;
  const block=(x,y,vertical)=>2*(y*stride+x)+vertical;
  function cross(x,y,u,v,vertical){
    if(x===u)return;
    if(x>u){[x,u]=[u,x];[y,v]=[v,y]}
    for(let a=Math.ceil(x-.5);a+.5<u;a++){
      // A cell centred on a diagonal belongs to the upper side of that
      // line. Use the same tie-break when intersecting in either direction.
      const bias=vertical&&v>y?-1e-7:1e-7;
      const b=Math.round(y+(v-y)*(a+.5-x)/(u-x)+bias);
      blocked.add(vertical?block(b,a,1):block(a,b,0));
    }
  }
  // Exact intersections keep an odd-diameter semicircle closed where the
  // apex touches a cell centre. Count centres on the curve as inside.
  function arcCross(a,b,c,d,r,sign,vertical){
    for(let i=Math.ceil(Math.min(a,b)-.5000001);i+.5<=Math.max(a,b)+1e-7;i++){
      const j=Math.round(d+sign*(Math.sqrt(Math.max(0,r*r-(i+.5-c)**2))+1e-7));
      blocked.add(vertical?block(j,i,1):block(i,j,0));
    }
  }
  for(const {s} of layer().edges.values()){
    const [x,y,u,v]=endpoints(s);
    if(s.length===4){cross(x,y,u,v,false);cross(y,x,v,u,true);continue}
    const [cx,cy,r]=s;
    arcCross(x,u,cx,cy,r,Math.sign(y+v-2*cy),false);
    arcCross(y,v,cy,cx,r,Math.sign(x+u-2*cx),true);
  }
  const cells=new Set([keyOf(start.x,start.y)]);
  let open=false,x1=start.x,x2=x1,y1=start.y,y2=y1;
  for(const k of cells){
    const x=k%200,y=Math.floor(k/200);
    x1=Math.min(x,x1);y1=Math.min(y,y1);x2=Math.max(x,x2);y2=Math.max(y,y2);
    for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]){
      if(blocked.has(block(x+Math.max(0,a),y+Math.max(0,b),Math.abs(a))))continue;
      if(x+a<0||x+a>=doc.cols||y+b<0||y+b>=doc.rows)open=true;
      else cells.add(keyOf(x+a,y+b));
    }
  }
  return {cells,open,box:cellBox({x:x1,y:y1},{x:x2,y:y2})};
}
let brushMode="paint",propShape="rect",terrainMode=false,editing;
const isTerrain=m=>m.kind==="prop"&&m.terrain===true;
// Share the exact contour between the template and Foundry's straight wall segments.
function propOutline({x,y,w,h,oval,points}){
  if(points)return points.map(([a,b])=>[x+a,y+b]);
  if(!oval)return [[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
  const n=4*Math.ceil(Math.sqrt(2*Math.max(w,h)));
  return Array.from({length:n},(_,i)=>{
    const a=TAU*i/n;
    return [x+w*(1+Math.cos(a))/2,y+h*(1+Math.sin(a))/2];
  });
}
function usePropStyle(m){
  propShape=m.freehand?"rect":m.points?"polygon":m.oval?"oval":"rect";
  terrainMode=isTerrain(m);
}
function markCode(m){
  if(m.kind==="note")return "J"+m.num;
  if(m.kind==="room")return String(m.num);
  if(m.kind==="light")return "L"+m.num;
  let n=m.num,s="";
  while(n){n--;s=String.fromCharCode(65+n%26)+s;n=Math.floor(n/26)}
  return s;
}
function nextNumber(kind){
  const nums=new Set(layer().marks.filter(m=>m.kind===kind).map(m=>m.num));
  let n=1;while(nums.has(n))n++;
  return n;
}
function templateKey(m){
  return m.kind==="room"?m.num:JSON.stringify([m.text,m.color,m.radius,m.game,m.oval,m.w,m.h,isTerrain(m),m.freehand,m.coating,m.points]);
}
function syncMarkup(){
  const plan=!planning.includes(tool),brush=["free","surface","rub"].includes(tool);
  $("planTab").setAttribute("aria-pressed",plan);$("markTab").setAttribute("aria-pressed",!plan);
  $("markTools").hidden=plan;$("toolList").hidden=!plan;$("toolOptions").hidden=plan;
  $("semiOptions").hidden=tool!=="semi";
  $("showMarks").setAttribute("aria-pressed",showMarkup);$("showMarks").innerHTML=icon(showMarkup?"eye":"off");
  $("materialTools").hidden=tool!=="surface"&&!(tool==="ink"&&!inkObject);
  $("surfaceInk").hidden=tool!=="surface";
  $("brushControls").hidden=!brush;
  $("inkControls").hidden=tool!=="ink";
  if(tool==="ink")syncInk();
  $("brushSizeRow").hidden=brushMode!=="paint";
  $("brushLabel").textContent=$("brushSize").value+" × "+$("brushSize").value;
  $("brushHint").textContent=tool==="rub"?"Стирает все виды разметки. Стены останутся.":(brushMode==="fill"?"Заливка до стен и проёмов. ":"")+"ПКМ стирает только этот слой.";
  document.querySelectorAll("[data-brush]").forEach(b=>b.setAttribute("aria-pressed",brushMode===b.dataset.brush));
  syncMaterials();
  $("objectMode").hidden=tool!=="prop";
  $("plainProp").setAttribute("aria-pressed",!terrainMode);$("terrainProp").setAttribute("aria-pressed",terrainMode);
  $("squareProp").setAttribute("aria-pressed",propShape==="rect");$("roundProp").setAttribute("aria-pressed",propShape==="oval");
  $("polyProp").setAttribute("aria-pressed",propShape==="polygon");
  syncPointControls();
  const list=$("presetList");list.replaceChildren();
  syncNotes();
  const seen=new Set();
  const sources=tool==="light"?[layer(),...doc.levels.filter(l=>l!==layer())]:[layer()];
  if(repeatMark&&!sources.some(l=>l.marks.includes(repeatMark)))repeatMark=null;
  for(const source of sources)for(const m of source.marks){
    if(tool!==m.kind||tool==="note")continue;
    const key=templateKey(m);
    if(seen.has(key))continue;
    seen.add(key);
    const b=document.createElement("button"),badge=document.createElement("span"),label=document.createElement("span");
    badge.className="badge "+(isTerrain(m)?"terrain":m.kind);badge.textContent=source===layer()?markCode(m):"+";label.textContent=m.text;
    b.append(badge,label);b.title="Повторить · "+(isTerrain(m)?"Ландшафтный объект · ":"")+m.text+" · "+source.title;
    b.setAttribute("aria-pressed",repeatMark===m);
    b.onclick=()=>{draftPoints=[];repeatMark=repeatMark===m?null:m;if(repeatMark&&tool==="prop")usePropStyle(m);syncMarkup();render()};
    list.append(b);
  }
  $("presets").hidden=!seen.size;$("stopRepeat").hidden=!repeatMark;
  $("optionsHint").textContent=brush?"":repeatMark?"Ставьте копии щелчком. Esc завершает повтор.":pointTool()?
    "Щёлкайте по узлам сетки. Первая точка или Enter замыкает контур. ПКМ убирает точку. Готовые вершины можно перетаскивать.":({
    room:"Один номер может обозначать несколько комнат. Щёлкните по метке для правки.",
    light:"Поставьте точку и опишите любой светильник. Шаблон можно повторять.",
    note:"Записки хранятся в проекте. Перенос в журнал — через «Экспорт → Foundry VTT». В PNG и промпт они не попадут.",
    prop:terrainMode?"Обведите палатку, скалу или другое препятствие. В Foundry по контуру появятся ландшафтные стены.":"Обведите место для объекта или перетащите готовый. Штриховка «Свободно» под ним исчезнет."
  }[tool]||"");
}
$("stopRepeat").onclick=()=>{repeatMark=null;syncMarkup();render()};
$("brushSize").oninput=syncMarkup;
$("plainProp").onclick=()=>{terrainMode=false;syncMarkup()};
$("terrainProp").onclick=()=>{terrainMode=true;syncMarkup()};
$("squareProp").onclick=()=>choosePropShape("rect");
$("roundProp").onclick=()=>choosePropShape("oval");
$("polyProp").onclick=()=>choosePropShape("polygon");
document.querySelectorAll("[data-brush]").forEach(b=>b.onclick=()=>{brushMode=b.dataset.brush;syncMarkup()});
function syncTerrainDialog(){
  const enabled=$("terrainMark").checked;
  $("markText").placeholder=enabled?"Круглая палатка из выцветшей парусины":"Каменный алтарь со свечами";
  $("terrainHelp").textContent=enabled?"Foundry создаст замкнутый контур из ландшафтных стен. Объект виден, за ним обзор перекрыт. Войти внутрь нельзя.":"Включите, чтобы добавить ландшафтные стены по контуру объекта в Foundry.";
}
$("terrainMark").onchange=syncTerrainDialog;
function openMark(m,index){
  if(m.kind==="note"){openNote(m,index);return}
  editing={m,index};
  const room=m.kind==="room",light=m.kind==="light";
  $("numberRow").hidden=!room;$("lightControls").hidden=!light;
  $("roomNum").value=m.num;$("roomNum").disabled=!room;
  $("lightRadius").value=m.radius||4;$("lightRadius").disabled=!light;
  $("gameLight").checked=m.game!==false;$("lightColor").value=m.color||"#ffb961";
  $("markTitle").textContent=room?"Номер комнаты":(light?"Источник света ":"Объект ")+markCode(m);
  $("terrainControls").hidden=m.kind!=="prop";
  if(m.kind==="prop"){$("terrainMark").checked=isTerrain(m);syncTerrainDialog()}
  else $("markText").placeholder=room?"Башня с винтовой лестницей на второй этаж":"Светящийся кристалл на пьедестале";
  $("markText").value=m.text||"";$("markText").setCustomValidity("");
  $("deleteMark").hidden=index===-1;
  $("markHelp").textContent=(room?"У одинаковых номеров на этаже одно описание.":light?"«Повторить» сохранит точку и включит расстановку копий.":"Зона "+m.w+" × "+m.h+" кл. Размеры попадут в промпт.")+" Ctrl+Enter сохраняет.";
  if(m.points)$("markHelp").textContent="Вершин — "+m.points.length+" · Размер "+m.w+" × "+m.h+" кл. После сохранения можно потянуть за любую вершину.";
  $("coatingRow").hidden=!m.freehand;
  if(m.freehand){
    const select=$("coating");
    select.replaceChildren(new Option("Цвет разметки",""),new Option("Оставить заливку плана","base"));
    for(const [id,mat] of Object.entries({...palette,...doc.customMaterials}))select.add(new Option(mat.name,id));
    select.value=m.coating||"";
    $("markHelp").textContent=m.coating==="base"?"Объект повторит внешний контур заливки. Позже объект и материал можно менять отдельно.":"Выберите материал или оставьте цвет разметки. Для переноса используйте инструмент «Объект».";
  }
  $("markBox").showModal();$("markText").focus();
}
$("roomNum").oninput=()=>{
  const prev=layer().marks.find(m=>m.kind==="room"&&m.num===$("roomNum").valueAsNumber);
  if(prev){$("markText").value=prev.text;$("markText").setCustomValidity("")}
};
$("markText").oninput=()=>$("markText").setCustomValidity("");
$("markText").onkeydown=e=>{if((e.ctrlKey||e.metaKey)&&e.key==="Enter"){e.preventDefault();$("applyMark").click()}};
$("deleteMark").onclick=()=>{
  $("markBox").close();repeatMark=null;
  editLayer({marks:layer().marks.filter((_,i)=>i!==editing.index)});
};
function placeMark(m,index,repeat){
  if(m.num>9999){notify("Закончились свободные номера.");return}
  const marks=layer().marks.slice();
  marks[index<0?marks.length:index]=m;
  if(m.kind==="room")for(let i=0;i<marks.length;i++){
    const a=marks[i];
    if(a.kind==="room"&&a.num===m.num&&a.text!==m.text)marks[i]={...a,text:m.text};
  }
  repeatMark=repeat?marks.find(v=>v.kind===m.kind&&templateKey(v)===templateKey(m)):null;
  // Clear the footprint only on commit, so cancelling the dialog keeps the path.
  if(m.kind==="prop"&&layer().free.size){
    const free=new Set(layer().free);
    eachCell(m,k=>free.delete(k));
    editLayer({marks,free});
  }else editLayer({marks});
}
function saveMark(repeat){
  if(!$("markForm").reportValidity())return;
  const {m,index}=editing,text=$("markText").value.trim();
  if(!text){$("markText").setCustomValidity("Введите описание");$("markText").reportValidity();return}
  const extra=m.kind==="room"?{num:$("roomNum").valueAsNumber}:m.kind==="light"?
    {game:$("gameLight").checked,color:$("lightColor").value,radius:$("lightRadius").valueAsNumber}:{terrain:$("terrainMark").checked};
  if(m.freehand)extra.coating=$("coating").value;
  if(m.kind==="prop"&&(repeat||index<0))usePropStyle({...m,...extra});
  if(repeat&&tool==="ink")selectTool("prop");
  $("markBox").close();placeMark({...m,...extra,text},index,repeat);
}
$("markForm").onsubmit=e=>{e.preventDefault();saveMark(false)};
$("duplicateMark").onclick=()=>saveMark(true);
function stamp(c,cells){
  const r=(+$("brushSize").value-1)/2;
  for(let y=Math.max(0,c.y-r);y<=Math.min(doc.rows-1,c.y+r);y++)
    for(let x=Math.max(0,c.x-r);x<=Math.min(doc.cols-1,c.x+r);x++)cells.add(keyOf(x,y));
}
function beginMarkup(d,p,erase){
  d.mode="markup";d.erase=erase||tool==="rub";d.first=cellAt(p);
  if(!showMarkup){showMarkup=true;syncMarkup()}
  if(tool==="ink"){beginInk(d,p);return}
  if(["free","surface","rub"].includes(tool)){
    d.cells=brushMode==="fill"?enclosed(d.first).cells:new Set();
    if(tool==="free"&&!d.erase){
      d.blocked=new Set();
      for(const m of layer().marks)if(m.kind==="prop")eachCell(m,k=>d.blocked.add(k));
    }
  }else{
    const hit=!erase&&propVertexAt(p);
    if(hit)d.vertex=hit.vertex;
    d.index=hit?.index??layer().marks.findIndex(m=>m.kind===tool&&(m.points?polygonHit(m,p):covers(m,d.first.x,d.first.y)));
    if(pointTool()&&(draftPoints.length||!erase&&d.index===-1)){
      d.point=true;d.node=nodeOf(p);return;
    }
    d.mark=layer().marks[d.index]||{...repeatMark,kind:tool,num:tool==="room"&&repeatMark?repeatMark.num:nextNumber(tool),
      ...d.first,w:1,h:1};
  }
  moveMarkup(d,p);
}
function moveMarkup(d,p){
  if(d.point){d.node=nodeOf(p);return}
  if(d.vertex!==undefined){dragPropVertex(d,p);return}
  const c=cellAt(p);
  if(d.cells){
    if(brushMode==="paint"){
      const n=Math.ceil(Math.hypot(d.last.x-p.x,d.last.y-p.y)*2)||1;
      for(let i=1;i<=n;i++)stamp(cellAt({x:d.last.x+(p.x-d.last.x)*i/n,y:d.last.y+(p.y-d.last.y)*i/n}),d.cells);
      d.last=p;
    }else if(brushMode==="box"){
      d.cells.clear();eachCell(cellBox(d.first,c),k=>d.cells.add(k));
    }
    return;
  }
  const m=d.mark;
  if(d.index!==-1)d.next={...m,x:clamp(m.x+c.x-d.first.x,0,doc.cols-m.w),y:clamp(m.y+c.y-d.first.y,0,doc.rows-m.h)};
  else if(tool==="prop"){
    if(repeatMark?.points){
      const {w,h}=repeatMark;
      d.next={...m,x:Math.min(c.x,doc.cols-w),y:Math.min(c.y,doc.rows-h),w,h,terrain:terrainMode};
      return;
    }
    const b=repeatMark&&c.x===d.first.x&&c.y===d.first.y?
      {x:Math.min(c.x,doc.cols-repeatMark.w),y:Math.min(c.y,doc.rows-repeatMark.h),w:repeatMark.w,h:repeatMark.h}:cellBox(d.first,c);
    d.next={...m,...b,oval:propShape==="oval",terrain:terrainMode};
  }else d.next={...m,...c};
}
function markOccupied(m,index){
  const others=layer().marks.filter((a,i)=>i!==index&&a.kind===m.kind);
  let occupied=false;
  eachCell(m,(k,x,y)=>{if(!occupied&&others.some(a=>covers(a,x,y)))occupied=true});
  return occupied;
}
function finishMarkup(d){
  if(d.point){if(d.erase)undoPoint();else addPropPoint(d.node);return}
  if(d.invalid){notify("Стороны контура не должны пересекаться.");return}
  const l=layer();
  if(d.ink){finishInk(d);return}
  if(d.cells){
    const free=new Set(l.free),materials=new Map(l.materials);
    let marks=l.marks,skipped=false;
    if(tool==="rub")marks=marks.filter(m=>{
      for(let y=m.y;y<m.y+m.h;y++)for(let x=m.x;x<m.x+m.w;x++)if(covers(m,x,y)&&d.cells.has(keyOf(x,y)))return false;
      return true;
    });
    for(const k of d.cells){
      if(tool!=="surface"){
        if(d.erase)free.delete(k);
        else if(d.blocked.has(k))skipped=true;
        else free.add(k);
      }
      if(tool!=="free")d.erase?materials.delete(k):materials.set(k,material);
    }
    if(skipped)notify("Клетки с объектами пропущены.");
    if(tool==="free"&&free.size===l.free.size)return;
    let ink=l.ink;
    if(ink.length&&(tool==="rub"||tool==="surface")&&d.cells.size){
      const cells=[...d.cells].map(k=>[k%200,Math.floor(k/200)]);
      const box=inkBox([cells]);box.x2++;box.y2++;
      ink=eraseAreas(ink,box,c=>{for(const [x,y] of cells)c.fillRect(x,y,1,1)});
    }
    editLayer({free,materials,marks,ink});return;
  }
  const {index,next:m}=d;
  if(d.erase){
    if(index!==-1){repeatMark=null;editLayer({marks:l.marks.filter((_,i)=>i!==index)})}
    return;
  }
  if(index!==-1&&(d.vertex!==undefined?!d.changed:m.x===d.mark.x&&m.y===d.mark.y)){openMark(m,index);return}
  if(markOccupied(m,index)){notify("Здесь уже есть такая метка.");return}
  if(index!==-1||repeatMark)placeMark(m,index,!!repeatMark);
  else openMark(m,index);
}
