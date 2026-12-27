// Directions refer to the curved side. A semicircle reuses the regular circle's
// arc keys and ordinary grid edges along the diameter, including existing openings.
const halfMasks={up:12,right:9,down:3,left:6};
const oppositeSide={up:"down",right:"left",down:"up",left:"right"};
const across=side=>side==="up"||side==="down";
const quadrantBit=s=>1<<Math.floor(4*s[3]/s[4]);
let semiSide="auto";
for(const button of $("semiSides").children)button.onclick=()=>{
  semiSide=button.dataset.side;
  for(const option of $("semiSides").children)option.setAttribute("aria-pressed",option===button);
  $("semiHelp").textContent=semiSide==="auto"?"Протяните основание. Сместите курсор в сторону дуги.":
    "Протяните основание по "+(across(semiSide)?"горизонтали":"вертикали")+". Shift отражает дугу.";
};
function semicircle(x,y,u,v,flip){
  const auto=semiSide==="auto",horizontal=auto?Math.abs(u-x)>=Math.abs(v-y):across(semiSide);
  const delta=horizontal?u-x:v-y,cross=horizontal?v-y:u-x;
  const room={up:y,right:doc.cols-x,down:doc.rows-y,left:x};
  let side=auto?(horizontal?(cross>0?"down":"up"):(cross<0?"left":"right")):semiSide;
  if(auto&&(!cross||!room[side])&&room[side]*2<Math.abs(delta)&&room[oppositeSide[side]]>room[side])side=oppositeSide[side];
  if(flip)side=oppositeSide[side];
  const diameter=Math.min(Math.abs(delta),2*room[side]),d=diameter*Math.sign(delta);
  u=horizontal?x+d:x;v=horizontal?y:y+d;
  const r=diameter/2,cx=(x+u)/2,cy=(y+v)/2;
  const arcs=r?circle(cx,cy,r).filter(s=>quadrantBit(s)&halfMasks[side]):[];
  return {side,cx,cy,r,end:[u,v],segments:[...arcs,...line(x,y,u,v)]};
}
// Integer bounds of the cells touched by each half. An odd diameter reaches
// the middle of the last row or column.
function curveFrame(cx,cy,r,side){
  const x=side==="right"?cx:Math.floor(cx-r),y=side==="down"?cy:Math.floor(cy-r);
  const right=side==="left"?cx:Math.ceil(cx+r),bottom=side==="up"?cy:Math.ceil(cy+r);
  return {x,y,w:right-x,h:bottom-y,cx,cy,r,side};
}
function sameBounds(a,b){return a.x===b.x&&a.y===b.y&&a.w===b.w&&a.h===b.h}
function curveGroups(edges){
  const rings=new Map(),groups=[];
  for(const edge of edges.values()){
    const [x,y,r,,n]=edge.s;
    if(!n)continue;
    const id=[x,y,r].join(",");
    if(!rings.has(id))rings.set(id,{x,y,r,n,parts:[],mask:0});
    const ring=rings.get(id);ring.parts.push(edge);ring.mask|=quadrantBit(edge.s);
  }
  for(const {x,y,r,n,parts,mask} of rings.values()){
    const base=horizontal=>{
      const coords=horizontal?[x-r,y,x+r,y]:[x,y-r,x,y+r];
      return coords.every(Number.isInteger)&&line(...coords).every(s=>edges.has(s.join(",")));
    };
    const add=(side,arcs)=>{
      if(arcs.length)groups.push({...curveFrame(x,y,r,side),arcs,complete:arcs.length===(side?n/2:n)});
    };
    // A shared diameter divides a full ring into two selectable halves.
    const pair=base(true)?["up","down"]:base(false)?["left","right"]:null;
    if(pair){
      for(const side of pair)add(side,parts.filter(e=>quadrantBit(e.s)&halfMasks[side]));
    }else{
      const side=Object.keys(halfMasks).find(k=>halfMasks[k]===mask);
      add(side,parts);
    }
  }
  return groups;
}
function curveCenter(frame,side,diameter){
  const r=diameter/2;
  const cx=side==="left"?frame.x+frame.w:side==="right"?frame.x:frame.x+r;
  const cy=side==="up"?frame.y+frame.h:side==="down"?frame.y:frame.y+r;
  return {cx,cy,r};
}
