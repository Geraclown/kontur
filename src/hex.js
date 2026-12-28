// Foundry 14. The size is the distance across opposite faces of a hex.
// Type IDs 2/3 stagger rows, 4/5 stagger columns. The design lattice stays square.
const gridNames=["","Квадраты","Гексы · нечётные ряды","Гексы · чётные ряды","Гексы · нечётные столбцы","Гексы · чётные столбцы"];
let hexVisible=true,hexCache;
function hexCenter(i,j,type,size=1){
  const flat=type>=4;
  const lane=flat?j:i,slot=flat?i:j;
  const along=(size/Math.sqrt(3))*(1+1.5*lane),across=(slot+((lane+type)&1)*.5)*size;
  return flat?{x:along,y:across}:{x:across,y:along};
}
function hexGeometry(i,j,type,size=1){
  const flat=type>=4,{x,y}=hexCenter(i,j,type,size);
  const radius=size/Math.sqrt(3),half=size/2;
  const vertices=flat?
    [[x-radius,y],[x-radius/2,y-half],[x+radius/2,y-half],[x+radius,y],[x+radius/2,y+half],[x-radius/2,y+half]]:
    [[x,y-radius],[x+half,y-radius/2],[x+half,y+radius/2],[x,y+radius],[x-half,y+radius/2],[x-half,y-radius/2]];
  return {x,y,vertices};
}
function hexPaths(){
  const {cols,rows,gridType:type}=doc;
  const key=[cols,rows,type].join("/");
  if(hexCache?.key===key)return hexCache;
  const lines=new Path2D(),centres=new Path2D();
  const stride=Math.sqrt(3)/2;
  const w=Math.ceil(cols/(type>=4?stride:1)),h=Math.ceil(rows/(type>=4?1:stride));
  for(let i=-1;i<=h+1;i++)for(let j=-1;j<=w+1;j++){
    const {x,y,vertices:v}=hexGeometry(i,j,type);
    // One copy of each shared edge, including partial hexes at the sheet border.
    lines.moveTo(...v[0]);
    for(let a=1;a<=3;a++)lines.lineTo(...v[a]);
    if(x>0&&x<cols&&y>0&&y<rows){
      centres.moveTo(x+.04,y);centres.arc(x,y,.04,0,TAU);
    }
  }
  return hexCache={key,lines,centres};
}
function drawHexGrid(c,p,alpha=1){
  const {lines,centres}=hexPaths();
  c.save();c.scale(p,p);c.globalAlpha=alpha;
  c.lineWidth=1/p;c.strokeStyle="rgba(18,44,85,.48)";c.stroke(lines);
  if(p>9){c.fillStyle="rgba(18,44,85,.44)";c.fill(centres)}
  c.restore();
}
function showGameGrid(hex){
  hexVisible=hex;gridVisible=true;syncGrid();syncGameGrid();render();
}
function syncGameGrid(){
  const hex=doc.gridType!==1;
  for(const id of ["gridType","sceneGridType"])$(id).value=String(doc.gridType);
  $("hexTools").hidden=!hex;
  $("showDraft").setAttribute("aria-pressed",!hexVisible);
  $("showHex").setAttribute("aria-pressed",hexVisible);
  $("distanceLabel").textContent=hex?"Дистанция на гекс":"Дистанция на клетку";
  $("inkGridLabel").textContent=hex?"Квадраты на PNG":"Сетка на PNG";
}
// A centre-to-centre segment must cross the inside of the opening.
// Touching a jamb or landing on the wall line calls for a closer look.
// This is a geometric hint, not a simulation of Foundry's movement rules.
function checkHexDoors(f,type){
  const flat=type>=4,stride=Math.sqrt(3)/2;
  const dx=flat?stride:1,dy=flat?1:stride;
  const steps=flat?[[0,1],[stride,.5],[stride,-.5]]:[[1,0],[.5,stride],[-.5,stride]];
  const inside=(x,y)=>x>0&&x<doc.cols&&y>0&&y<doc.rows;
  const interior=v=>v>1e-7&&v<1-1e-7;
  function crossed(a,b,u,v){
    // Only look within one grid step of the door, using three undirected axes.
    const top=Math.floor(Math.min(b,v)/dy)-2,left=Math.floor(Math.min(a,u)/dx)-2;
    const bottom=Math.ceil(Math.max(b,v)/dy)+1,right=Math.ceil(Math.max(a,u)/dx)+1;
    for(let i=top;i<=bottom;i++)for(let j=left;j<=right;j++){
      const {x,y}=hexCenter(i,j,type);
      if(!inside(x,y))continue;
      for(const [sx,sy] of steps){
        if(!inside(x+sx,y+sy))continue;
        const det=sx*(v-b)-sy*(u-a);
        if(Math.abs(det)<1e-10)continue;
        if(interior(((a-x)*(v-b)-(b-y)*(u-a))/det)&&interior(((a-x)*sy-(b-y)*sx)/det))return true;
      }
    }
    return false;
  }
  const flagged=[];
  let total=0;
  for(const {t,s} of runs(f.edges)){
    if(t!=="door"&&t!=="secret")continue;
    const [x,y,u,v]=endpoints(s).map(n=>Math.round(n*doc.px)/doc.px);
    total++;
    if(!crossed(x,y,u,v))flagged.push([(x+u)/2,(y+v)/2]);
  }
  return {total,flagged};
}
function previewDoors(c,p){
  const {total,flagged}=checkHexDoors(layer(),doc.gridType);
  const label="«"+layer().title+"» · ";
  if(!total)return label+"Точки отмечают центры гексов. Проверьте узкие проходы на каждом этаже.";
  for(const [x,y] of flagged){
    c.beginPath();c.arc(x*p,y*p,Math.max(12,p*.8),0,TAU);
    c.lineWidth=7;c.strokeStyle="white";c.stroke();
    c.lineWidth=4;c.strokeStyle="#e04a0a";c.stroke();
  }
  const count=total-flagged.length;
  return label+"Двери на прямом пути между центрами соседних гексов — "+count+" из "+total+". "+
    (flagged.length?"Проверьте обведённые двери в игре.":"Проверьте узкие проходы в игре.");
}
function renderScenePreview(){
  const hex=doc.gridType!==1;
  $("hexExample").hidden=!hex;
  if(hex){
    const canvas=$("hexCanvas"),p=Math.min(1000/doc.cols,400/doc.rows);
    canvas.width=Math.round(doc.cols*p);canvas.height=Math.round(doc.rows*p);
    const c=canvas.getContext("2d");
    c.fillStyle="white";c.fillRect(0,0,canvas.width,canvas.height);
    if(underlay){drawImage(c,p,underlay);drawTerrainProps(c,layer(),p)}else drawCells(c,layer(),p);
    drawHexGrid(c,p);drawWalls(c,layer().edges,p,underlay?.75:1);
    $("hexExplanation").textContent=previewDoors(c,p);
  }
  $("sceneInfo").textContent=gridNames[doc.gridType]+" · "+(hex?"шаг "+doc.px+" px":doc.cols+" × "+doc.rows+" · "+doc.px+" px/клетку");
  const count=doc.levels.reduce((n,l)=>n+l.marks.filter(m=>m.kind==="light"&&m.game).length,0);
  $("sceneInfo").append(document.createElement("br"),dimensions()+" · Поля 0% · Сдвиг 0, 0",document.createElement("br"),"Уровней — "+doc.levels.length+" · Источников света — "+count);
  const terrain=doc.levels.reduce((n,l)=>n+l.marks.filter(isTerrain).length,0);
  if(terrain)$("sceneInfo").append(document.createElement("br"),"Ландшафтных объектов со стенами — "+terrain);
  if(doc.levels.some(f=>hasInvisible(f.edges)))$("sceneInfo").append(document.createElement("br"),"Невидимые стены блокируют только движение.");
}
for(const id of ["gridType","sceneGridType"]){
  const menu=$(id);
  gridNames.forEach((name,i)=>{if(i)menu.add(new Option(name,String(i)))});
  menu.onchange=()=>{
    const gridType=Number(menu.value);
    if(gridType===doc.gridType)return;
    menu.blur();hexVisible=true;gridVisible=true;syncGrid();
    commit({...doc,gridType});
    if($("exportBox").open)renderScenePreview();
    else if(gridType!==1)$("gameGridTools").scrollIntoView({block:"nearest"});
  };
}
$("showDraft").onclick=()=>showGameGrid(false);
$("showHex").onclick=()=>showGameGrid(true);
