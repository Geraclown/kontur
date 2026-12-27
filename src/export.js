function filename(suffix){
  const tag=doc.levels.length>1&&suffix.endsWith(".png")?"-"+(doc.active+1)+"-"+layer().title:"";
  return ((doc.name+tag).replace(/[<>:"/\\|?*\x00-\x1f]/g,"_").trim().slice(0,64)||"Карта")+"-"+doc.cols+"x"+doc.rows+"-"+doc.px+"px"+suffix;
}
function download(blob,suffix,name=filename(suffix)){
  const url=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=url;a.download=name;
  document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}
function jsonFile(text,ext){download(new Blob([text],{type:"application/json"}),ext)}
$("save").onclick=()=>jsonFile(encode(doc),".plan.json");
$("open").onclick=()=>$("projectFile").click();
$("projectFile").onchange=async e=>{
  const f=e.target.files[0];e.target.value="";if(!f)return;
  try{
    if(f.size>96000000)throw Error("size");
    replacePlan(decode(await f.text()));
  }catch{notify("Откройте проект .plan.json, сохранённый в «Контуре».")}
};
function saveCanvas(kind){
  const b=kind==="map"?$("saveImg"):$("savePng");
  try{
    const canvas=outputCanvas(kind);b.disabled=true;
    const size=dimensions(),suffix=kind==="map"?".map.png":$("inkGrid").checked?".grid.png":".plan.png";
    const basename=filename(suffix);
    canvas.toBlob(blob=>{
      b.disabled=false;
      if(!blob){notify("Не удалось сохранить PNG. Уменьшите размер клетки.");return}
      download(blob,suffix,basename);
      $("exportBox").close();notify("PNG · "+size);
    },"image/png");
  }catch(err){b.disabled=false;$("exportBox").close();notify(err.message)}
}
$("savePng").onclick=()=>saveCanvas("plan");
$("saveImg").onclick=()=>saveCanvas("map");
function promptGuide(f){
  const lines=[],rooms=new Map(),pos=m=>"("+[m.x+1,m.y+1].join(", ")+")";
  for(const m of f.marks){
    if(m.kind==="room"){
      if(!rooms.has(m.num))rooms.set(m.num,{text:m.text,locations:[]});
      rooms.get(m.num).locations.push(pos(m));
    }
  }
  for(const [num,r] of [...rooms].sort(([a],[b])=>a-b))
    lines.push("Комната "+num+" · "+r.locations.join(" и ")+" — "+r.text+(r.locations.length>1?". Применить к каждому помещению с этим номером.":""));
  for(const m of f.marks){
    if(m.kind==="prop")lines.push(markCode(m)+" · оранжевая область, "+(m.oval?"овал":"прямоугольник")+" "+m.w+" × "+m.h+" кл., верхний левый угол "+pos(m)+" — "+m.text+". В пределах указанной области.");
    if(m.kind==="light")lines.push(markCode(m)+" · жёлтый значок в клетке "+pos(m)+" — "+m.text+". Оттенок света "+m.color+", радиус около "+m.radius+" кл. Сохрани проходимость пола.");
  }
  if(f.materials.size){
    lines.push("Покрытия пола и земли по цвету заливки. Передай фактуру и естественный цвет материала.");
    for(const key of new Set(f.materials.values())){
      const {name,color,description}=materialFor(key);
      const label=Object.hasOwn(palette,key)?name.toLowerCase():name;
      const text=description?label+" — "+description:label;
      lines.push(color+" — "+text+(/[.!?…]$/.test(text)?"":"."));
    }
  }
  if(f.free.size)lines.push("Бирюзовая диагональная штриховка — свободные игровые клетки. Оставь их проходимыми и свободными от любых объектов, мебели, завалов и напольного декора. Продолжай текстуру поверхности. Это требование важнее описания комнаты.");
  return lines.length?"\n\nРазметка на шаблоне. Координаты клеток (столбец, строка) считаются от (1, 1) в левом верхнем углу, вправо и вниз.\n"+lines.join("\n")+"\nУбери из результата все цифры, буквы, значки, штриховку и границы зон. Не переноси цвета разметки на объекты.":"";
}
const gridPrompt="Тонкие линии сетки служат только для привязки. ";
function makePrompt(){
  const f=layer();
  return "Создай игровую карту для виртуального стола по приложенному чертежу. Строгая ортографическая проекция, камера точно вертикально вниз, 90° к плоскости пола. Крыши сняты. Видны горизонтальные срезы стен. Исключи перспективу, наклон, изометрию, фасады и видимые боковые плоскости стен.\n\n"+
  "Сохрани весь кадр, поля и пропорции "+doc.cols+":"+doc.rows+" ("+dimensions()+"). Сетка "+doc.cols+" × "+doc.rows+" клеток, шаг "+doc.px+" px. Начало в левом верхнем углу. Чёрные линии задают оси стен, зелёные — дверные проёмы, фиолетовые — окна. "+($("inkGrid").checked?gridPrompt:"")+
  "Сохрани точные положения, длины и толщину стен, наклон диагоналей, форму кругов и полукругов, ширину проходов и все проёмы. Не достраивай дуги до полных окружностей. Не добавляй комнаты и не сдвигай их. Не обрезай края.\n\n"+
  "Цвета чертежа служат только для указания типа объекта. Полностью убери их с готовой карты. На месте каждого зелёного отрезка изобрази дверь из подходящего для локации материала. На месте каждого фиолетового отрезка изобрази окно с обычным бесцветным стеклом в тонкой раме. Без зелёной краски на дверях и фиолетовых стёкол. Не рисуй сетку, подписи, легенду, рамку, персонажей или жетоны. Декор не должен перекрывать двери и проходы.\n\n"+
  (doc.name==="Северный форт"?"Средневековая крепость из серого камня, трава и грунт снаружи.":doc.name==="Новый план"?"Подбери обстановку по назначению помещений.":"Локация «"+doc.name+"».")+
  (doc.levels.length>1?" Покажи только уровень «"+f.title+"».":"")+
  ($("inkMarks").checked?promptGuide(f):"");
}
function setTab(scene){
  $("pngTab").setAttribute("aria-pressed",!scene);$("sceneTab").setAttribute("aria-pressed",scene);
  $("pngPanel").hidden=scene;$("scenePanel").hidden=!scene;
}
$("pngTab").onclick=()=>setTab(false);
$("sceneTab").onclick=()=>setTab(true);
const promptDrafts=new WeakMap();
let original="",guide="";
function refreshPreview(){
  outputCanvas("plan",$("preview"));
  const prev=original,oldGuide=guide;
  original=makePrompt();guide=$("inkMarks").checked?promptGuide(layer()):"";
  let value=$("prompt").value;
  if(!prev||value===prev)value=original;
  else{
    if(!$("inkGrid").checked)value=value.replace(gridPrompt,"");
    else if(!value.includes(gridPrompt))value+="\n"+gridPrompt;
    if(oldGuide!==guide){
      if(oldGuide&&value.includes(oldGuide))value=value.replace(oldGuide,()=>guide);
      else if(guide)value+=guide;
      else if(oldGuide)value=original;
    }
  }
  $("prompt").value=value;
}
$("inkGrid").onchange=$("inkMarks").onchange=refreshPreview;
$("exportBox").addEventListener("close",()=>promptDrafts.set(layer().photo,{original,value:$("prompt").value}));
$("export").onclick=()=>{
  const f=layer();
  $("inkMarksRow").hidden=!f.marks.some(m=>m.kind!=="note")&&!f.free.size&&!f.materials.size;
  syncNoteExport();
  $("exportLevel").textContent=doc.levels.length>1?"Только «"+f.title+"» · "+(doc.active+1)+" из "+doc.levels.length:"";
  $("pngSize").textContent=dimensions();
  $("sceneInfo").textContent="Квадратная сетка · "+doc.cols+" × "+doc.rows+" · "+doc.px+" px/клетку";
  const count=doc.levels.reduce((n,l)=>n+l.marks.filter(m=>m.kind==="light"&&m.game).length,0);
  $("sceneInfo").append(document.createElement("br"),dimensions()+" · Поля 0% · Сдвиг 0, 0",document.createElement("br"),"Уровней — "+doc.levels.length+" · Источников света — "+count);
  const draft=promptDrafts.get(f.photo);
  original=makePrompt();guide=$("inkMarks").checked?promptGuide(f):"";
  $("prompt").value=draft?.original===original?draft.value:original;
  $("copy").innerHTML=icon("copy")+"Копировать";
  setTab(false);refreshPreview();$("exportBox").showModal();
};
$("copy").onclick=async()=>{
  let ok=false;
  try{await navigator.clipboard.writeText($("prompt").value);ok=true}
  catch{
    $("prompt").select();
    try{ok=document.execCommand("copy")}catch{}
  }
  $("copy").textContent=ok?"Скопировано":"Нажмите Ctrl+C";
  setTimeout(()=>$("copy").innerHTML=icon("copy")+"Копировать",2300);
};

// Merge collinear lattice segments, stopping at junctions and openings.
function runs(edges){
  const straight=[],arcs=[],counts=new Map();
  for(const e of edges.values()){
    if(e.s.length===5){arcs.push(e);continue}
    const [x,y,u,v]=e.s;
    for(const key of [x+","+y,u+","+v])counts.set(key,(counts.get(key)||0)+1);
    straight.push(e);
  }
  straight.sort((a,b)=>a.s[0]-b.s[0]||a.s[1]-b.s[1]);
  const used=new Set(),out=[];
  for(const {t,s} of straight){
    if(used.has(s.join(",")))continue;
    let [a,b,x,y]=s;
    const dx=x-a,dy=y-b;
    while(counts.get(x+","+y)===2){
      const key=[x,y,x+dx,y+dy].join(",");
      if(edges.get(key)?.t!==t)break;
      used.add(key);x+=dx;y+=dy;
    }
    out.push({t,s:[a,b,x,y]});
  }
  return [...out,...arcs];
}
function sceneData(){
  const p=doc.px,walls=[],lights=[],levels=[];
  const id=(key,i)=>key+i.toString(36).padStart(15,"0");
  let elevation=0;
  for(const [i,f] of doc.levels.entries()){
    const level=i?id("F",i):"defaultLevel0000";
    const bottom=elevation,top=+(bottom+doc.distance*f.height).toFixed(6);
    elevation=top;
    levels.push({_id:level,name:f.title,elevation:{bottom,top},background:{src:null,color:"#eeeeee"}});
    const emit=(t,v)=>{
      const c=v.map(n=>Math.round(n*p));
      if((c[0]===c[2])&&(c[1]===c[3]))return;
      const sense=t==="window"?0:20;
      walls.push({_id:id("K",walls.length),c,levels:[level],
        light:sense,sight:sense,move:20,sound:20,door:t==="door"?1:t==="secret"?2:0,ds:0,dir:0});
    };
    for(const {s,t} of runs(f.edges)){
      if(s.length===4||t==="door"||t==="secret"){emit(t,endpoints(s));continue}
      // Sagitta less than half a pixel before rounding integer coordinates.
      const parts=Math.max(1,Math.ceil((TAU/s[4])/(2*Math.acos(1-.5/(s[2]*p)))));
      for(let j=0;j<parts;j++)emit(t,[...pointAt(s,j/parts),...pointAt(s,(j+1)/parts)]);
    }
    for(const m of f.marks)if(m.kind==="light"&&m.game){
      const dim=+(m.radius*doc.distance).toFixed(6);
      lights.push({_id:id("L",lights.length),name:m.text.slice(0,100),x:Math.round((m.x+.5)*p),y:Math.round((m.y+.5)*p),
        elevation:bottom,levels:[level],config:{dim,bright:dim/2,color:m.color,alpha:.35}});
    }
  }
  return {
    name:doc.name,width:doc.cols*p,height:doc.rows*p,padding:0,shiftX:0,shiftY:0,
    initialLevel:levels[0]._id,levels,lights,
    grid:{type:1,size:p,distance:doc.distance,units:doc.units,style:"solidLines",thickness:1,alpha:.2,color:"#000000"},
    walls,_stats:{coreVersion:"14.365"}
  };
}
$("saveScene").onclick=()=>{
  const distance=$("distance").valueAsNumber,units=$("units").value.trim();
  if(!Number.isFinite(distance)||distance<.01){$("distance").focus();$("distance").reportValidity();return}
  if(!units){$("units").focus();$("units").placeholder="ft или м";return}
  doc={...doc,distance,units};remember();
  jsonFile(JSON.stringify(sceneData(),null,2),".scene.json");
  if($("notesExport").hidden)$("exportBox").close();
  else $("jumpNotes").click();
};
function updateImageUI(){
  $("hand").setAttribute("aria-pressed",hand);
  document.querySelectorAll(".tool").forEach(b=>b.setAttribute("aria-pressed",!hand&&!aligning&&b.dataset.tool===tool));
  $("compare").hidden=!!underlay;$("adjust").hidden=!underlay;
  for(const mode of ["align","pull"])$(mode).setAttribute("aria-pressed",!hand&&aligning===mode);
  if(!underlay)return;
  $("revert").disabled=!underlay.changes.length;
  const {naturalWidth:w,naturalHeight:h}=underlay.image;
  const distorted=Math.abs(w*doc.rows/(h*doc.cols)-1)>.002;
  const margins=underlay.scale+1e-6<1+2*Math.max(Math.abs(underlay.x)/doc.cols,Math.abs(underlay.y)/doc.rows);
  $("ratio").textContent=w+" × "+h+" px"+(margins?". Белые поля по краям. Увеличьте масштаб фона.":distorted?". Пропорции отличаются. Фон растянут до границ листа.":" · Пропорции совпадают");
  $("ratio").style.color=distorted||margins?"#f7c27f":"";
  $("imgScale").value=+(underlay.scale*100).toFixed(2);
}
$("compare").onclick=$("replace").onclick=()=>$("mapFile").click();
$("mapFile").onchange=async e=>{
  const f=e.target.files[0];e.target.value="";if(!f)return;
  if(!["image/png","image/jpeg","image/webp"].includes(f.type)){notify("Выберите PNG, JPEG или WebP.");return}
  const photo=layer().photo,img=new Image(),url=URL.createObjectURL(f);
  try{
    img.src=url;await img.decode();
    photo.value={image:img,scale:1,x:0,y:0,changes:[]};
    if(layer().photo!==photo)return;
    underlay=photo.value;selection=null;aligning="align";hand=false;
    opacity=.65;$("opacity").value=65;
    updateImageUI();fit();$("saveImg").scrollIntoView({block:"nearest"});
  }catch{notify("Не удалось прочитать картинку. Попробуйте PNG, JPEG или WebP.")}
  finally{URL.revokeObjectURL(url)}
};
$("detach").onclick=()=>{layer().photo.value=null;underlay=null;aligning=false;updateImageUI();render()};
for(const mode of ["align","pull"])$(mode).onclick=()=>{aligning=!hand&&aligning===mode?false:mode;hand=false;updateImageUI();render()};
$("opacity").oninput=e=>{opacity=Number(e.target.value)/100;render()};
$("imgScale").onchange=e=>{
  const scale=clamp(e.target.valueAsNumber||100,25,400)/100;
  if(underlay.scale!==scale)recordAdjustment(currentTransform());
  underlay.scale=scale;updateImageUI();render();
};
$("resetImg").onclick=()=>{
  const reset=()=>{Object.assign(underlay,{scale:1,x:0,y:0,edited:null,changes:[]});updateImageUI();render()};
  if(underlay.edited)ask("Вернуть исходный фон?","Локальные правки, сдвиг и масштаб изображения будут сброшены.","Вернуть",reset);
  else reset();
};
selectTool(tool);syncGrid();sync();
