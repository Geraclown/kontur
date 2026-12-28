const board=$("board"),ctx=board.getContext("2d");
let layout={w:1,h:1,cell:1,left:0,top:0},frame;
function geometry(){
  const w=board.clientWidth,h=board.clientHeight,small=w<640;
  const insetX=small?23:Math.min(68,w*.058),insetY=small?22:Math.min(44,h*.06);
  const unit=Math.max(.5,Math.min((w-insetX*2)/doc.cols,(h-insetY*2)/doc.rows));
  const cell=unit*view.zoom,width=doc.cols*cell,height=doc.rows*cell;
  view.dx=clamp(view.dx,-(w+width)/2+36,(w+width)/2-36);
  view.dy=clamp(view.dy,-(h+height)/2+36,(h+height)/2-36);
  const left=Math.round((w-width)/2+view.dx),top=Math.round((h-height)/2+view.dy);
  layout={w,h,cell,width,height,left,top};
}
function gridLayer(c,p,alpha=1,output=false){
  const w=doc.cols*p,h=doc.rows*p;
  c.save();c.globalAlpha=alpha;
  c.lineWidth=output?Math.max(1,Math.round(p*.012)):1;
  c.strokeStyle=output?"rgba(0,0,0,.24)":"rgba(0,0,0,.235)";
  c.beginPath();
  const pos=v=>output?v:Math.floor(v)+.5;
  for(let i=1;i<doc.cols;i++){const x=pos(i*p);c.moveTo(x,0);c.lineTo(x,h)}
  for(let j=1;j<doc.rows;j++){const y=pos(j*p);c.moveTo(0,y);c.lineTo(w,y)}
  c.stroke();c.restore();
}
function drawWalls(c,edges,p,alpha=1,preview=false,template=false){
  c.save();c.scale(p,p);c.globalAlpha=alpha;
  for(const t of ["invisible","wall","door","window","secret","erase"]){
    if(t==="invisible"&&template)continue;
    c.beginPath();c.lineWidth=Math.max(1/p,t==="wall"?.176:.255);
    c.lineCap=t==="wall"?"square":"butt";
    c.strokeStyle=preview&&t==="wall"?"#6150d3":t==="erase"?"#fd4b52":colors[t];
    for(const edge of edges.values()){
      if((template&&edge.t==="secret"?"wall":edge.t)!==t)continue;
      const s=edge.s;
      if(s.length===5&&t!=="door"&&t!=="secret"){
        const [x,y,r,i,n]=s;
        c.moveTo(...pointAt(s,0));c.arc(x,y,r,TAU*i/n,TAU*(i+1)/n);
      }else{
        const [x,y,u,v]=endpoints(s);c.moveTo(x,y);c.lineTo(u,v);
      }
    }
    if(t==="invisible"){
      c.save();
      c.setLineDash([.32,.18]);
      const width=Math.max(1.5/p,.135);
      c.strokeStyle="#e0f6ff";c.lineWidth=width+2/p;c.stroke();
      c.strokeStyle=colors.invisible;c.lineWidth=width;c.stroke();
      c.restore();
    }else c.stroke();
  }
  c.restore();
}
function drawImage(c,p,ref){
  const w=p*doc.cols,h=p*doc.rows;
  const ww=w*ref.scale,hh=h*ref.scale;
  c.imageSmoothingEnabled=true;c.imageSmoothingQuality="high";
  c.drawImage(ref.edited||ref.image,(w-ww)/2+ref.x*p,(h-hh)/2+ref.y*p,ww,hh);
}
function ruler(c){
  const {left,top,cell:p,width,height,w,h}=layout;
  const small=w<640;
  c.fillStyle="#9698ab";c.font=(small?10:11)+'px "Segoe UI", sans-serif';
  c.textAlign="center";c.textBaseline="middle";
  const hop=p>=27?1:p>=16?2:p>=7?5:p>=3?10:20;
  const off=small?12:17;
  for(let x=1;x<=doc.cols;x++){
    const px=left+(x-.5)*p;
    if(px<0||px>w||x%hop)continue;
    c.fillText(x,px,top-off);
  }
  for(let y=1;y<=doc.rows;y++){
    const py=top+(y-.5)*p;
    if(py<0||py>h||y%hop)continue;
    c.fillText(y,left-off,py);
  }
}
function render(){
  if(frame)return;
  frame=requestAnimationFrame(()=>{frame=null;drawBoard()});
}
function drawBoard(){
  geometry();
  const {left,top,width,height,w,h,cell:p}=layout;
  const ratio=Math.min(3,devicePixelRatio||1);
  if(board.width!==Math.round(w*ratio)||board.height!==Math.round(h*ratio)){
    board.width=Math.round(w*ratio);board.height=Math.round(h*ratio);
  }
  const c=ctx;
  c.setTransform(ratio,0,0,ratio,0,0);c.clearRect(0,0,w,h);
  c.save();c.shadowColor="rgba(0,0,0,.38)";c.shadowBlur=23;c.shadowOffsetY=6;
  c.fillStyle="#fff";c.fillRect(left,top,width,height);c.restore();
  ruler(c);
  c.save();c.translate(left,top);
  c.beginPath();c.rect(0,0,width,height);c.clip();
  if(underlay)drawImage(c,p,underlay);
  const alpha=underlay?opacity:1;
  const f=drag?.ghost||layer();
  if(showMarkup)drawCells(c,f,p,alpha,true);
  if(showLower&&doc.active)drawWalls(c,doc.levels[doc.active-1].edges,p,.16*alpha);
  if(gridVisible){
    if(doc.gridType!==1&&hexVisible)drawHexGrid(c,p,alpha);
    else gridLayer(c,p,alpha);
  }
  if(underlay&&alpha>0){
    c.save();c.shadowColor="white";c.shadowBlur=3;
    drawWalls(c,f.edges,p,alpha);c.restore();
  }else drawWalls(c,f.edges,p,alpha);
  if(showMarkup)drawMarks(c,f,p,alpha,true);
  if(tool==="ink"&&hover&&!space&&!hand&&!aligning)drawInkCursor(c,p);
  if(drag?.mode==="draw"){
    if(drag.type==="round"&&drag.preview.length){
      const [x,y,r]=drag.preview[0];
      c.strokeStyle="#7862db";c.setLineDash([5,5]);c.strokeRect((x-r)*p,(y-r)*p,r*2*p,r*2*p);c.setLineDash([]);
    }
    if(drag.half?.r){
      const {cx,cy}=drag.half;
      c.beginPath();c.arc(cx*p,cy*p,3,0,TAU);c.fillStyle="#7862db";c.fill();
    }
    const room=isRoom(drag.type);
    const visible=room?drag.preview.filter(s=>!f.edges.has(s.join(","))):drag.preview;
    drawWalls(c,visible.map(s=>({s,t:room?"wall":drag.type})),p,.84,true);
  }else if(drag?.mode==="pull"&&drag.target){
    drawPull(c,drag,p);
  }else if(hover&&!aligning&&!space&&!hand&&["door","window","secret","erase"].includes(tool)){
    const hit=nearest(hover)|| (tool!=="erase"?closestSide(hover):null);
    if(hit)drawWalls(c,[{s:hit,t:tool}],p,.68,true);
  }
  c.restore();
  const drawing=drag?.type||tool;
  if(hover&&(!drag||drag.mode==="draw")&&!aligning&&!space&&!hand&&(isWall(drawing)||isRoom(drawing))){
    const [x,y]=drag?.end||nodeOf(hover);
    c.beginPath();c.arc(left+x*p,top+y*p,4.5,0,TAU);c.fillStyle="#7660eb";c.fill();c.lineWidth=1.5;c.strokeStyle="white";c.stroke();
  }
  if(pointTool()){
    c.save();c.translate(left,top);drawPointTool(c,f,p);c.restore();
  }
  drawSelection(c,p);
  $("coords").textContent=hover?"X "+Math.min(doc.cols,Math.floor(hover.x)+1)+"   Y "+Math.min(doc.rows,Math.floor(hover.y)+1):"X —   Y —";
  $("zoom").textContent=Math.round(view.zoom*100)+"%";
  $("minus").disabled=view.zoom<=.4;$("plus").disabled=view.zoom>=32;
  const pan=space||hand||drag?.mode==="pan";
  board.style.cursor=pan?(drag?"grabbing":"grab"):aligning==="align"?"move":"crosshair";
  if(!pan&&!aligning&&tool==="ink"&&hover)board.style.cursor="none";
  if(!pan&&!aligning&&propVertexAt(hover))board.style.cursor="move";
  if(!pan&&!aligning&&selection){
    const corner=handleAt(selection,hover);
    if(corner>=0)board.style.cursor=corner%2?"nesw-resize":"nwse-resize";
    else if(hover&&inBox(selection,hover.x,hover.y))board.style.cursor="move";
  }
  $("hint").textContent=pan?"Перетащите лист":aligning==="pull"?"Потяните угол фона к узлу · Alt без привязки":aligning?"Перетащите фон · Стрелки для сдвига на 1 px":markHint()||toolData.find(t=>t[0]===tool)[2];
}
function outputCanvas(kind,target,f=layer(),thumbnail=false){
  const preview=!!target;
  const c=target||document.createElement("canvas");
  const p=preview?Math.min(820/doc.cols,428/doc.rows)*(thumbnail?.55:1):doc.px;
  const w=Math.round(doc.cols*p),h=Math.round(doc.rows*p);
  if(w>16384||h>16384||w*h>67108864)throw Error("Для PNG уменьшите размер клетки. Ограничения — 16 384 px по стороне и 64 Мп.");
  c.width=w;c.height=h;
  const g=c.getContext("2d");
  g.fillStyle="#fff";g.fillRect(0,0,w,h);
  if(kind==="map")drawImage(g,p,underlay);
  else{
    if($("inkMarks").checked)drawCells(g,f,p);
    if($("inkGrid").checked)gridLayer(g,p,1,true);
    drawWalls(g,f.edges,p,1,false,true);
    if($("inkMarks").checked)drawMarks(g,f,p);
  }
  return c;
}
function fit(){
  view={zoom:1,dx:0,dy:0};hover=null;geometry();render();
}
function zoomAt(factor,x=layout.w/2,y=layout.h/2){
  if(drag)return;
  const z=clamp(view.zoom*factor,.4,32),k=z/view.zoom;
  view.dx=(view.dx+layout.w/2-x)*k+x-layout.w/2;
  view.dy=(view.dy+layout.h/2-y)*k+y-layout.h/2;
  view.zoom=z;hover=null;geometry();render();
}
const observer=new ResizeObserver(render);
observer.observe(board);
