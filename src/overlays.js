// Paint the two sides of a curved wall separately in cells crossed by it.
// The saved material still belongs to the side containing the centre of the cell.
function materialBorders(edges){
  const bounds=new Map();
  for(const shape of curveGroups(edges)){
    if(!shape.complete)continue;
    const {cx:a,cy:b,r}=shape;
    const inside=(x,y)=>Math.hypot(x+.5-a,y+.5-b)<=r+1e-7;
    for(let y=shape.y;y<shape.y+shape.h;y++)for(let x=shape.x;x<shape.x+shape.w;x++){
      const dx=Math.abs(x+.5-a),dy=Math.abs(y+.5-b);
      if(Math.hypot(dx+.5,dy+.5)<=r||Math.hypot(Math.max(0,dx-.5),Math.max(0,dy-.5))>=r)continue;
      const k=keyOf(x,y),center=inside(x,y);
      let near=null,dist=Infinity;
      for(let i=x-1;i<=x+1;i++)for(let j=y-1;j<=y+1;j++){
        if(i<0||i>=doc.cols||j<0||j>=doc.rows||inside(i,j)===center)continue;
        if(shape.side&&(across(shape.side)?j<shape.y||j>=shape.y+shape.h:i<shape.x||i>=shape.x+shape.w))continue;
        const d=Math.hypot(i-x,j-y)+Math.abs(Math.hypot(i+.5-a,j+.5-b)-r)*.1;
        if(d<dist){near=keyOf(i,j);dist=d}
      }
      bounds.set(k,{a,b,r,inner:center?k:near,outer:center?near:k});
    }
  }
  return bounds;
}
// A sloping wall cuts through cells. Clip the paint on each side to the
// actual wall, sampling the closest cell centre on that side of the line.
function diagonalBorders(edges){
  const cuts=new Map();
  for(const {s} of edges.values()){
    const [a,b,u,v]=s;
    if(s.length!==4||a===u||b===v)continue;
    const height=x=>b+(x-a)*(v-b)/(u-a);
    const side=(x,y)=>(y-b)*(u-a)-(x-a)*(v-b);
    for(let x=a;x<u;x++){
      const y1=height(x),y2=height(x+1);
      for(let y=Math.floor(Math.min(y1,y2));y<Math.ceil(Math.max(y1,y2));y++){
        const k=keyOf(x,y);
        if(!cuts.has(k))cuts.set(k,[]);
        cuts.get(k).push(side);
      }
    }
  }
  return cuts;
}
function drawCutCell(c,data,k,cuts){
  const x=k%200,y=Math.floor(k/200);
  let pieces=[{points:[[x,y],[x+1,y],[x+1,y+1],[x,y+1]],samples:[]}];
  for(let j=Math.max(0,y-1);j<=Math.min(doc.rows-1,y+1);j++)
    for(let i=Math.max(0,x-1);i<=Math.min(doc.cols-1,x+1);i++)
      pieces[0].samples.push({i,j,d:(i-x)**2+(j-y)**2});
  pieces[0].samples.sort((a,b)=>a.d-b.d);
  for(const side of cuts){
    const next=[];
    for(const {points,samples} of pieces)for(const upper of [true,false]){
      const candidates=samples.filter(({i,j})=>(side(i+.5,j+.5)<=0)===upper);
      if(!candidates.length)continue;
      const poly=[];
      for(let i=0;i<points.length;i++){
        const a=points[i],b=points[(i+1)%points.length],s=side(...a),t=side(...b);
        if(upper?s<=0:s>=0)poly.push(a);
        if(s*t<0)poly.push([a[0]+(b[0]-a[0])*s/(s-t),a[1]+(b[1]-a[1])*s/(s-t)]);
      }
      if(poly.length>=3)next.push({points:poly,samples:candidates});
    }
    pieces=next;
  }
  for(const {points,samples:[{i,j}]} of pieces){
    const value=data.get(keyOf(i,j));
    if(!value)continue;
    c.beginPath();c.moveTo(...points[0]);
    for(let q=1;q<points.length;q++)c.lineTo(...points[q]);
    c.fillStyle=materialFor(value).color;c.fill();
  }
}
function drawTerrain(c,l,stroke){
  const painting=stroke&&tool!=="free";
  if(!l.materials.size&&!painting)return;
  const data=painting?new Map(l.materials):l.materials;
  if(painting)for(const k of stroke.cells)stroke.erase?data.delete(k):data.set(k,material);
  // Movement barriers must not cut seams into the artwork.
  const edges=hasInvisible(l.edges)?new Map([...l.edges].filter(([,e])=>e.t!=="invisible")):l.edges;
  const bounds=materialBorders(edges),cuts=diagonalBorders(edges);
  for(const [k,v] of data){
    if(bounds.has(k)||cuts.has(k))continue;
    c.fillStyle=materialFor(v).color;
    c.fillRect(k%200,Math.floor(k/200),1.001,1.001);
  }
  for(const [k,sides] of cuts)if(!bounds.has(k))drawCutCell(c,data,k,sides);
  for(const [k,{a,b,r,inner,outer}] of bounds){
    const x=k%200,y=Math.floor(k/200);
    for(const side of [outer,inner]){
      if(!data.has(side))continue;
      c.save();c.beginPath();c.rect(x,y,1.001,1.001);c.clip();
      c.beginPath();
      if(side===outer)c.rect(x,y,1.001,1.001);
      c.moveTo(a+r,b);c.arc(a,b,r,0,TAU);
      c.fillStyle=materialFor(data.get(side)).color;c.fill("evenodd");c.restore();
    }
  }
}
function drawTerrainProps(c,l,p,alpha=1,interactive=false){
  const active=interactive&&drag?.mode==="markup"&&drag.next?drag:null;
  c.save();c.scale(p,p);c.globalAlpha=alpha;
  function outline(m){
    const points=propOutline(m);
    c.beginPath();c.moveTo(...points[0]);
    for(const v of points.slice(1))c.lineTo(...v);
    c.closePath();
    if(!m.coating){c.fillStyle="#b7cd484f";c.fill()}
    c.lineJoin="round";c.lineWidth=Math.max(1/p,.07);c.strokeStyle="#526411";c.stroke();
    if(interactive&&tool==="prop"&&p>=16&&!m.points){
      c.lineWidth=.04;c.fillStyle="#d9f36a";
      for(const v of points){c.beginPath();c.arc(...v,.09,0,TAU);c.fill();c.stroke()}
    }
  }
  l.marks.forEach((m,i)=>{if(i!==active?.index&&isTerrain(m))outline(m)});
  if(active&&!active.erase&&isTerrain(active.next))outline(active.next);
  c.restore();
}
function drawCells(c,l,p,alpha=1,interactive=false){
  c.save();c.scale(p,p);c.globalAlpha=alpha;
  const stroke=interactive&&drag?.cells?drag:null;
  function fill(k,col){
    c.fillStyle=col;c.fillRect(k%200,Math.floor(k/200),1.004,1.004);
  }
  drawTerrain(c,l,stroke);
  drawInk(c,l.ink);
  const moving=interactive&&drag?.mode==="markup"&&drag.next?drag:null;
  function coating(m){
    if(!m.coating||m.coating==="base")return;
    c.fillStyle=materialFor(m.coating).color;
    paintArea(c,{rings:[propOutline(m)]});
  }
  l.marks.forEach((m,i)=>{if(i!==moving?.index)coating(m)});
  if(moving&&!moving.erase)coating(moving.next);
  if(interactive&&drag?.ink)drawInkPreview(c,drag);
  c.lineWidth=.055;c.strokeStyle="#008799";c.beginPath();
  function stripes(k){
    const x=k%200,y=Math.floor(k/200);
    fill(k,"#26e9eb55");
    c.moveTo(x,y+.5);c.lineTo(x+.5,y);
    c.moveTo(x+.5,y+1);c.lineTo(x+1,y+.5);
  }
  const prop=interactive&&drag?.mode==="markup"&&!drag.erase&&drag.next?.kind==="prop"?drag.next:null;
  for(const k of l.free){
    if(stroke&&tool!=="surface"&&stroke.cells.has(k))continue;
    if(prop&&covers(prop,k%200,Math.floor(k/200)))continue;
    stripes(k);
  }
  if(stroke?.blocked)for(const k of stroke.cells)if(!stroke.blocked.has(k))stripes(k);
  c.stroke();
  if(stroke&&stroke.erase)for(const k of stroke.cells)fill(k,"#ef42602e");
  c.restore();
  drawTerrainProps(c,l,p,alpha,interactive);
}
function drawMarks(c,l,p,alpha=1,interactive=false){
  c.save();c.globalAlpha=alpha;
  const active=interactive&&drag?.mode==="markup"&&drag.next?drag:null;
  const marks=l.marks.filter((m,i)=>(interactive||m.kind!=="note")&&i!==active?.index);
  if(active&&!active.erase)marks.push(active.next);
  const cell=interactive&&hover&&!hand&&!aligning?cellAt(hover):null;
  c.save();c.scale(p,p);
  if(interactive&&cell&&!drag&&planning.includes(tool)&&tool!=="ink"&&!pointTool()){
    const {x,y}=cell;
    const r=["surface","free","rub"].includes(tool)&&brushMode==="paint"?(+$("brushSize").value-1)/2:0;
    c.strokeStyle="#6851d9";c.lineWidth=1.7/p;c.strokeRect(x-r,y-r,1+r*2,1+r*2);
    const m=marks.find(m=>m.kind==="light"&&covers(m,x,y));
    if(m&&tool==="light"){
      const g=c.createRadialGradient(x+.5,y+.5,0,x+.5,y+.5,m.radius);
      g.addColorStop(0,m.color+"99");g.addColorStop(1,m.color+"00");
      c.fillStyle=g;c.strokeStyle=m.color;c.beginPath();c.arc(x+.5,y+.5,m.radius,0,TAU);c.fill();c.stroke();
    }
  }
  for(const m of marks){
    if(m.kind!=="prop"||isTerrain(m))continue;
    c.beginPath();
    if(m.points){
      const points=propOutline(m);
      c.moveTo(...points[0]);for(const v of points.slice(1))c.lineTo(...v);c.closePath();
    }else if(m.oval)c.ellipse(m.x+m.w/2,m.y+m.h/2,m.w/2-.09,m.h/2-.09,0,0,TAU);
    else c.rect(m.x+.09,m.y+.09,m.w-.18,m.h-.18);
    if(!m.coating){c.fillStyle="#ff9a364d";c.fill()}
    c.lineWidth=.06;c.strokeStyle="#a74804";c.setLineDash([.17,.09]);c.stroke();
  }
  c.restore();c.textAlign="center";c.textBaseline="middle";
  const counts=new Map();
  for(const m of marks){
    let x=m.x+m.w/2,y=m.y+m.h/2;
    if(m.points){const [a,b]=polygonData(m).label;x=m.x+a;y=m.y+b}
    const k=keyOf(Math.floor(x),Math.floor(y));
    const n=counts.get(k)||0;counts.set(k,n+1);
    if(n){x+=x<doc.cols-1?.37:-.37;y+=n===1?-.35:.35}
    if(m.kind==="note"){
      drawNote(c,x,y,p,n);continue;
    }
    const light=m.kind==="light",prop=m.kind==="prop",code=markCode(m);
    const r=(n?.25:light?.325:.35)*p;
    x=clamp(x*p,r+.02*p,(doc.cols-.02)*p-r);y=clamp(y*p,r+.02*p,(doc.rows-.02)*p-r);
    c.beginPath();
    if(prop)c.roundRect(x-r,y-r,2*r,2*r,r*.32);
    else c.arc(x,y,r,0,TAU);
    c.fillStyle=isTerrain(m)?"#485b10":prop?"#963d00":light?"#ffda60":"#214792";c.fill();
    c.strokeStyle=light?"#986111":"#fff";c.lineWidth=.04*p;c.stroke();
    c.fillStyle=light?"#412500":"white";c.font="bold "+r*(code.length>1?1.05:1.32)+"px Arial, sans-serif";
    c.fillText(code,x,y+.045*r,1.71*r);
  }
  c.restore();
}
function markHint(){
  if(pointTool()&&!hand&&!aligning)return draftPoints.length?"Точек — "+draftPoints.length+" · Enter замкнуть · ПКМ убрать точку · Esc отменить":"Щёлкните по узлам сетки или потяните за вершину объекта";
  if(!hover||!showMarkup||drag)return "";
  const {x,y}=cellAt(hover);
  return layer().marks.filter(m=>covers(m,x,y)).map(m=>markCode(m)+" · "+(isTerrain(m)?"Ландшафтный объект · ":"")+(m.kind==="note"?m.title:m.text)).join("  /  ");
}
