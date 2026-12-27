// PNG is already compressed. Store each file as-is in a UTF-8 ZIP so the
// standalone editor can export multiple levels offline without a dependency.
const zipCRC=Uint32Array.from({length:256},(_,v)=>{
  for(let i=0;i<8;i++)v=(v>>>1)^((v&1)?0xedb88320:0);
  return v;
});
function zipStore(){
  const encoder=new TextEncoder(),files=[],directory=[];
  const now=new Date(),time=(now.getHours()<<11)|(now.getMinutes()<<5)|(now.getSeconds()>>1);
  const date=((now.getFullYear()-1980)<<9)|((now.getMonth()+1)<<5)|now.getDate();
  let offset=0,dirSize=0;
  // Each record has a fixed part followed by a variable-length file name.
  function record(size,name){
    const buffer=new Uint8Array(size+name.length);
    buffer.set(name,size);
    return new DataView(buffer.buffer);
  }
  async function add(filename,blob){
    const name=encoder.encode(filename),size=blob.size;
    if(offset+size+dirSize+98+name.length*2>0xffffffff)throw Error("Архив превышает 4 ГБ. Уменьшите размер клетки или скачайте этажи по отдельности.");
    let crc=0xffffffff;
    for(const byte of new Uint8Array(await blob.arrayBuffer()))crc=zipCRC[(crc^byte)&255]^(crc>>>8);
    const local=record(30,name),entry=record(46,name);
    local.setUint32(0,0x04034b50,true);
    entry.setUint32(0,0x02014b50,true);
    entry.setUint16(4,20,true);
    for(const [header,start] of [[local,4],[entry,6]]){
      header.setUint16(start,20,true);
      header.setUint16(start+2,0x0800,true);
      header.setUint16(start+6,time,true);
      header.setUint16(start+8,date,true);
      header.setUint32(start+10,crc^0xffffffff,true);
      header.setUint32(start+14,size,true);
      header.setUint32(start+18,size,true);
      header.setUint16(start+22,name.length,true);
    }
    entry.setUint32(42,offset,true);
    files.push(local,blob);directory.push(entry);
    offset+=local.byteLength+size;dirSize+=entry.byteLength;
  }
  function finish(){
    const end=new DataView(new ArrayBuffer(22));
    end.setUint32(0,0x06054b50,true);
    end.setUint16(8,directory.length,true);
    end.setUint16(10,directory.length,true);
    end.setUint32(12,dirSize,true);
    end.setUint32(16,offset,true);
    return new Blob([...files,...directory,end],{type:"application/zip"});
  }
  return {add,finish};
}
