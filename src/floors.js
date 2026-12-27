let showLower=true,addingLevel=false,selection=null,showMarkup=true,repeatMark=null;
let lastPhoto=null;
function syncLevels(){
  const f=layer();
  if(lastPhoto!==f.photo){
    lastPhoto=f.photo;underlay=f.photo.value||null;aligning=false;
    repeatMark=null;draftPoints=[];opacity=.65;$("opacity").value=65;
  }
  $("level").replaceChildren(...doc.levels.map((l,i)=>new Option(l.title,String(i))));
  $("level").value=String(doc.active);
  $("level").title=f.title;
  $("addLevel").disabled=doc.levels.length>=100;
  $("lower").hidden=!doc.active;
  $("lower").setAttribute("aria-pressed",showLower);
  $("lower").innerHTML=icon(showLower?"eye":"off");
}
function switchLevel(index){
  release();doc={...doc,active:index};hover=null;selection=null;remember();sync();
}
$("level").onchange=e=>switchLevel(+e.target.value);
$("lower").onclick=()=>{showLower=!showLower;syncLevels();render()};
function showLevelBox(add){
  addingLevel=add;
  const f=layer();
  $("levelHeading").textContent=add?"Добавить этаж":"Настройки этажа";
  $("applyLevel").textContent=add?"Добавить":"Сохранить";
  let n=doc.levels.length+1;
  while(doc.levels.some(l=>l.title==="Этаж "+n))n++;
  $("levelTitle").value=add?"Этаж "+n:f.title;
  $("levelHeight").value=f.height;
  $("duplicateRow").hidden=!add;
  $("duplicateLevel").checked=false;
  $("deleteLevel").hidden=add||doc.levels.length===1;
  $("levelNote").textContent=(add?"Новый этаж появится над текущим. ":"")+"В Foundry высота равна числу клеток, умноженному на дистанцию на клетку. Сетка общая для всех этажей.";
  $("levelBox").showModal();$("levelTitle").select();
}
$("levelTitle").oninput=()=>$("levelTitle").setCustomValidity("");
$("editLevel").onclick=()=>showLevelBox(false);
$("addLevel").onclick=()=>showLevelBox(true);
$("levelForm").onsubmit=e=>{
  e.preventDefault();
  const title=$("levelTitle").value.trim(),height=$("levelHeight").valueAsNumber;
  if(!title||doc.levels.some((l,i)=>(addingLevel||i!==doc.active)&&l.title===title)){
    $("levelTitle").setCustomValidity("Укажите уникальное название этажа");$("levelTitle").reportValidity();return;
  }
  $("levelBox").close();
  if(!addingLevel){editLayer({title,height});return}
  const levels=doc.levels.slice(),active=doc.active+1;
  // Layer data is immutable between edits. Raster backgrounds are per level and per tab.
  const source=$("duplicateLevel").checked?layer():emptyLayer();
  const marks=source.marks.map(m=>m.kind==="note"?{...m,uid:noteId()}:m);
  levels.splice(active,0,{...source,title,height,marks,photo:{}});
  showLower=true;commit({...doc,levels,active});
};
$("deleteLevel").onclick=()=>{
  $("levelBox").close();
  ask("Удалить этаж?","План «"+layer().title+"» будет удалён из проекта. Действие можно отменить.","Удалить",()=>{
    const levels=doc.levels.filter((_,i)=>i!==doc.active);
    commit({...doc,levels,active:Math.max(0,doc.active-1)});
  });
};
$("levelBox").addEventListener("close",()=>$("levelTitle").setCustomValidity(""));
$("showMarks").onclick=()=>{showMarkup=!showMarkup;syncMarkup();render()};
$("planTab").onclick=()=>selectTool("wall");
$("markTab").onclick=()=>selectTool("room");
