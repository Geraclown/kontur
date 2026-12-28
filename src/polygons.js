// Vertex coordinates are local to the prop, so moving a mark or stamping a
// copy keeps its shape. The editor and exported walls use the same grid nodes.
function sameNode(a,b){return a[0]===b[0]&&a[1]===b[1]}
function turnAt(a,b,c){
  return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
}
function segmentsMeet(a,b,c,d){
  for(let k=0;k<2;k++){
    if(Math.max(a[k],b[k])<Math.min(c[k],d[k])||Math.max(c[k],d[k])<Math.min(a[k],b[k]))return false;
  }
  return turnAt(a,b,c)*turnAt(a,b,d)<=0&&turnAt(c,d,a)*turnAt(c,d,b)<=0;
}
function backtracks(a,b,c){
  return turnAt(a,b,c)===0&&(b[0]-a[0])*(c[0]-b[0])+(b[1]-a[1])*(c[1]-b[1])<=0;
}
// An open chain can be extended without testing all its earlier pairs again.
function canLink(points,p,closing=false){
  const n=points.length;
  if(!n)return true;
  if(sameNode(points[n-1],p)||n>1&&backtracks(points[n-2],points[n-1],p))return false;
  if(closing&&(n<3||backtracks(points[n-1],p,points[1])))return false;
  for(let i=closing?1:0;i<n-2;i++)if(segmentsMeet(points[i],points[i+1],points[n-1],p))return false;
  return true;
}
function simplePolygon(points){
  const chain=[];
  for(const v of points){
    if(!canLink(chain,v))return false;
    chain.push(v);
  }
  return points.length>=3&&canLink(points,points[0],true);
}
function validPropPoints(points,w,h,freehand=false){
  if(freehand){
    if(!Array.isArray(points)||points.length<3||points.length>256)return false;
    return points.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&
      p[0]>=0&&p[0]<=w&&p[1]>=0&&p[1]<=h)&&ringSize(points)>0&&simplePolygon(points);
  }
  if(!Array.isArray(points)||points.length<3||points.length>(w+1)*(h+1))return false;
  const coord=(n,max)=>Number.isInteger(n)&&n>=0&&n<=max;
  if(!points.every(v=>Array.isArray(v)&&v.length===2&&coord(v[0],w)&&coord(v[1],h)))return false;
  return points.some(v=>v[0]===0)&&points.some(v=>v[1]===0)&&points.some(v=>v[0]===w)&&points.some(v=>v[1]===h)&&simplePolygon(points);
}
function polygonMark(m,vertices){
  const xs=vertices.map(v=>v[0]),ys=vertices.map(v=>v[1]);
  const x=Math.min(...xs),y=Math.min(...ys);
  return {...m,x,y,w:Math.max(...xs)-x,h:Math.max(...ys)-y,oval:false,points:vertices.map(([a,b])=>[a-x,b-y])};
}
function polygonHit(m,p){
  const x=p.x-m.x,y=p.y-m.y;
  if(x<0||y<0||x>m.w||y>m.h)return false;
  let inside=false;
  for(let i=0,j=m.points.length-1;i<m.points.length;j=i++){
    const [a,b]=m.points[j],[u,v]=m.points[i];
    if((b>y)!==(v>y)&&x<a+(u-a)*(y-b)/(v-b))inside=!inside;
  }
  return inside;
}
// Cross the outline at cell-centre height. A concave polygon can have several
// disjoint spans in one row. Keep the label inside a wide part of the shape.
const polygonCache=new WeakMap();
function polygonData(m){
  const points=m.points,cached=polygonCache.get(points);
  if(cached)return cached;
  const cells=new Set();
  let best=-Infinity,label;
  const heights=Array.from({length:m.h},(_,i)=>i+.5);
  // Hand-drawn shapes may fit entirely between two cell centres.
  if(m.freehand){
    const ys=points.map(p=>p[1]),lo=Math.min(...ys),hi=Math.max(...ys);
    for(let j=1;j<12;j++)heights.push(lo+(hi-lo)*j/12);
  }
  for(const [row,y] of heights.entries()){
    const cuts=[];
    for(let i=0,j=points.length-1;i<points.length;j=i++){
      const [a,b]=points[j],[u,v]=points[i];
      if((b>y)!==(v>y))cuts.push(a+(u-a)*(y-b)/(v-b));
    }
    cuts.sort((a,b)=>a-b);
    for(let i=1;i<cuts.length;i+=2){
      const left=cuts[i-1],right=cuts[i],x=(left+right)/2;
      if(row<m.h)for(let col=Math.ceil(left-.5000001);col+.5<=right+1e-7;col++)cells.add(keyOf(col,row));
      let clearance=(right-left)/2;
      for(let j=0,k=points.length-1;j<points.length;k=j++){
        const [a,b]=points[k],[u,v]=points[j],dx=u-a,dy=v-b;
        const t=clamp(((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy),0,1);
        clearance=Math.min(clearance,Math.hypot(x-a-t*dx,y-b-t*dy));
      }
      const score=clearance-.001*Math.hypot(x-m.w/2,y-m.h/2);
      if(score>best){label=[x,y];best=score}
    }
  }
  // A thin triangle can pass between all cell centres.
  if(!label)label=points[0];
  if(!cells.size)cells.add(keyOf(Math.floor(label[0]),Math.floor(label[1])));
  const result={cells,label};
  polygonCache.set(points,result);
  return result;
}

let draftPoints=[];
const pointTool=()=>tool==="prop"&&propShape==="polygon"&&!repeatMark;
function choosePropShape(shape){
  draftPoints=[];
  if(propShape!==shape||shape==="polygon")repeatMark=null;
  propShape=shape;syncMarkup();render();
}
function syncPointControls(){
  if(draftPoints.some(([x,y])=>x>doc.cols||y>doc.rows))draftPoints=[];
  const n=draftPoints.length;
  $("polyActions").hidden=!n;
  $("polyFinish").disabled=n<3;
  $("polyFinish").textContent="Замкнуть · "+n;
  $("undo").disabled=!n&&!historyBack.length;
  $("redo").disabled=!!n||!historyNext.length;
}
function resetPoints(){
  draftPoints=[];syncPointControls();render();
}
function undoPoint(){
  draftPoints.pop();syncPointControls();render();
}
function closePolygon(){
  if(draftPoints.length<3){notify("Поставьте минимум три точки.");return}
  if(!canLink(draftPoints,draftPoints[0],true)){
    notify("Контур пересекает сам себя. Уберите последнюю точку или добавьте ещё одну.");return;
  }
  const m=polygonMark({kind:"prop",num:nextNumber("prop"),terrain:terrainMode},draftPoints);
  if(markOccupied(m,-1)){notify("Внутри контура уже есть другой объект.");return}
  resetPoints();openMark(m,-1);
}
function addPropPoint(node){
  if(draftPoints.length&&sameNode(draftPoints[0],node)){closePolygon();return}
  if(!canLink(draftPoints,node)){notify("Выберите другую точку. Стороны контура не должны пересекаться.");return}
  draftPoints.push(node);syncPointControls();render();
}
function propVertexAt(p){
  if(!p||!pointTool()||draftPoints.length)return null;
  let best=null,dist=Math.min(.34,9/layout.cell);
  layer().marks.forEach((m,index)=>{
    if(!m.points||m.freehand)return;
    m.points.forEach(([x,y],vertex)=>{
      const d=Math.hypot(m.x+x-p.x,m.y+y-p.y);
      if(d<dist){dist=d;best={index,vertex}}
    });
  });
  return best;
}
function dragPropVertex(d,p){
  const points=propOutline(d.mark),next=nodeOf(p);
  d.changed=!sameNode(points[d.vertex],next);
  points[d.vertex]=next;
  d.invalid=d.changed&&!simplePolygon(points);
  d.next=d.changed&&!d.invalid?polygonMark(d.mark,points):d.mark;
}
$("polyUndo").onclick=undoPoint;
$("polyCancel").onclick=resetPoints;
$("polyFinish").onclick=closePolygon;

function drawPointTool(c,l,p){
  if(!pointTool()||aligning||hand||space||!showMarkup)return;
  const active=drag?.mode==="markup"?drag:null;
  const node=hover&&(!drag||active?.point||active?.invalid)?nodeOf(hover):null;
  const points=draftPoints,first=points[0],last=points.at(-1);
  const hit=propVertexAt(hover);
  const ink=terrainMode?"#526411":"#ae4904";
  const radius=clamp(p*.125,3,5);
  c.save();c.lineJoin="round";c.lineCap="round";
  function dot([x,y],color,r=radius){
    c.beginPath();c.arc(x*p,y*p,r,0,TAU);
    c.fillStyle=color;c.fill();c.lineWidth=1.6;c.strokeStyle="white";c.stroke();
  }
  if(!first){
    l.marks.forEach((m,i)=>{
      if(i===active?.index)m=active.next||m;
      if(!m.points||m.freehand)return;
      propOutline(m).forEach((v,j)=>dot(v,i===hit?.index&&j===hit.vertex?"#7660eb":isTerrain(m)?"#526411":"#ae4904"));
    });
    if(node&&!hit)dot(node,active?.invalid?"#d32842":"#7660eb");
  }else{
    const closing=node&&sameNode(node,first);
    const ok=!node||sameNode(last,node)||canLink(points,node,closing);
    c.beginPath();c.moveTo(first[0]*p,first[1]*p);
    for(const [x,y] of points.slice(1))c.lineTo(x*p,y*p);
    c.strokeStyle=ink;c.lineWidth=2.6;c.stroke();
    if(node)c.lineTo(node[0]*p,node[1]*p);
    c.fillStyle=terrainMode?"#b7cd484f":"#ff9a364d";c.fill();
    c.beginPath();c.moveTo(last[0]*p,last[1]*p);
    if(node)c.lineTo(node[0]*p,node[1]*p);
    c.lineWidth=2;c.strokeStyle=ok?ink:"#d32842";c.stroke();
    if(!closing&&points.length>1){
      c.beginPath();c.moveTo((node||last)[0]*p,(node||last)[1]*p);
      c.lineTo(first[0]*p,first[1]*p);c.setLineDash([5,5]);c.strokeStyle=ink;c.stroke();c.setLineDash([]);
    }
    for(const v of points)dot(v,ink);
    if(node&&!closing&&!sameNode(node,last))dot(node,ok?"#7660eb":"#d32842");
    dot(first,"#6952d5",radius+2);
    if(closing)dot(first,"white",radius-2);
  }
  c.restore();
}
