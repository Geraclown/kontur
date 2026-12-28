// A shortcut belongs to the browser profile, independent of the current plan.
const shortcutStore="kontur-shortcuts-v1";
const defaultKeys={
  wall:"1",invisible:"0",door:"2",window:"3",secret:"7",rect:"4",round:"5",semi:"9",select:"8",erase:"6",
  room:"N",prop:"P",free:"B",surface:"M",light:"L",note:"J",ink:"D",rub:"E",
  fit:"F",toggleGrid:"G",showHex:"H"
};
const viewActions={fit:"Вписать в окно",toggleGrid:"Показать или скрыть сетку",showHex:"Квадраты и гексы"};
const shortcutIds=Object.keys(defaultKeys);
const shortcutAction=(keys,key)=>shortcutIds.find(id=>keys[id]===key);
// Use physical keys, so the same bindings work on Russian and English layouts.
function shortcutKey(code){
  return /^(Key[A-Z]|Digit[0-9])$/.test(code)?code.at(-1):null;
}
function readShortcuts(){
  try{
    const saved=JSON.parse(localStorage.getItem(shortcutStore));
    // Older profiles may already have D assigned to a different tool.
    if(saved&&saved.ink===undefined&&Object.values(saved).includes(defaultKeys.ink)){
      saved.ink=[..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].find(k=>!Object.values(saved).includes(k));
    }
    const keys={...defaultKeys},used=new Set();
    for(const id of shortcutIds){
      const key=saved?.[id]??defaultKeys[id];
      if(typeof key!=="string"||!/^[A-Z0-9]$/.test(key)||used.has(key))return {...defaultKeys};
      keys[id]=key;used.add(key);
    }
    return keys;
  }catch{}
  return {...defaultKeys};
}
let shortcuts=readShortcuts(),keyDraft,editingKey;
const keyNames={...viewActions,erase:"Ластик чертежа",rub:"Ластик разметки"};
const keyRows=new Map();
for(const button of document.querySelectorAll(".tool")){
  const id=button.dataset.tool;
  keyNames[id]??=button.getAttribute("aria-label");
}
function syncShortcuts(){
  for(const id of shortcutIds){
    const button=viewActions[id]?$(id):document.querySelector('[data-tool="'+id+'"]');
    const key=shortcuts[id];
    button.title=keyNames[id]+" ("+key+")";
    button.setAttribute("aria-keyshortcuts",key);
    if(!viewActions[id])button.querySelector("kbd").textContent=key;
  }
  for(const el of document.querySelectorAll("[data-key]"))el.textContent=shortcuts[el.dataset.key];
}
function showKeyDraft(active,message){
  editingKey=active;
  for(const [id,row] of keyRows){
    row.setAttribute("aria-pressed",id===active);
    row.classList.toggle("changed",keyDraft[id]!==shortcuts[id]);
    row.querySelector("kbd").textContent=keyDraft[id];
  }
  $("keyHint").textContent=active?"Нажмите букву или цифру для «"+keyNames[active]+"»":message;
  $("saveKeys").disabled=shortcutIds.every(id=>keyDraft[id]===shortcuts[id]);
  $("resetKeys").disabled=shortcutIds.every(id=>keyDraft[id]===defaultKeys[id]);
}
function openShortcuts(id=null){
  keyDraft={...shortcuts};
  showKeyDraft(id,"Выберите действие и нажмите букву A–Z или цифру 0–9.");
  $("keyBox").showModal();
  $("keyLists").scrollTop=0;
  if(id)keyRows.get(id).focus();
}
for(const [group,ids] of [["planKeys",architecture],["markKeys",planning],["viewKeys",Object.keys(viewActions)]]){
  for(const id of ids){
    const row=document.createElement("button");
    row.dataset.action=id;
    row.innerHTML=icon(({toggleGrid:"eye",showHex:"grid"})[id]||id)+'<span class="grow"></span><kbd></kbd>';
    row.querySelector("span").textContent=keyNames[id];
    row.onclick=()=>showKeyDraft(id);
    $(group).append(row);keyRows.set(id,row);
  }
}
$("editKeys").onclick=()=>openShortcuts();
$("keyBox").onkeydown=e=>{
  if(!editingKey||e.repeat||e.isComposing||["Escape","Tab","Enter","Space","NumpadEnter"].includes(e.code))return;
  const key=shortcutKey(e.code);
  if(!key||e.ctrlKey||e.altKey||e.metaKey||e.shiftKey){
    if(key)e.preventDefault();
    $("keyHint").textContent="Нажмите одну букву A–Z или цифру 0–9 без Ctrl, Alt и Shift.";
    return;
  }
  e.preventDefault();
  const id=editingKey,old=keyDraft[id],other=shortcutAction(keyDraft,key);
  if(old===key){$("keyHint").textContent="Эта клавиша уже назначена. Нажмите другую.";return}
  if(other)keyDraft[other]=old;
  keyDraft[id]=key;
  const change="«"+keyNames[id]+"» получит "+key;
  showKeyDraft(null,other?change+", а «"+keyNames[other]+"» — "+old+".":change+".");
  if(!$("saveKeys").disabled)$("saveKeys").focus();
};
$("resetKeys").onclick=()=>{
  keyDraft={...defaultKeys};
  showKeyDraft(null,"Выбраны стандартные клавиши.");
};
$("saveKeys").onclick=()=>{
  shortcuts=keyDraft;
  syncShortcuts();$("keyBox").close();
  try{
    localStorage.setItem(shortcutStore,JSON.stringify(shortcuts));
    notify("Горячие клавиши сохранены");
  }catch{notify("Не удалось сохранить настройки. Клавиши изменены до перезагрузки страницы.")}
};
syncShortcuts();
