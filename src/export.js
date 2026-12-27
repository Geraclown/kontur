function filename(suffix){
  return (doc.name.replace(/[<>:"/\\|?*\x00-\x1f]/g,"_").trim().slice(0,64)||"Карта")+"-"+doc.cols+"x"+doc.rows+"-"+doc.px+"px"+suffix;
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
    if(f.size>12000000)throw Error("size");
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
function makePrompt(){
  return "Создай игровую карту для виртуального стола по приложенному чертежу. Строгая ортографическая проекция, камера точно вертикально вниз, 90° к плоскости пола. Крыши сняты. Видны горизонтальные срезы стен. Исключи перспективу, наклон, изометрию, фасады и видимые боковые плоскости стен.\n\n"+
  "Сохрани весь кадр, поля и пропорции "+doc.cols+":"+doc.rows+" ("+dimensions()+"). Сетка "+doc.cols+" × "+doc.rows+" клеток, шаг "+doc.px+" px. Начало в левом верхнем углу. Чёрные линии задают оси стен, зелёные — дверные проёмы, фиолетовые — окна. "+($("inkGrid").checked?"Тонкие линии сетки служат только для привязки. ":"")+
  "Сохрани точные положения, длины и толщину стен, форму кругов, ширину проходов и все проёмы. Не добавляй комнаты и не сдвигай их. Не обрезай края.\n\n"+
  "Цвета чертежа служат только для указания типа объекта. Полностью убери их с готовой карты. На месте каждого зелёного отрезка изобрази дверь из натурального коричневого дерева с железными петлями. На месте каждого фиолетового отрезка изобрази окно с обычным бесцветным стеклом в тонкой раме. Без зелёной краски на дверях, фиолетовых стёкол, цветной подсветки и магического свечения. Не рисуй сетку, подписи, легенду, рамку, персонажей или жетоны. Декор не должен перекрывать двери и проходы.\n\n"+
  "Оформление — средневековая крепость из серого камня, тёплый свет факелов, потёртые плиты пола, трава и грунт снаружи.";
}
function setTab(scene){
  $("pngTab").setAttribute("aria-pressed",!scene);$("sceneTab").setAttribute("aria-pressed",scene);
  $("pngPanel").hidden=scene;$("scenePanel").hidden=!scene;
}
$("pngTab").onclick=()=>setTab(false);
$("sceneTab").onclick=()=>setTab(true);
let defaultText="";
function refreshPreview(){
  outputCanvas("plan",$("preview"));
  const old=defaultText;
  defaultText=makePrompt();
  if(!old||$("prompt").value===old)$("prompt").value=defaultText;
  else{
    const key="Тонкие линии сетки служат только для привязки. ";
    if(!$("inkGrid").checked)$("prompt").value=$("prompt").value.replace(key,"");
    else if(!$("prompt").value.includes(key))$("prompt").value+="\n"+key;
  }
}
$("inkGrid").onchange=refreshPreview;
$("export").onclick=()=>{
  $("pngSize").textContent=dimensions();
  $("sceneInfo").textContent="Квадратная сетка · "+doc.cols+" × "+doc.rows+" · "+doc.px+" px/клетку";
  $("sceneInfo").append(document.createElement("br"),dimensions()+" · Поля 0% · Сдвиг 0, 0");
  if(defaultText&&defaultText.replace("Тонкие линии сетки служат только для привязки. ","")!==makePrompt().replace("Тонкие линии сетки служат только для привязки. ",""))defaultText="";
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
  const level="defaultLevel0000",p=doc.px,walls=[];
  const emit=(t,v)=>{
    const c=v.map(n=>Math.round(n*p));
    if((c[0]===c[2])&&(c[1]===c[3]))return;
    const sense=t==="window"?0:20;
    walls.push({_id:"K"+walls.length.toString(36).padStart(15,"0"),c,levels:[level],
      light:sense,sight:sense,move:20,sound:20,door:t==="door"?1:0,ds:0,dir:0});
  };
  for(const {s,t} of runs(doc.edges)){
    if(s.length===4||t==="door"){emit(t,endpoints(s));continue}
    // Sagitta less than half a pixel before rounding integer coordinates.
    const parts=Math.max(1,Math.ceil((TAU/s[4])/(2*Math.acos(1-.5/(s[2]*p)))));
    for(let i=0;i<parts;i++)emit(t,[...pointAt(s,i/parts),...pointAt(s,(i+1)/parts)]);
  }
  return {
    name:doc.name,width:doc.cols*p,height:doc.rows*p,padding:0,shiftX:0,shiftY:0,
    initialLevel:level,levels:[{_id:level,name:"Основной уровень",background:{src:null,color:"#eeeeee"}}],
    grid:{type:1,size:p,distance:doc.distance,units:doc.units,style:"solidLines",thickness:1,alpha:.2,color:"#000000"},
    walls,_stats:{coreVersion:"14.365"}
  };
}
$("saveScene").onclick=()=>{
  const distance=$("distance").valueAsNumber,units=$("units").value.trim();
  if(!Number.isFinite(distance)||distance<.01){$("distance").focus();$("distance").reportValidity();return}
  if(!units){$("units").focus();$("units").placeholder="ft или м";return}
  doc={...doc,distance,units};remember();
  jsonFile(JSON.stringify(sceneData(),null,2),".scene.json");$("exportBox").close();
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
  const img=new Image(),url=URL.createObjectURL(f);
  try{
    img.src=url;await img.decode();
    underlay={image:img,scale:1,x:0,y:0,changes:[]};aligning="align";hand=false;
    opacity=.65;$("opacity").value=65;
    updateImageUI();fit();$("saveImg").scrollIntoView({block:"nearest"});
  }catch{notify("Не удалось прочитать картинку. Попробуйте PNG, JPEG или WebP.")}
  finally{URL.revokeObjectURL(url)}
};
$("detach").onclick=()=>{underlay=null;aligning=false;updateImageUI();render()};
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
