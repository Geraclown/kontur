function filename(suffix,index=doc.active){
  const tag=doc.levels.length>1&&suffix.endsWith(".png")?"-"+(index+1)+"-"+doc.levels[index].title:"";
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
    const index=kind==="map"?doc.active:exportIndex;
    const canvas=outputCanvas(kind,null,doc.levels[index]);b.disabled=true;
    const size=dimensions(),suffix=kind==="map"?".map.png":$("inkGrid").checked?".grid.png":".plan.png";
    const basename=filename(suffix,index);
    canvas.toBlob(blob=>{
      b.disabled=false;
      if(!blob){notify("Не удалось сохранить PNG. Уменьшите размер клетки.");return}
      download(blob,suffix,basename);
      $("exportBox").close();notify("PNG · "+size);
    },"image/png");
  }catch(err){b.disabled=false;$("exportBox").close();notify(err.message)}
}
function endPacking(){
  packing=null;
  $("pngPanel").inert=false;$("sceneTab").disabled=false;
  setSaveLabel();
}
async function saveFloors(){
  if(packing)return;
  const zip=zipStore(),prompt=$("prompt").value;
  packing=zip;
  $("pngPanel").inert=true;$("sceneTab").disabled=true;
  $("exportError").hidden=true;
  try{
    for(const [i,f] of doc.levels.entries()){
      if(packing!==zip)return;
      $("savePng").textContent="Подготовка PNG · "+(i+1)+" из "+doc.levels.length;
      const canvas=outputCanvas("plan",null,f);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
      canvas.width=canvas.height=1;
      if(!blob)throw Error("Не удалось создать PNG. Уменьшите размер клетки.");
      if(packing!==zip)return;
      await zip.add(floorFilename(i),blob);
    }
    await zip.add("prompt.txt",new Blob([prompt],{type:"text/plain;charset=utf-8"}));
    if(packing!==zip)return;
    download(zip.finish(),".plans.zip");
    $("exportBox").close();notify("ZIP · "+doc.levels.length+" PNG и общий промпт");
  }catch(err){
    if(packing===zip){$("exportError").textContent=err.message;$("exportError").hidden=false}
  }finally{if(packing===zip)endPacking()}
}
$("savePng").onclick=()=>allFloors()?saveFloors():saveCanvas("plan");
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
    if(m.kind==="prop"){
      const area=isTerrain(m)?"ландшафтный объект, оливковый контур":"оранжевая область";
      if(m.freehand){
        const contour=isTerrain(m)?area:"оранжевый пунктир";
        const surface=m.coating&&m.coating!=="base"?" Материал — "+materialFor(m.coating).name+".":"";
        lines.push(markCode(m)+" · "+contour+", объект произвольной формы — "+m.text+"."+surface+" Сохрани форму, размер и положение по нарисованному контуру, включая изгибы и выемки.");
      }else if(m.points){
        const pixels=propOutline(m).map(([x,y])=>"("+x*doc.px+", "+y*doc.px+")").join(" → ");
        lines.push(markCode(m)+" · "+area+", многоугольник — "+m.text+". Вершины по порядку в пикселях от левого верхнего угла изображения (X вправо, Y вниз) — "+pixels+". Сохрани точный силуэт и все выемки. Оставь пространство за контуром свободным от этого объекта.");
      }else lines.push(markCode(m)+" · "+area+", "+(m.oval?"овал":"прямоугольник")+" "+m.w+" × "+m.h+" кл., верхний левый угол "+pos(m)+" — "+m.text+". В пределах указанной области.");
    }
    if(m.kind==="light")lines.push(markCode(m)+" · жёлтый значок в клетке "+pos(m)+" — "+m.text+". Оттенок света "+m.color+", радиус около "+m.radius+" кл. Сохрани проходимость пола.");
  }
  if(f.marks.some(isTerrain))lines.push("Покажи ландшафтные объекты целиком строго сверху, сохрани их верхнее покрытие и внешний силуэт по оливковому контуру. Правило снятых крыш на них не распространяется. Убери оливковую разметку, не добавляй по краям объекта стену или ограду.");
  const coatings=f.marks.map(m=>m.coating).filter(id=>id&&id!=="base");
  if(f.materials.size||f.ink.length||coatings.length){
    lines.push("Покрытия пола и земли по цвету заливки. Передай фактуру и естественный цвет материала.");
    if(f.ink.length)lines.push("Сохрани плавные очертания нарисованных от руки участков, включая береговые линии. Не выравнивай их по клеткам.");
    for(const key of new Set([...f.materials.values(),...f.ink.map(area=>area.material),...coatings])){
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
let exportIndex=0,packing=null;
const allFloors=()=>exportIndex===null;
const pngSuffix=()=>$("inkGrid").checked?".grid.png":".plan.png";
function floorFilename(i){
  const number=String(i+1).padStart(Math.max(2,String(doc.levels.length).length),"0");
  return number+"-"+doc.levels[i].title.replace(/[<>:"/\\|?*\x00-\x1f]/g,"_").trim()+pngSuffix();
}
function locationDescription(){
  const custom=$("commonDescription").value.trim();
  if(custom)return "Общее описание локации\n"+custom;
  return doc.name==="Северный форт"?"Средневековая крепость из серого камня, трава и грунт снаружи.":
    doc.name==="Новый план"?"Подбери обстановку по назначению помещений.":"Локация «"+doc.name+"».";
}
function drawingInstructions(){
  const intro=allFloors()?
    "Создай комплект игровых карт одной локации. Всего этажей — "+doc.levels.length+". Каждый приложенный PNG задаёт план одного этажа. Выдай по одному отдельному изображению на каждый этаж в порядке файлов. Не объединяй этажи на одном изображении, не накладывай их друг на друга. Сохрани единые масштаб, палитру, материалы и стиль. Совмести лестницы и переходы по координатам на планах. Номера комнат и обозначения действуют только в пределах своего этажа.":
    "Создай игровую карту для виртуального стола по приложенному чертежу."+(doc.levels.length>1?" Покажи только уровень «"+doc.levels[exportIndex].title+"».":"");
  return intro+"\n\nСтрогая ортографическая проекция, камера точно вертикально вниз, 90° к плоскости пола. Крыши сняты. Видны горизонтальные срезы стен. Исключи перспективу, наклон, изометрию, фасады и видимые боковые плоскости стен.\n\n"+
  "Сохрани весь кадр, поля и пропорции "+doc.cols+":"+doc.rows+" ("+dimensions()+"). Вспомогательная квадратная сетка чертежа "+doc.cols+" × "+doc.rows+" клеток, шаг "+doc.px+" px. Начало в левом верхнем углу. Чёрные линии задают оси стен, зелёные — дверные проёмы, фиолетовые — окна. "+($("inkGrid").checked?gridPrompt:"")+
  "Сохрани точные положения, длины и толщину стен, наклон диагоналей, форму кругов и полукругов, ширину проходов и все проёмы. Не достраивай дуги до полных окружностей. Не добавляй комнаты и не сдвигай их. Не обрезай края.\n\n"+
  "Сделай переходы между материалами плавными и естественными. На открытой местности постепенно смешивай текстуры в узкой полосе вдоль границы, без резких ступенек по клеткам. Сохрани форму и расположение участков, чёткие края стен, порогов и настилов.\n\n"+
  "Цвета чертежа служат только для указания типа объекта. Полностью убери их с готовой карты. На месте каждого зелёного отрезка изобрази дверь из подходящего для локации материала. На месте каждого фиолетового отрезка изобрази окно с обычным бесцветным стеклом в тонкой раме. Без зелёной краски на дверях и фиолетовых стёкол. Не рисуй сетку, подписи, легенду, рамку, персонажей или жетоны. Декор не должен перекрывать двери и проходы.";
}
function floorInstructions(){
  const guide=f=>$("inkMarks").checked?promptGuide(f):"";
  if(!allFloors())return guide(doc.levels[exportIndex]);
  return doc.levels.map((f,i)=>"\n\n"+(i+1)+". «"+f.title+"» · "+floorFilename(i)+guide(f)).join("");
}
function setTab(scene){
  $("pngTab").setAttribute("aria-pressed",!scene);$("sceneTab").setAttribute("aria-pressed",scene);
  $("pngPanel").hidden=scene;$("scenePanel").hidden=!scene;
  if(scene)renderScenePreview();
}
$("pngTab").onclick=()=>setTab(false);
$("sceneTab").onclick=()=>setTab(true);

// Keep manual edits separate for the combined prompt and each individual floor.
const promptDrafts=new WeakMap(),combinedDrafts=new WeakMap();
let currentDraft;
function rememberDraft(){
  if(currentDraft)currentDraft.value=$("prompt").value;
}
function refreshPrompt(){
  rememberDraft();
  const drafts=allFloors()?combinedDrafts:promptDrafts;
  const key=doc.levels[exportIndex??0].photo;
  const previous=drafts.get(key);
  const parts=[drawingInstructions(),"\n\n"+locationDescription(),floorInstructions()];
  const generated=parts.join("");
  let value=generated;
  if(previous&&previous.value!==previous.generated){
    value=previous.value;
    // Replace complete auto-generated sections, retaining user additions.
    for(let i=0;i<parts.length;i++){
      const old=previous.parts[i],next=parts[i];
      if(old===next)continue;
      if(old&&value.includes(old))value=value.replace(old,()=>next);
      else if(!old)value+=next;
      else if(i===0&&old.replace(gridPrompt,"")===next.replace(gridPrompt,"")){
        if(!next.includes(gridPrompt))value=value.replace(gridPrompt,"");
        else if(!value.includes(gridPrompt))value+="\n"+gridPrompt;
      }else{value=generated;break}
    }
  }
  currentDraft={generated,value,parts};drafts.set(key,currentDraft);
  if($("prompt").value!==value)$("prompt").value=value;
  $("copy").innerHTML=icon("copy")+"Копировать";
}
function renderExportPreviews(){
  const gallery=$("floorPreviews");
  $("singlePreview").hidden=allFloors();gallery.hidden=!allFloors();
  gallery.replaceChildren();
  if(!allFloors()){
    outputCanvas("plan",$("preview"),doc.levels[exportIndex]);return;
  }
  for(const [i,f] of doc.levels.entries()){
    const b=document.createElement("button"),c=document.createElement("canvas"),label=document.createElement("span");
    outputCanvas("plan",c,f,true);
    label.textContent=(i+1)+" · "+f.title;b.title="Только «"+f.title+"»";
    b.append(c,label);b.onclick=()=>chooseFloors(i);gallery.append(b);
  }
}
function setSaveLabel(){
  $("savePng").innerHTML=icon("download")+(allFloors()?"Скачать ZIP · "+doc.levels.length+" PNG и промпт":"Скачать PNG");
}
function chooseFloors(index){
  exportIndex=index;
  $("exportScope").value=index===null?"all":String(index);
  $("exportError").hidden=true;
  const floors=allFloors()?doc.levels:[doc.levels[index]];
  $("inkMarksRow").hidden=!floors.some(f=>f.marks.some(m=>m.kind!=="note")||f.free.size||f.materials.size||f.ink.length);
  $("pngSize").textContent=(allFloors()?"Каждый PNG · ":"")+dimensions();
  $("promptLabel").textContent=allFloors()?"Общий промпт":"Промпт для генерации";
  $("exportTip").textContent=allFloors()?"Распакуйте ZIP и приложите все PNG по порядку к тексту из prompt.txt. Для экспорта одного этажа нажмите на его план.":"Приложите PNG к промпту. После генерации проверьте расположение стен через «Сверить с картой».";
  if(floors.some(f=>hasInvisible(f.edges)))$("exportTip").append(" Невидимые стены попадут в сцену Foundry, но не в PNG.");
  setSaveLabel();renderExportPreviews();refreshPrompt();
}
$("exportScope").onchange=e=>chooseFloors(e.target.value==="all"?null:Number(e.target.value));
$("inkGrid").onchange=$("inkMarks").onchange=()=>{renderExportPreviews();refreshPrompt()};
function saveDescription(){
  const description=$("commonDescription").value;
  if(description!==doc.description)commit({...doc,description});
}
$("commonDescription").oninput=refreshPrompt;
$("commonDescription").onchange=saveDescription;
$("exportBox").addEventListener("close",()=>{
  rememberDraft();currentDraft=null;
  saveDescription();endPacking();
});
$("export").onclick=()=>{
  syncNoteExport();
  $("exportLevel").hidden=doc.levels.length===1;
  $("exportScope").replaceChildren(new Option("Все этажи ("+doc.levels.length+")","all"),
    ...doc.levels.map((l,i)=>new Option((i+1)+" · "+l.title,String(i))));
  $("commonDescription").value=doc.description;
  setTab(false);chooseFloors(doc.levels.length>1?null:0);
  $("exportBox").showModal();$("exportBox").scrollTop=0;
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
function emitTerrainWalls(f,emit){
  const straight=new Map();
  for(const m of f.marks){
    if(!isTerrain(m))continue;
    if(m.points&&!m.freehand){
      const points=propOutline(m);
      points.forEach((v,i)=>paint(straight,line(...v,...points[(i+1)%points.length]),"terrain"));
    }else if(m.oval||m.freehand){
      const points=propOutline(m);
      points.forEach((v,i)=>emit("terrain",[...v,...points[(i+1)%points.length]]));
    }else{
      // Shared rectangle sides need one wall. Keep hand-drawn walls and openings intact.
      const {x,y,w,h}=m;
      paint(straight,box(x,y,x+w,y+h),"terrain");
    }
  }
  for(const key of straight.keys())if(f.edges.has(key))straight.delete(key);
  for(const {s} of runs(straight))emit("terrain",s);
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
      // Foundry 14: NONE (0), LIMITED (10), NORMAL (20). Windows still stop sound.
      const sense=t==="invisible"?0:t==="terrain"?10:20;
      const visual=t==="window"?0:sense;
      walls.push({_id:id("K",walls.length),c,levels:[level],
        light:visual,sight:visual,move:20,sound:sense,door:t==="door"?1:t==="secret"?2:0,ds:0,dir:0});
    };
    for(const {s,t} of runs(f.edges)){
      if(s.length===4||t==="door"||t==="secret"){emit(t,endpoints(s));continue}
      // Sagitta less than half a pixel before rounding integer coordinates.
      const parts=Math.max(1,Math.ceil((TAU/s[4])/(2*Math.acos(1-.5/(s[2]*p)))));
      for(let j=0;j<parts;j++)emit(t,[...pointAt(s,j/parts),...pointAt(s,(j+1)/parts)]);
    }
    emitTerrainWalls(f,emit);
    for(const m of f.marks)if(m.kind==="light"&&m.game){
      const dim=+(m.radius*doc.distance).toFixed(6);
      lights.push({_id:id("L",lights.length),name:m.text.slice(0,100),x:Math.round((m.x+.5)*p),y:Math.round((m.y+.5)*p),
        elevation:bottom,levels:[level],config:{dim,bright:dim/2,color:m.color,alpha:.35}});
    }
  }
  return {
    name:doc.name,width:doc.cols*p,height:doc.rows*p,padding:0,shiftX:0,shiftY:0,
    initialLevel:levels[0]._id,levels,lights,
    grid:{type:doc.gridType,size:p,distance:doc.distance,units:doc.units,style:"solidLines",thickness:1,alpha:.2,color:"#000000"},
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
