let editingNote;
for(const [key,label] of Object.entries(noteIcons))$("noteIcon").add(new Option(label,key));
function syncNotes(){
  const list=$("noteList");
  list.replaceChildren();
  if(tool==="note")layer().marks.forEach((m,index)=>{
    if(m.kind!=="note")return;
    const b=document.createElement("button"),name=document.createElement("span"),cell=document.createElement("small");
    b.innerHTML=icon("note");b.title=m.title;
    name.textContent=m.title;cell.textContent=(m.x+1)+", "+(m.y+1);
    b.append(name,cell);b.onclick=()=>openNote(m,index);list.append(b);
  });
  $("noteTools").hidden=!list.childElementCount;
}
function drawNote(c,x,y,p,overlap){
  const r=overlap?.245:.37;
  x=clamp(x,r+.02,doc.cols-r-.02);y=clamp(y,r+.02,doc.rows-r-.02);
  c.save();c.translate(x*p,y*p);c.scale(r*p,r*p);
  c.beginPath();c.roundRect(-1,-1,2,2,.48);
  c.fillStyle="#9e2059";c.fill();c.strokeStyle="#fff";c.lineWidth=.11;c.stroke();
  c.beginPath();c.moveTo(-.45,-.6);c.lineTo(.45,-.6);c.lineTo(.45,.6);c.lineTo(0,.33);c.lineTo(-.45,.6);
  c.closePath();c.fillStyle="#fff";c.fill();c.restore();
}
function openNote(m,index){
  editingNote={m,index};
  $("noteHeading").textContent=index<0?"Новая записка":"Изменить записку";
  $("notePosition").textContent=layer().title+" · Клетка "+(m.x+1)+", "+(m.y+1);
  $("noteTitle").value=m.title||"";$("noteBody").value=m.text||"";
  $("noteIcon").value=m.icon||"book";$("deleteNote").hidden=index<0;
  $("noteTitle").setCustomValidity("");$("noteBody").setCustomValidity("");
  $("noteBox").showModal();$("noteTitle").focus();
}
for(const field of [$("noteTitle"),$("noteBody")])field.oninput=()=>field.setCustomValidity("");
$("noteBody").onkeydown=e=>{
  if((e.ctrlKey||e.metaKey)&&e.key==="Enter"){e.preventDefault();$("applyNote").click()}
};
$("noteForm").onsubmit=e=>{
  e.preventDefault();
  const {m,index}=editingNote;
  const title=$("noteTitle").value.trim(),text=$("noteBody").value.trim();
  if(!title||!text){
    const field=$(!title?"noteTitle":"noteBody");
    field.setCustomValidity("Заполните это поле");field.reportValidity();return;
  }
  $("noteBox").close();
  placeMark({...m,uid:m.uid||noteId(),title,text,icon:$("noteIcon").value},index,false);
};
$("deleteNote").onclick=()=>{
  $("noteBox").close();
  editLayer({marks:layer().marks.filter((_,i)=>i!==editingNote.index)});
};
function syncNoteExport(){
  const n=doc.levels.reduce((n,l)=>n+l.marks.filter(m=>m.kind==="note").length,0);
  $("jumpNotes").hidden=$("notesExport").hidden=!n;
  $("noteLinkLabel").textContent="Перенести записки в журнал ("+n+") ↓";
  $("notesCount").textContent="Записки для журнала · "+n;
  $("notesScript").value="await ("+importKonturNotes.toString()+")();";
}
$("jumpNotes").onclick=()=>$("notesExport").scrollIntoView({block:"start"});
$("saveNotePlan").onclick=()=>jsonFile(encode(doc),".plan.json");
$("copyNotes").onclick=async()=>{
  let ok=false;
  try{await navigator.clipboard.writeText($("notesScript").value);ok=true}
  catch{
    $("notesScript").closest("details").open=true;
    $("notesScript").select();
    try{ok=document.execCommand("copy")}catch{}
  }
  $("copyNotes").textContent=ok?"Скопировано":"Нажмите Ctrl+C";
  setTimeout(()=>$("copyNotes").innerHTML=icon("copy")+"Макрос записок",2300);
};

// This function is copied as a standalone Foundry VTT 14 Script macro.
// It contains no project data. Read the selected local plan only when the GM runs it.
async function importKonturNotes(){
  const message=ui.notifications;
  if(!game.user.isGM)return message.warn("Импорт записок доступен ведущему.");
  const scene=canvas.scene;
  if(!scene)return message.warn("Откройте сцену из «Контура».");
  const Dialog=foundry.applications.api.DialogV2;
  const file=await Dialog.prompt({
    window:{title:"Контур · Записки для журнала"},
    content:'<label>Проект .plan.json<input name="plan" type="file" accept=".json" required></label>',
    ok:{label:"Прочитать проект",callback:(_event,button)=>button.form.elements.plan.files[0]},
    rejectClose:false
  });
  if(!file)return;
  const escape=s=>s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
  let added=0;
  try{
    const plan=JSON.parse(await file.text());
    if(plan.format!=="kontur-2"||!Array.isArray(plan.levels))return message.warn("Выберите проект .plan.json из «Контура».");
    if(scene.width!==plan.cols*plan.px||scene.height!==plan.rows*plan.px||scene.grid.size!==plan.px||scene.grid.type!==(plan.gridType??1)||scene.padding!==0)
      return message.warn("Размеры сцены или сетка не совпадают с проектом. Откройте сцену из «Контура».");
    const tasks=[],seen=new Set();
    const icons=["book","chest","trap","skull","mystery-man","castle"];
    for(const [i,floor] of plan.levels.entries()){
      const marks=floor.marks.filter(m=>m.kind==="note");
      if(!marks.length)continue;
      const id=i?"F"+i.toString(36).padStart(15,"0"):"defaultLevel0000";
      const level=scene.levels.find(l=>l.name===floor.title)||scene.levels.get(id);
      if(!level)return message.warn("В сцене отсутствует этаж проекта. Проверьте уровни.");
      for(const m of marks){
        if(typeof m.uid!=="string"||!/^[a-f0-9]{24}$/.test(m.uid)||seen.has(m.uid)||
          !Number.isInteger(m.x)||!Number.isInteger(m.y)||m.x<0||m.y<0||m.x>=plan.cols||m.y>=plan.rows||
          typeof m.title!=="string"||!m.title.trim()||m.title.length>120||
          typeof m.text!=="string"||!m.text.trim()||m.text.length>20000||!icons.includes(m.icon))
          return message.warn("Проверьте данные записок в проекте.");
        seen.add(m.uid);
        const key=scene.id+"-"+m.uid;
        if(!scene.notes.some(n=>n.flags.world?.konturNote===key))tasks.push({m,level,key});
      }
    }
    if(!tasks.length)return message.info(seen.size?"Все записки уже на сцене.":"В файле нет записок.");
    const accepted=await Dialog.confirm({
      window:{title:"Контур · Импорт записок"},
      content:"<p>Проект «"+escape(plan.name)+"» → сцена «"+escape(scene.name)+"».</p><p>Добавить записок — "+tasks.length+
        ". Новые записи журнала будут доступны ведущему. Существующие записи останутся без изменений.</p>",
      rejectClose:false
    });
    if(!accepted||canvas.scene?.id!==scene.id)return;
    for(const {m,level,key} of tasks){
      if(scene.notes.some(n=>n.flags.world?.konturNote===key))continue;
      const flags={world:{konturNote:key}};
      let entry=game.journal.find(e=>e.flags.world?.konturNote===key);
      if(!entry){
        const content="<p>"+escape(m.text).replace(/\r?\n/g,"<br>")+"</p>";
        entry=await foundry.documents.JournalEntry.create({
          name:m.title,ownership:{default:0},flags,
          pages:[{name:m.title,type:"text",text:{format:1,content}}]
        },{renderSheet:false});
      }
      const page=entry?.pages.contents[0];
      if(!page)throw Error("Не удалось создать страницу журнала.");
      await scene.createEmbeddedDocuments("Note",[{
        entryId:entry.id,pageId:page.id,levels:[level.id],elevation:level.elevation.bottom,
        x:Math.round((m.x+.5)*plan.px),y:Math.round((m.y+.5)*plan.px),
        texture:{src:"icons/svg/"+m.icon+".svg"},iconSize:Math.max(32,Math.round(plan.px*.45)),
        global:false,flags
      }]);
      added++;
    }
    message.info("Контур · Добавлено записок — "+added+". Откройте слой записок и дважды щёлкните по значку.");
  }catch(err){
    console.error("Контур",err);
    message.error("Импорт прерван. Добавлено записок — "+added+". Проверьте файл и повторите запуск.");
  }
}
