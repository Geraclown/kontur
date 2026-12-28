// Trace brush footprints in a temporary alpha mask. Only vector outlines in grid
// units are stored, so project files, PNGs and Foundry share the same coordinates.
function readInk(areas=[],cols,rows,custom){
  if(!Array.isArray(areas)||areas.length>100000)throw Error("ink");
  let count=0;
  return areas.map(({material,rings})=>{
    if(typeof material!=="string"||!(Object.hasOwn(palette,material)||Object.hasOwn(custom,material))||
       !Array.isArray(rings)||!rings.length)throw Error("ink");
    for(const ring of rings){
      if(!Array.isArray(ring)||ring.length<3||(count+=ring.length)>2000000)throw Error("ring");
      for(const p of ring)if(!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)||
        p[0]<0||p[0]>cols||p[1]<0||p[1]>rows)throw Error("ink bounds");
    }
    return {material,rings};
  });
}
const inkCoord=n=>Math.round(n*10000)/10000;
let inkObject=false,inkOutline=false;
const inkWidth=()=>Number($("inkSize").value)/10;
function syncInk(){
  $("paintGround").setAttribute("aria-pressed",!inkObject);
  $("paintObject").setAttribute("aria-pressed",inkObject);
  $("inkStroke").setAttribute("aria-pressed",!inkOutline);
  $("inkFill").setAttribute("aria-pressed",inkOutline);
  $("inkSizeRow").hidden=inkOutline;
  $("inkLabel").textContent=inkWidth()+" кл.";
  const hint=inkOutline?"Обведите область. Она замкнётся автоматически.":"Рисуйте без привязки к клеткам.";
  $("inkHelp").textContent=hint+(inkObject?" Для привязки щёлкните по заливке кисти.":" ПКМ стирает покрытие. Чтобы добавить описание, выберите «Объект» и щёлкните по заливке.");
}
function chooseInk(object){
  inkObject=object;inkOutline=object;
  if(tool!=="ink")selectTool("ink");
  else {syncMarkup();render()}
}
$("paintGround").onclick=$("surfaceInk").onclick=()=>chooseInk(false);
$("paintObject").onclick=$("objectInk").onclick=()=>chooseInk(true);
$("inkStroke").onclick=()=>{inkOutline=false;syncInk();render()};
$("inkFill").onclick=()=>{inkOutline=true;syncInk();render()};
$("inkSize").oninput=()=>{syncInk();render()};
$("inkSize").onchange=()=>$("inkSize").blur();

function inkBox(rings,margin=0){
  let x1=Infinity,y1=Infinity,x2=0,y2=0;
  for(const ring of rings)for(const [x,y] of ring){
    x1=Math.min(x1,x);y1=Math.min(y1,y);x2=Math.max(x2,x);y2=Math.max(y2,y);
  }
  return {x1:Math.max(0,x1-margin),y1:Math.max(0,y1-margin),
    x2:Math.min(doc.cols,x2+margin),y2:Math.min(doc.rows,y2+margin)};
}
function inkPath(c,points){
  c.moveTo(...points[0]);
  for(let i=1;i<points.length;i++)c.lineTo(...points[i]);
}
function paintArea(c,area){
  c.beginPath();
  for(const ring of area.rings){inkPath(c,ring);c.closePath()}
  c.fill("evenodd");
}
function paintGesture(c,d){
  const {points,width,outline}=d;
  c.beginPath();
  if(outline&&points.length>2){
    inkPath(c,points);c.closePath();c.fill();
  }else if(points.length===1){
    c.arc(...points[0],width/2,0,TAU);c.fill();
  }else{
    c.lineWidth=width;c.lineCap="round";c.lineJoin="round";
    inkPath(c,points);c.stroke();
  }
}
// Iterative Douglas–Peucker. A closed ring starts and ends at the same vertex.
function simplifyInk(points,tolerance){
  const last=points.length-1,keep=new Uint8Array(points.length),stack=[0,last];
  keep[0]=1;
  while(stack.length){
    const end=stack.pop(),start=stack.pop(),[x,y]=points[start],[u,v]=points[end];
    const a=u-x,b=v-y,len=a*a+b*b;
    let best=tolerance*tolerance,at=-1;
    for(let i=start+1;i<end;i++){
      const dx=points[i][0]-x,dy=points[i][1]-y;
      const t=len?clamp((dx*a+dy*b)/len,0,1):0;
      const dist=(dx-a*t)**2+(dy-b*t)**2;
      if(dist>best){best=dist;at=i}
    }
    if(at!==-1){keep[at]=1;stack.push(start,at,at,end)}
  }
  return points.filter((_,i)=>keep[i]);
}
function traceInk({x1,y1,x2,y2},paint){
  if(x2<=x1||y2<=y1)return [];
  const scale=Math.min(64,2200/Math.max(x2-x1,y2-y1));
  const canvas=document.createElement("canvas"),w=canvas.width=Math.ceil((x2-x1)*scale)+2,h=canvas.height=Math.ceil((y2-y1)*scale)+2;
  const c=canvas.getContext("2d",{willReadFrequently:true});
  c.setTransform(scale,0,0,scale,1-x1*scale,1-y1*scale);
  c.beginPath();c.rect(x1,y1,x2-x1,y2-y1);c.clip();
  paint(c);
  const data=c.getImageData(0,0,w,h).data;
  canvas.width=canvas.height=1;
  const inside=k=>data[k*4+3]>=128;
  // Directed boundary edges. Keeping the filled pixel to the right separates
  // diagonally touching islands. Inner loops become holes in the even-odd fill.
  const edges=new Map();
  function edge(i,d){edges.set(i,(edges.get(i)||0)|(1<<d))}
  for(let y=1;y<h-1;y++)for(let k=y*w+1;k<(y+1)*w-1;k++)if(inside(k)){
    if(!inside(k-w))edge(k,0);
    if(!inside(k+1))edge(k+1,1);
    if(!inside(k+w))edge(k+1+w,2);
    if(!inside(k-1))edge(k+w,3);
  }
  const rings=[],step=[1,w,-1,-w];
  while(edges.size){
    const first=edges.keys().next().value,points=[];
    let i=first,dir=0;
    do{
      const options=edges.get(i);
      if(!options)break;
      points.push([i%w,Math.floor(i/w)]);
      for(const turn of [1,0,3,2]){
        const d=(dir+turn)%4;
        if(options&(1<<d)){dir=d;break}
      }
      const rest=options^(1<<dir);
      if(rest)edges.set(i,rest);else edges.delete(i);
      i+=step[dir];
    }while(i!==first);
    if(i!==first)continue;
    points.push(points[0]);
    const path=simplifyInk(points,Math.max(.9,scale*.025));
    if(path.length>=3)rings.push(path.map(([x,y])=>[inkCoord(Math.min(x2,x1+(x-1)/scale)),inkCoord(Math.min(y2,y1+(y-1)/scale))]));
  }
  return rings;
}
function eraseAreas(areas,box,erase){
  const kept=[];
  let changed=false;
  for(const area of areas){
    const b=inkBox(area.rings);
    if(b.x2<box.x1||b.x1>box.x2||b.y2<box.y1||b.y1>box.y2){kept.push(area);continue}
    const rings=traceInk(b,c=>{
      paintArea(c,area);c.globalCompositeOperation="destination-out";erase(c);
    });
    changed=true;
    if(rings.length)kept.push({...area,rings});
  }
  return changed?kept:areas;
}
function cropInk(areas,cols,rows){
  if(cols>=doc.cols&&rows>=doc.rows)return areas;
  const out=[];
  let changed=false;
  for(const area of areas){
    const b=inkBox(area.rings);
    if(b.x2<=cols&&b.y2<=rows){out.push(area);continue}
    changed=true;
    b.x2=Math.min(cols,b.x2);b.y2=Math.min(rows,b.y2);
    const rings=traceInk(b,c=>paintArea(c,area));
    if(rings.length)out.push({...area,rings});
  }
  return changed?out:areas;
}
function drawInk(c,areas){
  for(const area of areas){
    c.fillStyle=materialFor(area.material).color;
    paintArea(c,area);
  }
}
function drawInkPreview(c,d){
  c.save();
  const col=d.erase?"#ee4a5e":d.object?(terrainMode?"#849828":"#eb882b"):materialFor(d.material).color;
  c.fillStyle=c.strokeStyle=col;c.globalAlpha*=(d.erase||d.object) ? .55 : 1;
  paintGesture(c,d);
  if(d.outline){
    c.beginPath();inkPath(c,d.points);c.closePath();
    c.lineWidth=.055;c.strokeStyle=d.object?"#7b420d":"#3d418b";c.stroke();
  }
  c.restore();
}
function drawInkCursor(c,p){
  const erase=!!drag?.erase;
  c.save();c.beginPath();
  c.arc(hover.x*p,hover.y*p,inkOutline&&!erase?4:Math.max(2,inkWidth()*p/2),0,TAU);
  if(!erase){c.fillStyle=inkObject?"#eb882b":materialFor(material).color;c.globalAlpha=.45;c.fill()}
  c.globalAlpha=1;c.strokeStyle="#fff";c.lineWidth=2.5;c.stroke();
  c.strokeStyle="#20212a";c.lineWidth=1;c.stroke();c.restore();
}
function beginInk(d,p){
  d.ink=true;d.object=inkObject;d.material=material;d.outline=inkOutline&&!d.erase;
  d.width=d.outline ? .08 : inkWidth();d.points=[];
  moveInk(d,p);
}
function moveInk(d,p){
  const x=inkCoord(p.x),y=inkCoord(p.y),last=d.points.at(-1);
  if(last&&Math.hypot(x-last[0],y-last[1])*layout.cell<.6)return;
  d.points.push([x,y]);
}

function ringSize(points){
  let sum=0;
  for(let i=0,j=points.length-1;i<points.length;j=i++)sum+=points[j][0]*points[i][1]-points[i][0]*points[j][1];
  return sum/2;
}
function atInk(points,p){return polygonHit({points,x:0,y:0,w:doc.cols,h:doc.rows},p)}
function materialContour(p){
  const areas=layer().ink;
  const hit=areas.findLast(a=>a.rings.filter(r=>atInk(r,p)).length%2);
  if(!hit)return null;
  // Composite overlapping strokes of the same material, respecting later paint.
  const matching=areas.filter(a=>a.material===hit.material);
  const box=inkBox(matching.flatMap(a=>a.rings));
  const rings=traceInk(box,c=>{
    for(const area of areas){
      c.globalCompositeOperation=area.material===hit.material?"source-over":"destination-out";
      paintArea(c,area);
    }
  });
  return rings.filter(r=>ringSize(r)>0&&atInk(r,p)).sort((a,b)=>ringSize(a)-ringSize(b))[0];
}
function openInkObject(ring,fromPaint=false){
  // Limit wall count for sprawling outlines and remove sub-pixel loops.
  let tol=.045,points=ring;
  while(points.length>256||(points.length>=3&&!simplePolygon(points))){
    points=simplifyInk([...ring,ring[0]],tol);
    tol*=1.5;
  }
  if(points.length<3||ringSize(points)<.01){notify("Обведите область покрупнее.");return}
  const b=inkBox([points]),x=Math.floor(b.x1),y=Math.floor(b.y1);
  const m={kind:"prop",num:nextNumber("prop"),terrain:terrainMode,freehand:true,coating:fromPaint?"base":"",x,y,
    w:Math.ceil(b.x2)-x,h:Math.ceil(b.y2)-y,points:points.map(([a,b])=>[inkCoord(a-x),inkCoord(b-y)])};
  if(markOccupied(m,-1)){notify("Здесь уже есть объект. Чтобы изменить его, щёлкните по нему.");return}
  openMark(m,-1);
}
function finishInk(d){
  const l=layer(),p=d.origin;
  if(d.object&&!d.erase&&d.points.every(([x,y])=>Math.hypot(p.x-x,p.y-y)*layout.cell<=3)){
    const index=l.marks.findIndex(m=>m.kind==="prop"&&(m.points?polygonHit(m,p):covers(m,Math.floor(p.x),Math.floor(p.y))));
    if(index!==-1){openMark(l.marks[index],index);return}
    const ring=materialContour(p);
    if(ring){openInkObject(ring,true);return}
    if(d.outline){notify("Обведите объект или щёлкните по области, нарисованной кистью.");return}
  }
  const box=inkBox([d.points],d.outline?0:d.width/2);
  if(d.erase){
    const ink=eraseAreas(l.ink,box,c=>paintGesture(c,d));
    if(ink!==l.ink)editLayer({ink});
    return;
  }
  if(d.outline&&d.points.length<3){notify("Обведите область или выберите «Мазок».");return}
  const rings=traceInk(box,c=>paintGesture(c,d));
  if(!rings.length){notify("Обведите область пошире или выберите «Мазок».");return}
  if(d.object){
    const outer=rings.filter(r=>ringSize(r)>0);
    if(outer.length!==1){notify("Обведите один цельный объект без самопересечений.");return}
    openInkObject(outer[0]);return;
  }
  editLayer({ink:[...l.ink,{material:d.material,rings}]});
}
