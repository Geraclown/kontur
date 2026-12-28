"use strict";
const $=id=>document.getElementById(id);
const clamp=(n,a,b)=>Math.max(a,Math.min(n,b));
const TAU=Math.PI*2;
const colors={wall:"#000000",invisible:"#0087c6",door:"#00b95a",window:"#9041ed",secret:"#e44169"};
const toolData=[
  ["wall","Стена","Соедините любые два узла сетки · Shift для направлений через 45°"],
  ["door","Дверь","Щёлкните по стене или протяните вдоль неё"],
  ["window","Окно","Щёлкните по стене или протяните вдоль неё"],
  ["rect","Комната","Потяните от одного угла комнаты к другому"],
  ["round","Круглая","Потяните от угла до угла квадрата вокруг комнаты"],
  ["erase","Ластик","Щёлкните по участку или проведите вдоль стены"],
  ["secret","Тайная дверь","Поставьте дверь на стену · На PNG она скрыта"],
  ["select","Выделить","Щёлкните в комнате или обведите область · Тяните за углы для изменения размера"],
  ["semi","Полукруглая","Протяните прямую стену и сместите курсор в сторону дуги · Shift отражает дугу"],
  ["invisible","Невидимая стена","Соедините узлы или щёлкните по стене · Блокирует только движение в Foundry · На PNG не видна"],
  ["room","Номер комнаты","Щёлкните внутри помещения · Повторите номер для одинаковых комнат"],
  ["prop","Объект","Протяните область в клетках и опишите объект"],
  ["free","Свободно","Красьте клетки без препятствий · ПКМ стирает только проходы"],
  ["surface","Материал","Выберите материал и покрасьте клетки · ПКМ стирает покрытие"],
  ["light","Источник света","Щёлкните на плане, чтобы разместить источник света"],
  ["note","Записка","Щёлкните в клетке, чтобы добавить запись журнала Foundry. Потяните значок для переноса."],
  ["ink","Кисть","Рисуйте материал или объект от руки · ПКМ стирает покрытие кисти"],
  ["rub","Ластик","Стирает разметку, сохраняя стены. Чтобы стереть один слой, используйте ПКМ его инструментом"]
];
const symbols={
  ink:"M9 13 18.5 3.5a2 2 0 0 1 3 3L12 16M9 13l3 3M9 13c-3-1-5 1-5 4 0 2-1 3-2 4 6 1 10-1 10-5",
  keyboard:"M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM6 9h.2m3.8 0h.2m3.8 0h.2m3.8 0h.2M6 12h.2m3.8 0h.2m3.8 0h.2m3.8 0h.2M8 15.5h8",
  note:"M5 3h14v18l-7-4-7 4zM9 7h6M9 11h4",
  layers:"M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5",
  select:"M3 8V3h5m8 0h5v5M3 16v5h5m13-5v5h-5M8 12h8m-4-4v8",
  secret:"M5 21V4h14v17M2 21h20M10 11a2 2 0 1 1 4 0q0 1.2-2 2v2m0 2v.1",
  room:"M5 8h16M3 16h16M10 3 6 21M18 3l-4 18",
  prop:"M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M7 5l9 5",
  free:"M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6M7 12l3 3 7-7",
  surface:"M3 14l9-9 7 7-8 8H8zM6 2l8 8M6 11h12M20 15q-4 6 0 6t0-6z",
  light:"M9 17c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9zM9 20h6M11 23h2",
  hand:"M8 12V4.7a1.5 1.5 0 1 1 3 0V11m0-6V3a1.5 1.5 0 1 1 3 0v8m0-6a1.5 1.5 0 1 1 3 0v7m0-4a1.5 1.5 0 1 1 3 0v6.5c0 4.5-2.8 7.5-7 7.5-3.4 0-5-1.6-6.5-4L3 12.5q-.5-1.3.8-2 1-.6 2 .4L8 14v-3",
  plus:"M12 5v14M5 12h14",minus:"M5 12h14",x:"M6 6l12 12M18 6 6 18",
  folder:"M3 17V5a1 1 0 0 1 1-1h5l2 3h8a1 1 0 0 1 1 1v2M3 19l2.8-8h16L19 20H4q-1 0-1-1Z",
  save:"M4 3h12l5 5v11q0 2-2 2H5q-2 0-2-2V5q0-2 1-2ZM7 3v6h9V3M7 21v-8h10v8",
  download:"M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4",
  wall:"M2 5h20v14H2zM2 10h20M2 15h20M8 5v5m8-5v5m-4 0v5M7 15v4m10-4v4",
  door:"M3 21h18M5 21V4q0-1 1-1h12q1 0 1 1v17M6 3l9 3v15M12 13h.1",
  window:"M4 4h16v16H4zM12 4v16M4 12h16M2 20h20",
  rect:"M3 3h4v4H3zM17 3h4v4h-4zM3 17h4v4H3zM17 17h4v4h-4zM7 5h10M7 19h10M5 7v10M19 7v10",
  round:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM10 12h4m-2-2v4",
  semi:"M2 17a10 10 0 0 1 20 0ZM12 17v-3m0-3V9",
  erase:"m3 12 9-9q1-1 2 0l7 7q1 1 0 2l-9 9H9l-6-6q-1.5-1.5 0-3Zm4-4 10 10M11 21h10",
  eye:"M1.5 12s4-7 10.5-7 10.5 7 10.5 7-4 7-10.5 7S1.5 12 1.5 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z",
  off:"M3 3l18 18M9 5.5a9 9 0 0 1 3-.5c6.5 0 10 7 10 7a14 14 0 0 1-3 4M5 7.5Q3 9 1.5 12S6 19 12 19q2 0 4-1M10 10a3 3 0 0 0 4 4",
  grid:"M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18",
  frame:"M7 4H4v3M17 4h3v3M7 20H4v-3M17 20h3v-3M8 9h8v6H8z",
  image:"M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM3 17l5-5 4 4 5-6 4 5M10 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0Z",
  help:"M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM9 9a3 3 0 1 1 4.2 2.8Q12 12.4 12 14m0 3v.1",
  cursor:"M4 3l16 7-7 2.5L10 20Z",pencil:"M3 21l1-5L17 3q1-1 2 0l2 2q1 1 0 2L8 20ZM14 6l4 4",
  undo:"M9 5 3 11l6 6M3 11h10q7 0 7 8",
  redo:"M15 5l6 6-6 6M21 11H11q-7 0-7 8",
  trash:"M3 6h18M9 6V3h6v3M5 6l1 14q0 1 1 1h10q1 0 1-1l1-14M10 10v7m4-7v7",
  fit:"M3 9V3h6M3 15v6h6M21 9V3h-6M21 15v6h-6",
  copy:"M10 8h9q2 0 2 2v9q0 2-2 2h-9q-2 0-2-2v-9q0-2 2-2ZM15 5q0-2-2-2H5q-2 0-2 2v8q0 2 2 2",
  move:"M12 2v20M2 12h20M9 5l3-3 3 3M5 9l-3 3 3 3M9 19l3 3 3-3M19 9l3 3-3 3",
  reset:"M3 11a9 9 0 1 1 2 7M3 4v7h7"
};
symbols.rub=symbols.erase;
symbols.invisible=symbols.off;
const icon=name=>'<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="'+symbols[name]+'"/></svg>';
document.querySelectorAll("[data-icon]").forEach(el=>el.outerHTML=icon(el.dataset.icon));
const architecture=["wall","invisible","door","window","secret","rect","round","semi","select","erase"];
const isWall=t=>t==="wall"||t==="invisible";
function hasInvisible(edges){
  for(const e of edges.values())if(e.t==="invisible")return true;
  return false;
}
const isRoom=t=>["rect","round","semi"].includes(t);
const planning=["room","prop","free","surface","light","note","ink","rub"];
const noteIcons={book:"Книга",chest:"Сундук",trap:"Ловушка",skull:"Опасность","mystery-man":"Персонаж",castle:"Место"};
function noteId(){
  return Array.from(crypto.getRandomValues(new Uint8Array(12)),v=>v.toString(16).padStart(2,"0")).join("");
}
for(const type of [...architecture,...planning]){
  const title=toolData.find(t=>t[0]===type)[1];
  const list=$(planning.includes(type)?"markTools":"toolList");
  if(["rect","select"].includes(type))list.insertAdjacentHTML("beforeend",'<div class="rule"></div>');
  const button=document.createElement("button");
  button.className="tool";button.dataset.tool=type;
  const curved=type==="round"||type==="semi";
  const txt=curved?title+" комната":title;
  button.setAttribute("aria-label",txt);
  const dot=colors[type]?'<span class="swatch '+type+'" style="background:'+colors[type]+'"></span>':"";
  const desc=curved?'<span class="moreTitle"> комната</span>':"";
  button.innerHTML=icon(type)+'<span>'+title+desc+'</span><span class="grow"></span>'+dot+'<kbd title="Изменить горячую клавишу"></kbd>';
  button.onclick=e=>e.target.tagName==="KBD"?openShortcuts(type):selectTool(type);
  list.append(button);
}

// One straight edge per lattice interval. Arc = [cx, cy, radius, index, count].
function gcd(a,b){return b?gcd(b,a%b):a}
function line(x,y,u,v){
  if(x>u||(x===u&&y>v))return line(u,v,x,y);
  const n=gcd(Math.abs(u-x),Math.abs(v-y)),dx=(u-x)/n,dy=(v-y)/n;
  return Array.from({length:n},(_,i)=>[x+i*dx,y+i*dy,x+(i+1)*dx,y+(i+1)*dy]);
}
function box(x,y,u,v){
  return [...line(x,y,u,y),...line(u,y,u,v),...line(u,v,x,v),...line(x,v,x,y)];
}
function circle(x,y,r){
  const n=4*Math.max(2,Math.round(TAU*r/4));
  return Array.from({length:n},(_,i)=>[x,y,r,i,n]);
}
function pointAt([x,y,r,i,n],fraction){
  // Quadrants land exactly on the same nodes as the straight sides.
  const quadrant=4*(i+fraction)/n;
  if(Number.isInteger(quadrant))return [x+r*[1,0,-1,0][quadrant%4],y+r*[0,1,0,-1][quadrant%4]];
  const a=TAU*(i+fraction)/n;
  return [x+r*Math.cos(a),y+r*Math.sin(a)];
}
function endpoints(s){return s.length===4?s:[...pointAt(s,0),...pointAt(s,1)]}
function fits(s,w,h){
  const [a,b,c,d,n]=s;
  // Each arc stays within one quadrant. Its bounding box is set by its endpoints.
  if(n)return fits(endpoints(s),w,h);
  return Math.min(a,b,c,d)>=0&&Math.max(a,c)<=w&&Math.max(b,d)<=h;
}
function paint(map,segments,type,keep=false){
  for(const s of segments){
    const key=s.join(",");
    if(type==="erase")map.delete(key);
    else if(!keep||!map.has(key))map.set(key,{s,t:type});
  }
}
function emptyLayer(title="Этаж 1"){
  return {title,height:4,edges:new Map(),marks:[],ink:[],free:new Set(),materials:new Map(),photo:{}};
}
const blank=(cols=32,rows=20,px=100)=>({name:"Новый план",description:"",cols,rows,px,gridType:1,distance:5,units:"ft",active:0,levels:[emptyLayer()],customMaterials:{}});
function layer(d=doc){return d.levels[d.active]}
function editLayer(changes){
  const levels=doc.levels.slice();
  levels[doc.active]={...layer(),...changes};
  commit({...doc,levels});
}
function hasArt(l){return l.edges.size||l.marks.length||l.ink.length||l.free.size||l.materials.size}
function demo(){
  const d=blank(),m=layer(d).edges;
  d.name="Северный форт";
  const l=(...v)=>paint(m,line(...v),"wall");
  const chain=(...p)=>{for(let i=2;i<p.length;i+=2)l(p[i-2],p[i-1],p[i],p[i+1])};
  const door=(...v)=>paint(m,line(...v),"door");
  const win=(...v)=>paint(m,line(...v),"window");
  const a=circle(5,5,3),b=circle(27,5,3);
  paint(m,[...a,...b],"wall");
  paint(m,[a[2],b[7]],"door");
  paint(m,[a[10],a[14],b[15],b[19]],"window");
  chain(8,5,12,5,12,2,20,2,20,5,24,5);
  chain(5,8,5,12,2,12,2,17,11,17,11,15,14,15,14,18,18,18,18,15,21,15,21,17,30,17,30,12,27,12,27,8);
  chain(12,5,12,7,20,7,20,5);
  chain(5,9,11,9,11,15);
  chain(27,9,21,9,21,15);
  l(14,15,18,15);
  l(7,12,7,17);l(25,12,25,17);
  l(5,12,7,12);l(25,12,27,12);
  door(15,7,17,7);door(15,15,17,15);door(15,18,17,18);
  door(11,11,11,12);door(21,11,21,12);
  door(8,9,9,9);door(23,9,24,9);
  door(7,14,7,15);door(25,14,25,15);
  win(14,2,15,2);win(17,2,18,2);win(9,5,10,5);win(22,5,23,5);
  win(2,14,2,15);win(30,14,30,15);win(4,17,5,17);win(27,17,28,17);
  win(9,17,10,17);win(22,17,23,17);
  return d;
}
function annotatedDemo(){
  const d=demo(),ground=layer(d),upper=emptyLayer("Этаж 2 · Башни");
  d.levels.push(upper);
  const mark=(kind,num,x,y,text,extra={})=>({kind,num,x,y,w:1,h:1,text,...extra});
  for(const x of [5,27]){
    ground.marks.push(mark("room",1,x-1,4,"Круглая башня с винтовой лестницей в центре на второй этаж"));
    upper.marks.push(mark("room",1,x-1,4,"Дозорная башня с открытой винтовой лестницей вниз в центре"));
    const ring=circle(x,5,3);
    paint(upper.edges,ring,"wall");
    paint(upper.edges,[ring[0],ring[5],ring[10],ring[15]],"window");
    for(let i=x-3;i<x+3;i++)for(let j=2;j<8;j++){
      if(Math.hypot(i+.5-x,j+.5-5)>=3)continue;
      ground.materials.set(j*200+i,"stone");upper.materials.set(j*200+i,"wood");
    }
  }
  ground.marks.push(mark("room",2,15,4,"Оружейная с двумя окнами. Вдоль боковых стен стойки с копьями и щитами"),
    mark("room",3,4,14,"Потайной склад с сундуками"),mark("room",4,27,14,"Караульная с лавками у стен"),
    mark("prop",1,12,8,"Каменный алтарь со свечами",{w:2,h:2}),
    mark("prop",2,18,8,"Завал из обломков кладки",{w:2,h:2,oval:true}));
  paint(ground.edges,line(7,14,7,15),"secret");
  for(let x=12;x<20;x++)for(let y=2;y<7;y++)ground.materials.set(y*200+x,"wood");
  for(let y=6;y<18;y++)for(const x of [15,16])ground.free.add(y*200+x);
  for(let x=10;x<=21;x++)ground.free.add(11*200+x);
  for(const [i,x] of [14,17].entries()){
    ground.marks.push(mark("light",i+1,x,6,"Подвесная масляная лампа",{color:"#ffb961",radius:4,game:true}));
    upper.marks.push(mark("light",i+1,i?28:3,5,"Кристалл в бронзовой оправе",{color:"#7bc7ff",radius:3,game:true}));
  }
  return d;
}
function encode(d){
  const levels=d.levels.map(({title,height,edges,marks,ink,free,materials})=>({
    title,height,edges:Array.from(edges.values(),({s,t})=>[t,...s]),marks,ink,free:[...free],materials:[...materials]
  }));
  return JSON.stringify({...d,format:"kontur-2",levels});
}
function decode(str){
  const data=JSON.parse(str),{cols,rows,px,distance,units,name,description="",gridType=1}=data;
  if(typeof description!=="string"||description.length>6000)throw Error("description");
  const valid=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b;
  if(!["kontur-1","kontur-2"].includes(data.format)||!valid(gridType,1,5)||!valid(cols,2,200)||!valid(rows,2,200)||!valid(px,20,500)||
    typeof name!=="string"||!Number.isFinite(distance)||distance<=0||typeof units!=="string")throw Error("format");
  const src=data.format==="kontur-1"?[{title:"Этаж 1",height:4,edges:data.edges,marks:[],free:[],materials:[]}]:data.levels;
  if(!Array.isArray(src)||!valid(src.length,1,100))throw Error("levels");
  const customMaterials=readMaterials(data.customMaterials);
  const noteIds=new Set();
  const levels=src.map(l=>{
    if(typeof l.title!=="string"||!l.title.trim()||!valid(l.height,1,200)||!Array.isArray(l.edges)||l.edges.length>100000||
       !Array.isArray(l.marks)||!Array.isArray(l.free)||!Array.isArray(l.materials))throw Error("level");
    const out={...emptyLayer(l.title.slice(0,50)),height:l.height,ink:readInk(l.ink,cols,rows,customMaterials)};
    for(const [t,...s] of l.edges){
      if(!Object.hasOwn(colors,t)||!s.every(Number.isFinite)||!fits(s,cols,rows))throw Error("bounds");
      const [x,y,u,v,n]=s;
      if(s.length===4){
        if(!s.every(Number.isInteger)||gcd(Math.abs(x-u),Math.abs(y-v))!==1)throw Error("line");
      }else if(s.length!==5||!valid(n,8,640)||!valid(v,0,n-1)||u<.5||u>100||
        !Number.isInteger(u*2)||!Number.isInteger(x*2)||!Number.isInteger(y*2)||
        !(Number.isInteger(x-u)&&Number.isInteger(y)||Number.isInteger(x)&&Number.isInteger(y-u)||
          Number.isInteger(x-u)&&Number.isInteger(y-u))||
        n!==4*Math.max(2,Math.round(TAU*u/4)))throw Error("circle");
      paint(out.edges,[s],t);
    }
    const cellOK=k=>valid(k,0,39999)&&k%200<cols&&Math.floor(k/200)<rows;
    for(const k of l.free){if(!cellOK(k))throw Error("free");out.free.add(k)}
    for(const [k,v] of l.materials){
      if(!cellOK(k)||typeof v!=="string"||!(Object.hasOwn(palette,v)||Object.hasOwn(customMaterials,v)))throw Error("material");
      out.materials.set(k,v);
    }
    for(const m of l.marks){
      if(!["room","prop","light","note"].includes(m.kind)||!valid(m.x,0,cols-1)||!valid(m.y,0,rows-1)||
        !valid(m.w,1,cols-m.x)||!valid(m.h,1,rows-m.y)||!valid(m.num,1,9999)||
        typeof m.text!=="string"||m.text.length>(m.kind==="note"?20000:600)||!m.text.trim()||
        (m.kind==="prop"&&m.terrain!==undefined&&typeof m.terrain!=="boolean")||
        (m.kind==="light"&&(!/^#[0-9a-f]{6}$/i.test(m.color)||!valid(m.radius,1,100))))throw Error("mark");
      if(m.kind==="note"){
        if(m.w!==1||m.h!==1||typeof m.uid!=="string"||!/^[0-9a-f]{24}$/.test(m.uid)||noteIds.has(m.uid)||
           typeof m.title!=="string"||!m.title.trim()||m.title.length>120||!Object.hasOwn(noteIcons,m.icon))throw Error("note");
        noteIds.add(m.uid);
      }
      if(m.freehand!==undefined&&(m.freehand!==true||!m.points))throw Error("freehand");
      if(m.coating!==undefined&&(!m.freehand||typeof m.coating!=="string"||
        !(["","base"].includes(m.coating)||Object.hasOwn(palette,m.coating)||Object.hasOwn(customMaterials,m.coating))))throw Error("coating");
      if(m.points!==undefined&&(m.kind!=="prop"||m.oval||!validPropPoints(m.points,m.w,m.h,m.freehand)))throw Error("polygon");
      out.marks.push({...m});
    }
    return out;
  });
  return {cols,rows,px,name:name.slice(0,48),description,gridType,distance,units:units.slice(0,16),levels,customMaterials,active:valid(data.active,0,levels.length-1)?data.active:0};
}
const storageKey="kontur-plan-v1";
const palette={
  stone:{name:"Камень",color:"#bfc4ce"},wood:{name:"Дерево",color:"#d6a16b"},sand:{name:"Песок",color:"#f4d986"},
  grass:{name:"Трава",color:"#a2cf84"},water:{name:"Вода",color:"#779cee"},lava:{name:"Лава",color:"#f98264"},
  dirt:{name:"Земля",color:"#ab8170"},ice:{name:"Лёд",color:"#b7e9f1"},tile:{name:"Плитка",color:"#eeadbd"},
  gravel:{name:"Гравий",color:"#94899f",description:"россыпь мелких камешков разного размера и оттенка"}
};
const materialFor=key=>palette[key]??doc.customMaterials[key];
// Old projects may already use the gravel swatch for a custom material.
const fixedMaterialColors=Object.values(palette).filter(m=>m!==palette.gravel).map(m=>m.color);
function readMaterials(raw={}){
  if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("palette");
  const entries={},used=new Set(fixedMaterialColors);
  for(const [id,m] of Object.entries(raw)){
    if(!/^custom[1-9][0-9]*$/.test(id)||!m||typeof m.name!=="string"||!m.name.trim()||m.name.length>80||
       typeof m.description!=="string"||m.description.length>600||typeof m.color!=="string"||
       !/^#[0-9a-f]{6}$/i.test(m.color)||used.has(m.color.toLowerCase()))throw Error("custom material");
    const color=m.color.toLowerCase();
    used.add(color);
    entries[id]={name:m.name.trim(),color,description:m.description.trim()};
  }
  return entries;
}
let doc;
try{doc=decode(localStorage.getItem(storageKey))}catch{doc=demo()}
let historyBack=[],historyNext=[],toastTimer;
let tool="wall",gridVisible=true,underlay=null,aligning=false,opacity=.65;
let view={zoom:1,dx:0,dy:0},drag=null,hover=null,space=false,hand=false;
const dimensions=()=>doc.cols*doc.px+" × "+doc.rows*doc.px+" px";
function notify(text){
  const el=$("toast");clearTimeout(toastTimer);el.textContent=text;el.hidden=false;
  toastTimer=setTimeout(()=>el.hidden=true,3200);
}
function ask(title,body,verb,action){
  $("askTitle").textContent=title;$("askText").textContent=body;
  $("accept").textContent=verb;
  $("accept").onclick=()=>{$("askBox").close();action()};
  $("askBox").showModal();
}
function remember(){
  try{localStorage.setItem(storageKey,encode(doc))}
  catch{notify("Автосохранение недоступно. Сохраните проект через Ctrl+S.")}
}
function sync(){
  for(const k of ["cols","rows","px","name"])$(k).value=doc[k];
  if(!$("exportBox").open)for(const k of ["units","distance"])$(k).value=doc[k];
  syncGameGrid();
  $("dimensions").textContent=dimensions();
  $("cells").textContent=doc.cols+" × "+doc.rows+" клеток";
  $("clear").disabled=!hasArt(layer());
  syncLevels();syncMarkup();
  $("name").style.width=CSS.supports("field-sizing","content")?"":Math.min(340,doc.name.length*9+20)+"px";
  updateImageUI();
  render();
}
function commit(next,reset=false){
  historyBack.push(doc);if(historyBack.length>80)historyBack.shift();
  historyNext=[];doc=next;hover=null;selection=null;
  if(reset)view={zoom:1,dx:0,dy:0};
  remember();sync();
}
function stepHistory(from,to){
  if(!from.length||drag)return;
  to.push(doc);const next=from.pop();
  if(next.cols!==doc.cols||next.rows!==doc.rows)view={zoom:1,dx:0,dy:0};
  doc=next;hover=null;selection=null;remember();sync();
}
function newPlan(next){
  underlay=null;aligning=false;selectTool("wall");
  gridVisible=true;hexVisible=true;syncGrid();commit(next,true);
}
function selectTool(t){
  if(drag)return;
  draftPoints=[];
  tool=t;aligning=false;hover=null;hand=false;selection=null;repeatMark=null;
  if(planning.includes(t))showMarkup=true;
  syncMarkup();
  updateImageUI();render();
}
function syncGrid(){
  $("toggleGrid").setAttribute("aria-pressed",gridVisible);
  $("toggleGrid").innerHTML=icon(gridVisible?"eye":"off");
}
function changeGrid(k){
  const field=$(k),v=field.valueAsNumber;
  field.value=doc[k];
  if(!Number.isInteger(v)||v<+field.min||v>+field.max){
    notify("Введите целое число от "+field.min+" до "+field.max);return;
  }
  if(v===doc[k])return;
  const next={...doc,[k]:v};
  if(k==="px"){commit(next);return}
  let clipped=false;
  next.levels=doc.levels.map(l=>{
    const edges=new Map([...l.edges].filter(([,e])=>fits(e.s,next.cols,next.rows)));
    const fitsCell=k=>k%200<next.cols&&Math.floor(k/200)<next.rows;
    const marks=l.marks.filter(m=>m.x+m.w<=next.cols&&m.y+m.h<=next.rows);
    const free=new Set([...l.free].filter(fitsCell)),materials=new Map([...l.materials].filter(([k])=>fitsCell(k)));
    const ink=cropInk(l.ink,next.cols,next.rows);
    if(ink!==l.ink||edges.size<l.edges.size||marks.length<l.marks.length||free.size<l.free.size||materials.size<l.materials.size)clipped=true;
    return {...l,edges,marks,ink,free,materials};
  });
  if(clipped)ask("Уменьшить лист?","За новыми границами останутся стены или разметка. Они будут удалены на всех этажах. Действие можно отменить.","Уменьшить",()=>commit(next,true));
  else commit(next,true);
}
