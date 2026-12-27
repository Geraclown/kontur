"use strict";
const $=id=>document.getElementById(id);
const clamp=(n,a,b)=>Math.max(a,Math.min(n,b));
const TAU=Math.PI*2;
const colors={wall:"#000000",door:"#00b95a",window:"#9041ed"};
const toolData=[
  ["wall","Стена","Потяните между узлами сетки · Shift для диагонали"],
  ["door","Дверь","Щёлкните по стене или протяните вдоль неё"],
  ["window","Окно","Щёлкните по стене или протяните вдоль неё"],
  ["rect","Комната","Потяните от одного угла комнаты к другому"],
  ["round","Круглая","Потяните от угла до угла квадрата вокруг комнаты"],
  ["erase","Ластик","Щёлкните по участку или проведите вдоль стены"]
];
const symbols={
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
const icon=name=>'<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="'+symbols[name]+'"/></svg>';
document.querySelectorAll("[data-icon]").forEach(el=>el.outerHTML=icon(el.dataset.icon));
for(const [i,[type,title]] of toolData.entries()){
  if(i===3||i===5)$("toolList").insertAdjacentHTML("beforeend",'<div class="rule"></div>');
  const button=document.createElement("button");
  button.className="tool";button.dataset.tool=type;
  const txt=type==="round"?"Круглая комната":title;
  button.title=txt+" ("+(i+1)+")";button.setAttribute("aria-label",txt);
  const dot=colors[type]?'<span class="swatch '+type+'" style="background:'+colors[type]+'"></span>':"";
  const desc=type==="round"?'<span class="moreTitle"> комната</span>':"";
  button.innerHTML=icon(type)+'<span>'+title+desc+'</span><span class="grow"></span>'+dot+'<kbd>'+(i+1)+'</kbd>';
  button.onclick=()=>selectTool(type);
  $("toolList").append(button);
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
  const a=TAU*(i+fraction)/n;
  return [x+r*Math.cos(a),y+r*Math.sin(a)];
}
function endpoints(s){return s.length===4?s:[...pointAt(s,0),...pointAt(s,1)]}
function fits(s,w,h){
  const [a,b,c,d,n]=s;
  return n ? a>=c&&b>=c&&a+c<=w&&b+c<=h :
    Math.min(a,b,c,d)>=0&&Math.max(a,c)<=w&&Math.max(b,d)<=h;
}
function paint(map,segments,type,keep=false){
  for(const s of segments){
    const key=s.join(",");
    if(type==="erase")map.delete(key);
    else if(!keep||!map.has(key))map.set(key,{s,t:type});
  }
}
const blank=(cols=32,rows=20,px=100)=>({name:"Новый план",cols,rows,px,distance:5,units:"ft",edges:new Map()});
function demo(){
  const d=blank(),m=d.edges;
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
function encode(d){
  return JSON.stringify({...d,format:"kontur-1",edges:Array.from(d.edges.values(),({s,t})=>[t,...s])});
}
function decode(str){
  const data=JSON.parse(str),{cols,rows,px,distance,units,name}=data;
  const valid=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b;
  if(data.format!=="kontur-1"||!valid(cols,2,200)||!valid(rows,2,200)||!valid(px,20,500)||
    !Array.isArray(data.edges)||data.edges.length>100000||typeof name!=="string"||
    !Number.isFinite(distance)||distance<=0||typeof units!=="string")throw Error("format");
  const out={...blank(cols,rows,px),name:name.slice(0,48),distance,units:units.slice(0,16)};
  for(const [t,...s] of data.edges){
    if(!Object.hasOwn(colors,t)||!s.every(Number.isFinite)||!fits(s,cols,rows))throw Error("bounds");
    const [x,y,u,v,n]=s;
    if(s.length===4){
      if(!s.every(Number.isInteger)||gcd(Math.abs(x-u),Math.abs(y-v))!==1)throw Error("line");
    }else if(s.length!==5||!valid(n,8,640)||!valid(v,0,n-1)||u<.5||
      !Number.isInteger(u*2)||!Number.isInteger(x-u)||!Number.isInteger(y-u)||
      n!==4*Math.max(2,Math.round(TAU*u/4)))throw Error("circle");
    paint(out.edges,[s],t);
  }
  return out;
}
const storageKey="kontur-plan-v1";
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
  for(const k of ["cols","rows","px","name","units","distance"])$(k).value=doc[k];
  $("dimensions").textContent=dimensions();
  $("cells").textContent=doc.cols+" × "+doc.rows+" клеток";
  $("clear").disabled=!doc.edges.size;
  $("undo").disabled=!historyBack.length;
  $("redo").disabled=!historyNext.length;
  $("name").style.width=CSS.supports("field-sizing","content")?"":Math.min(340,doc.name.length*9+20)+"px";
  updateImageUI();
  render();
}
function commit(next,reset=false){
  historyBack.push(doc);if(historyBack.length>80)historyBack.shift();
  historyNext=[];doc=next;hover=null;
  if(reset)view={zoom:1,dx:0,dy:0};
  remember();sync();
}
function stepHistory(from,to){
  if(!from.length||drag)return;
  to.push(doc);const next=from.pop();
  if(next.cols!==doc.cols||next.rows!==doc.rows)view={zoom:1,dx:0,dy:0};
  doc=next;hover=null;remember();sync();
}
function newPlan(next){
  underlay=null;aligning=false;selectTool("wall");
  gridVisible=true;syncGrid();commit(next,true);
}
function selectTool(t){
  if(drag)return;
  tool=t;aligning=false;hover=null;hand=false;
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
  next.edges=new Map([...doc.edges].filter(([,e])=>fits(e.s,next.cols,next.rows)));
  if(next.edges.size!==doc.edges.size){
    ask("Уменьшить лист?","За новыми границами останется часть плана. Эти участки и обрезанные круги будут удалены. Действие можно отменить.","Уменьшить",()=>commit(next,true));
  }else commit(next,true);
}
