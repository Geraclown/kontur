function currentTransform(){
  const {x,y,scale}=underlay;
  return {x,y,scale};
}
function recordAdjustment(change){
  const stack=underlay.changes;
  stack.push(change);
  let bytes=0;
  for(let i=stack.length-1;i>=0;i--){
    bytes+=stack[i].before?.data.byteLength||0;
    if((bytes>48000000||stack.length-i>40)&&i<stack.length-1){stack.splice(0,i+1);break}
  }
  $("revert").disabled=false;
}
$("revert").onclick=()=>{
  const prev=underlay.changes.pop();
  if(!prev)return;
  if(prev.before)underlay.edited.getContext("2d").putImageData(prev.before,prev.left,prev.top);
  else Object.assign(underlay,prev);
  updateImageUI();render();
};
function targetPoint(p,alt){
  const [x,y]=nodeOf(p);
  return !alt&&Math.hypot(x-p.x,y-p.y)<.32?{x,y}:p;
}
function rangeOf(d){
  const delta=Math.hypot(d.origin.x-d.target.x,d.origin.y-d.target.y);
  return {delta,radius:Math.max(2.5,delta*2.25)};
}
function drawPull(c,d,p){
  const {radius}=rangeOf(d);
  const x=d.target.x*p,y=d.target.y*p;
  c.save();
  c.fillStyle="#a080ff21";c.strokeStyle="#8061ef";c.lineWidth=1.5;c.setLineDash([6,4]);
  c.beginPath();c.arc(x,y,radius*p,0,TAU);c.fill();c.stroke();
  c.setLineDash([]);c.lineWidth=2;
  c.beginPath();c.moveTo(d.origin.x*p,d.origin.y*p);c.lineTo(x,y);c.stroke();
  c.beginPath();c.arc(x,y,5,0,TAU);c.strokeStyle="white";c.fillStyle="#7153e6";c.fill();c.stroke();c.restore();
}
function applyPull(d){
  const r=underlay,{delta,radius}=rangeOf(d);
  if(Math.hypot(d.origin.mx-d.lastPointerX,d.origin.my-d.lastPointerY)<3||delta<.002)return;
  if(delta>3){notify("Для большой коррекции сначала сдвиньте фон. Локальная правка — до 3 клеток.");return}
  const w=r.image.naturalWidth,h=r.image.naturalHeight;
  const sx=w/(doc.cols*r.scale),sy=h/(doc.rows*r.scale);
  const cx=(d.target.x-doc.cols/2-r.x)*sx+w/2,cy=(d.target.y-doc.rows/2-r.y)*sy+h/2;
  const dx=(d.target.x-d.origin.x)*sx,dy=(d.target.y-d.origin.y)*sy;
  const rx=radius*sx,ry=radius*sy;
  if(cx<0||cy<0||cx>=w||cy>=h||cx-dx<0||cy-dy<0||cx-dx>=w||cy-dy>=h){
    notify("Обе точки должны лежать внутри фона.");return;
  }
  const left=Math.max(0,Math.floor(cx-rx)-1),top=Math.max(0,Math.floor(cy-ry)-1);
  const width=Math.min(w,Math.ceil(cx+rx)+2)-left,height=Math.min(h,Math.ceil(cy+ry)+2)-top;
  if(width*height>14000000||w*h>67108864||Math.max(w,h)>16384){
    notify("Картинка слишком велика для локальной правки. Уменьшите её разрешение.");return;
  }
  try{
    if(!r.edited){
      const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;
      const context=canvas.getContext("2d",{willReadFrequently:true});
      context.drawImage(r.image,0,0);
      r.edited=canvas;
    }
    const context=r.edited.getContext("2d");
    const before=context.getImageData(left,top,width,height);
    const result=new ImageData(new Uint8ClampedArray(before.data),width,height);
    const pixels=before.data,out=result.data;
    // Inverse mapping with compact support. Both value and slope vanish at the rim.
    for(let y=0;y<height;y++){
      const yy=((y+top+.5-cy)/ry)**2;
      if(yy>=1)continue;
      for(let x=0;x<width;x++){
        const v=1-yy-((x+left+.5-cx)/rx)**2;
        if(v<=0)continue;
        const ix=clamp(x-dx*v*v,0,width-1),iy=clamp(y-dy*v*v,0,height-1);
        const x0=Math.floor(ix),y0=Math.floor(iy);
        const i=(y*width+x)*4,a=(y0*width+x0)*4,b=x0<width-1?a+4:a;
        const stride=y0<height-1?width*4:0,fx=ix-x0,fy=iy-y0;
        for(let k=0;k<4;k++){
          out[i+k]=(pixels[a+k]*(1-fx)+pixels[b+k]*fx)*(1-fy)+
            (pixels[a+stride+k]*(1-fx)+pixels[b+stride+k]*fx)*fy;
        }
      }
    }
    context.putImageData(result,left,top);
    recordAdjustment({before,left,top});render();
  }catch{notify("Не удалось применить правку. Попробуйте изображение меньшего размера.")}
}
