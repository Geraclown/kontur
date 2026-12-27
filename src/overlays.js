// Paint the two sides of a curved wall separately in cells crossed by it.
// The saved material still belongs to the side containing the centre of the cell.
function materialBorders(edges){
  const arcs=new Map(),bounds=new Map();
  for(const {s} of edges.values()){
    if(s.length!==5)continue;
    const key=s.slice(0,3).join(",");
    if(!arcs.has(key))arcs.set(key,{s,count:0});
    arcs.get(key).count++;
  }
  for(const {s:[a,b,r,,n],count} of arcs.values()){
    if(count!==n)continue;
    const inside=(x,y)=>Math.hypot(x+.5-a,y+.5-b)<r;
    for(let y=b-r;y<b+r;y++)for(let x=a-r;x<a+r;x++){
      const dx=Math.abs(x+.5-a),dy=Math.abs(y+.5-b);
      if(Math.hypot(dx+.5,dy+.5)<=r||Math.hypot(Math.max(0,dx-.5),Math.max(0,dy-.5))>=r)continue;
      const k=keyOf(x,y),center=inside(x,y);
      let near=null,dist=Infinity;
      for(let i=x-1;i<=x+1;i++)for(let j=y-1;j<=y+1;j++){
        if(i<0||i>=doc.cols||j<0||j>=doc.rows||inside(i,j)===center)continue;
        const d=Math.hypot(i-x,j-y)+Math.abs(Math.hypot(i+.5-a,j+.5-b)-r)*.1;
        if(d<dist){near=keyOf(i,j);dist=d}
      }
      bounds.set(k,{a,b,r,inner:center?k:near,outer:center?near:k});
    }
  }
  return bounds;
}
function drawTerrain(c,l,stroke){
  const painting=stroke&&tool!=="free";
  if(!l.materials.size&&!painting)return;
  const data=painting?new Map(l.materials):l.materials;
  if(painting)for(const k of stroke.cells)stroke.erase?data.delete(k):data.set(k,material);
  const bounds=materialBorders(l.edges);
  for(const [k,v] of data){
    if(bounds.has(k))continue;
    c.fillStyle=materialFor(v).color;
    c.fillRect(k%200,Math.floor(k/200),1.001,1.001);
  }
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
function drawCells(c,l,p,alpha=1,interactive=false){
  c.save();c.scale(p,p);c.globalAlpha=alpha;
  const stroke=interactive&&drag?.cells?drag:null;
  function fill(k,col){
    c.fillStyle=col;c.fillRect(k%200,Math.floor(k/200),1.004,1.004);
  }
  drawTerrain(c,l,stroke);
  c.lineWidth=.055;c.strokeStyle="#008799";c.beginPath();
  function stripes(k){
    const x=k%200,y=Math.floor(k/200);
    fill(k,"#26e9eb55");
    c.moveTo(x,y+.5);c.lineTo(x+.5,y);
    c.moveTo(x+.5,y+1);c.lineTo(x+1,y+.5);
  }
  for(const k of l.free)if(!(stroke&&tool!=="surface"&&stroke.cells.has(k)))stripes(k);
  if(stroke&&tool==="free"&&!stroke.erase)for(const k of stroke.cells)stripes(k);
  c.stroke();
  if(stroke&&stroke.erase)for(const k of stroke.cells)fill(k,"#ef42602e");
  c.restore();
}
function drawMarks(c,l,p,alpha=1,interactive=false){
  c.save();c.globalAlpha=alpha;
  const active=interactive&&drag?.mode==="markup"&&drag.next?drag:null;
  const marks=l.marks.filter((m,i)=>(interactive||m.kind!=="note")&&i!==active?.index);
  if(active&&!active.erase)marks.push(active.next);
  const cell=interactive&&hover&&!hand&&!aligning?cellAt(hover):null;
  c.save();c.scale(p,p);
  if(interactive&&cell&&!drag&&planning.includes(tool)){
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
    if(m.kind!=="prop")continue;
    c.beginPath();
    if(m.oval)c.ellipse(m.x+m.w/2,m.y+m.h/2,m.w/2-.09,m.h/2-.09,0,0,TAU);
    else c.rect(m.x+.09,m.y+.09,m.w-.18,m.h-.18);
    c.fillStyle="#ff9a364d";c.fill();c.lineWidth=.06;c.strokeStyle="#a74804";c.setLineDash([.17,.09]);c.stroke();
  }
  c.restore();c.textAlign="center";c.textBaseline="middle";
  const counts=new Map();
  for(const m of marks){
    let x=m.x+m.w/2,y=m.y+m.h/2;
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
    c.fillStyle=prop?"#963d00":light?"#ffda60":"#214792";c.fill();
    c.strokeStyle=light?"#986111":"#fff";c.lineWidth=.04*p;c.stroke();
    c.fillStyle=light?"#412500":"white";c.font="bold "+r*(code.length>1?1.05:1.32)+"px Arial, sans-serif";
    c.fillText(code,x,y+.045*r,1.71*r);
  }
  c.restore();
}
function markHint(){
  if(!hover||!showMarkup||drag)return "";
  const {x,y}=cellAt(hover);
  return layer().marks.filter(m=>covers(m,x,y)).map(m=>markCode(m)+" · "+(m.kind==="note"?m.title:m.text)).join("  /  ");
}
