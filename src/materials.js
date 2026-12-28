// Painted cells store only an ID. The definition is shared by all levels of a project.
let material="stone",editingMaterial=null,shownMaterials=null;
function materialButton(key,{name,color,description}){
  const b=document.createElement("button");
  b.dataset.material=key;b.title=description?name+" — "+description:name;
  const swatch=document.createElement("span"),label=document.createElement("span");
  swatch.className="swatch";swatch.style.backgroundColor=color;
  label.textContent=name;b.append(swatch,label);
  b.onclick=()=>{material=key;syncMaterials()};
  return b;
}
const gravelColor=palette.gravel.color;
for(const [id,m] of Object.entries(palette))$("addMaterial").before(materialButton(id,m));
function syncMaterials(){
  const entries=doc.customMaterials;
  if(!materialFor(material))material="stone";
  if(shownMaterials!==entries){
    shownMaterials=entries;
    // Keep the user's original colours when opening a plan from before gravel.
    const used=new Set([...fixedMaterialColors,...Object.values(entries).map(m=>m.color)]);
    let color=gravelColor;
    for(let i=0;used.has(color);i++)color="#"+((0x847868+i*0x113355)&0xffffff).toString(16).padStart(6,"0");
    palette.gravel.color=color;
    $("materials").querySelector('[data-material="gravel"] .swatch').style.backgroundColor=color;
    const list=$("customMaterials");
    list.replaceChildren();
    for(const [id,m] of Object.entries(entries)){
      const row=document.createElement("div"),edit=document.createElement("button");
      row.className="row";
      edit.className="icon";edit.innerHTML=icon("pencil");
      edit.title="Изменить материал «"+m.name+"»";
      edit.setAttribute("aria-label",edit.title);
      edit.onclick=()=>openMaterial(id);
      row.append(materialButton(id,m),edit);list.append(row);
    }
  }
  for(const b of $("materialTools").querySelectorAll("[data-material]"))
    b.setAttribute("aria-pressed",b.dataset.material===material);
}
function hexColor(){
  const code=$("materialHex").value.trim().toLowerCase();
  return /^#?[0-9a-f]{6}$/.test(code)?"#"+code.replace(/^#/,""):null;
}
function checkMaterialColor(){
  const color=hexColor(),note=$("colorFeedback");
  const conflict=Object.entries({...palette,...doc.customMaterials}).find(([id,m])=>id!==editingMaterial&&m.color===color);
  const error=!color?"Введите шесть цифр или букв от A до F.":conflict?"Этот цвет уже у материала «"+conflict[1].name+"». Выберите другой.":"";
  if(color)$("materialColor").value=color;
  const reserved=["#ffffff",...Object.values(colors)].includes(color);
  note.textContent=error||(reserved?"Этот цвет совпадает с фоном или линиями плана. Для наглядности лучше выбрать другой.":"Заливка обозначает материал на плане. Реальный цвет и фактуру укажите в описании.");
  note.classList.toggle("warning",!!error||reserved);
  $("materialHex").setCustomValidity(error);
  for(const b of $("materialSuggestions").children)b.setAttribute("aria-pressed",b.dataset.color===color);
}
function setMaterialColor(color){
  $("materialHex").value=color.toUpperCase();
  checkMaterialColor();
}
function openMaterial(id=null){
  editingMaterial=id;
  const source=doc.customMaterials[id];
  $("materialHeading").textContent=source?"Изменить материал":"Свой материал";
  $("applyMaterial").textContent=source?"Сохранить":"Создать";
  $("deleteMaterial").hidden=!source;
  $("materialName").value=source?.name||"";$("materialName").setCustomValidity("");
  $("materialDescription").value=source?.description||"";
  $("materialScope").textContent=source?"Изменения затронут все области с этим материалом на всех этажах.":"Материал сохранится в проекте и будет доступен на всех этажах.";
  const used=new Set(Object.entries({...palette,...doc.customMaterials}).filter(([key])=>key!==id).map(([,m])=>m.color));
  const options=$("materialSuggestions");
  options.replaceChildren();
  const choices=["#49baa3","#f19755","#bd93fa","#8093ad","#db6e9c","#b7cf4b","#82614f","#69aff3","#f2cbad","#ed7166"].filter(c=>!used.has(c));
  // Provide an unused default even after the predefined swatches have all been used.
  for(let n=0;choices.length<5;n++){
    const candidate="#"+((0xa358de+0x45771d*n)&0xffffff).toString(16).padStart(6,"0");
    if(!used.has(candidate)&&!choices.includes(candidate))choices.push(candidate);
  }
  for(const color of choices.slice(0,5)){
    const b=document.createElement("button");b.type="button";b.dataset.color=color;
    b.style.backgroundColor=color;b.title=color.toUpperCase();b.setAttribute("aria-label","Выбрать "+b.title);
    b.onclick=()=>setMaterialColor(color);options.append(b);
  }
  setMaterialColor(source?.color||options.firstChild.dataset.color);
  $("materialBox").showModal();$("materialName").select();
}
$("materialHex").oninput=checkMaterialColor;
$("materialColor").oninput=e=>setMaterialColor(e.target.value);
$("materialName").oninput=()=>$("materialName").setCustomValidity("");
$("addMaterial").onclick=()=>openMaterial();
$("materialForm").onsubmit=e=>{
  e.preventDefault();
  const name=$("materialName").value.trim(),color=hexColor(),description=$("materialDescription").value.trim();
  if(!name){
    $("materialName").setCustomValidity("Введите название материала.");$("materialName").reportValidity();return;
  }
  let n=1;
  while(Object.hasOwn(doc.customMaterials,"custom"+n))n++;
  material=editingMaterial||"custom"+n;
  $("materialBox").close();
  showMarkup=true;
  commit({...doc,customMaterials:{...doc.customMaterials,[material]:{name,color,description}}});
  $("customMaterials").querySelector('[data-material="'+material+'"]').scrollIntoView({block:"nearest"});
};
$("deleteMaterial").onclick=()=>{
  const id=editingMaterial,m=doc.customMaterials[id];
  const used=doc.levels.some(l=>[...l.materials.values()].includes(id)||l.ink.some(area=>area.material===id)||l.marks.some(m=>m.coating===id));
  const detail=used?"Заливка этого материала исчезнет на всех этажах, остальная разметка сохранится.":"На плане этот материал не используется.";
  $("materialBox").close();
  ask("Удалить материал «"+m.name+"»?",detail+" Действие можно отменить.","Удалить",()=>{
    const customMaterials={...doc.customMaterials};delete customMaterials[id];
    const levels=doc.levels.map(l=>{
      const materials=new Map(l.materials);
      for(const [k,value] of materials)if(value===id)materials.delete(k);
      const marks=l.marks.map(m=>m.coating===id?{...m,coating:""}:m);
      return {...l,materials,marks,ink:l.ink.filter(area=>area.material!==id)};
    });
    commit({...doc,levels,customMaterials});
  });
};
