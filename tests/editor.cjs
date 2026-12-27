// Optional browser regression check. The editor itself has no dependencies.
const {chromium}=require("playwright");
const fs=require("node:fs");
const path=require("node:path");
const {pathToFileURL}=require("node:url");
const assert=require("node:assert/strict");

// The offline exporter stores PNGs and text uncompressed, with UTF-8 names.
function readArchive(bytes){
  const files=new Map();
  let pos=0;
  while(bytes.readUInt32LE(pos)===0x04034b50){
    assert.equal(bytes.readUInt16LE(pos+6),0x800);
    assert.equal(bytes.readUInt16LE(pos+8),0);
    const start=pos+30+bytes.readUInt16LE(pos+26);
    const end=start+bytes.readUInt32LE(pos+18);
    files.set(bytes.toString("utf8",pos+30,start),bytes.subarray(start,end));
    pos=end;
  }
  assert.equal(bytes.readUInt32LE(pos),0x02014b50);
  assert.equal(bytes.readUInt32LE(bytes.length-22),0x06054b50);
  assert.equal(bytes.readUInt16LE(bytes.length-12),files.size);
  return files;
}

async function check(browser){
  const page=await browser.newPage({viewport:{width:1366,height:850},offline:true});
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.setDefaultTimeout(5000);
  await page.goto(pathToFileURL(path.resolve(__dirname,"../docs/index.html")).href);
  const click=id=>page.click("#"+id);
  const tool=t=>page.click('[data-tool="'+t+'"]');
  const point=(x,y)=>page.evaluate(([x,y])=>{
    geometry();
    const r=board.getBoundingClientRect();
    return [r.x+layout.left+x*layout.cell,r.y+layout.top+y*layout.cell];
  },[x,y]);
  async function draw(x,y,u=x,v=y,button="left"){
    await page.mouse.move(...await point(x,y));
    await page.mouse.down({button});
    await page.mouse.move(...await point(u,v),{steps:5});
    await page.mouse.up({button});
  }
  const snapshot=()=>page.evaluate(()=>JSON.parse(encode(doc)));
  const plan=()=>page.evaluate(()=>sceneData());
  const initial=await plan();
  assert.equal(initial.walls.length,190);
  assert.equal(initial.walls.filter(w=>w.door===1).length,11);
  assert.equal(await page.evaluate(()=>{
    const {levels,gridType,description,...data}=JSON.parse(encode(doc));
    const old=decode(JSON.stringify({...data,format:"kontur-1",edges:levels[0].edges}));
    return old.gridType===1&&old.description===""&&layer(old).edges.size;
  }),178);

  await click("markTab");
  await draw(4.5,4.5);await page.fill("#markText","Дозорная башня");
  await click("duplicateMark");await draw(27.5,4.5);
  assert.deepEqual((await snapshot()).levels[0].marks.map(m=>m.num),[1,1]);
  await tool("surface");await page.click('[data-brush="fill"]');await draw(4.5,5.5);
  assert.equal((await snapshot()).levels[0].materials.length,32);
  await page.click('#materials [data-material="gravel"]');await page.click('[data-brush="paint"]');
  await draw(1.5,9.5);
  assert.ok((await snapshot()).levels[0].materials.some(([,id])=>id==="gravel"));
  await tool("free");await page.click('[data-brush="box"]');await draw(15.5,6.5,16.5,17.5);
  const beforeProp=await snapshot();
  assert.equal(beforeProp.levels[0].free.length,24);
  await tool("prop");await draw(16.5,9.5);
  assert.ok(await page.isVisible("#markBox"));
  await page.keyboard.press("Escape");
  assert.deepEqual(await snapshot(),beforeProp);
  await draw(16.5,9.5,17.5,10.5);await page.fill("#markText","Сундук");await click("duplicateMark");
  const placed=await snapshot();
  const key=(x,y)=>y*200+x;
  assert.deepEqual(placed.levels[0].free,beforeProp.levels[0].free.filter(k=>k!==key(16,9)&&k!==key(16,10)));
  await draw(14.5,12.5);await page.keyboard.press("Escape");
  assert.equal((await snapshot()).levels[0].free.length,20);
  await click("undo");assert.deepEqual(await snapshot(),placed);
  await draw(16.5,9.5,15.5,12.5);
  const moved=await snapshot();
  assert.equal(moved.levels[0].free.length,18);
  assert.deepEqual(moved.levels[0].materials,beforeProp.levels[0].materials);
  await tool("free");await draw(15.5,12.5,16.5,13.5);
  assert.deepEqual(await snapshot(),moved);
  await click("undo");assert.deepEqual(await snapshot(),placed);
  await click("planTab");await tool("select");await draw(16,9,18,11);await draw(17,10,16,13);
  assert.deepEqual(await snapshot(),moved);
  await click("undo");assert.deepEqual(await snapshot(),placed);
  await click("undo");assert.deepEqual(await snapshot(),beforeProp);
  await click("markTab");await tool("prop");
  await draw(12.5,8.5,13.5,9.5);await page.fill("#markText","Алтарь");await click("applyMark");
  await tool("light");await draw(14.5,6.5);await page.fill("#markText","Кристалл");
  await click("duplicateMark");await draw(17.5,6.5);
  await click("planTab");await tool("secret");await draw(13.5,2);
  await click("export");
  const prompt=await page.inputValue("#prompt");
  assert.match(prompt,/переходы между материалами плавными и естественными/);
  assert.match(prompt,/#94899f — гравий — россыпь мелких камешков/);
  for(const label of ["Дозорная башня","Алтарь","Кристалл","штриховка","камень"])assert.ok(prompt.includes(label));
  assert.deepEqual(await page.evaluate(()=>Array.from(outputCanvas("plan").getContext("2d")
    .getImageData(1350,200,1,1).data)),[0,0,0,255]);
  await click("inkMarks");assert.ok(!(await page.inputValue("#prompt")).includes("Алтарь"));
  assert.doesNotMatch(await page.inputValue("#prompt"),/гравий/);
  await click("inkMarks");assert.equal(await page.inputValue("#prompt"),prompt);
  await page.keyboard.press("Escape");
  await click("addLevel");await click("duplicateLevel");await click("applyLevel");
  await tool("select");await draw(4.5,4.5);
  await draw(5.5,5.5,6.5,6.5);await draw(9,9,10,11);
  const saved=await snapshot();
  assert.equal(saved.levels[0].marks[0].x,4);
  assert.ok(saved.levels[1].edges.some(e=>e.length===6&&e[1]===7&&e[2]===7&&e[3]===4));
  await page.reload();assert.deepEqual(await snapshot(),saved);
  const scene=await plan();
  assert.equal(scene.levels.length,2);
  assert.equal(scene.levels[1].elevation.bottom,20);
  assert.equal(scene.lights.length,4);
  assert.equal(scene.walls.filter(w=>w.door===2).length,2);
  for(const l of scene.levels)assert.equal(scene.lights.filter(m=>m.levels.includes(l._id)).length,2);

  await click("markTab");await tool("surface");
  await click("addMaterial");
  await page.fill("#materialName","Обсидиан");
  await page.fill("#materialDescription","Чёрный камень с золотыми прожилками.");
  await page.fill("#materialHex","#BFC4CE");
  await click("applyMaterial");
  assert.ok(await page.isVisible("#materialBox"));
  await page.fill("#materialHex","#438DA0");
  await click("applyMaterial");
  await draw(1.5,1.5);
  const painted=await snapshot();
  assert.equal(painted.customMaterials.custom1.color,"#438da0");
  await page.reload();assert.deepEqual(await snapshot(),painted);
  await click("export");
  assert.ok((await page.inputValue("#prompt")).includes("#438da0 — Обсидиан — Чёрный камень с золотыми прожилками."));
  const pixel=()=>page.evaluate(()=>Array.from(outputCanvas("plan").getContext("2d").getImageData(150,150,1,1).data));
  assert.deepEqual(await pixel(),[67,141,160,255]);
  await page.keyboard.press("Escape");
  await click("markTab");await tool("surface");
  await page.click("#customMaterials .icon");await page.fill("#materialColor","#cc5544");await click("applyMaterial");
  assert.deepEqual(await pixel(),[204,85,68,255]);
  await page.click("#customMaterials .icon");await click("deleteMaterial");await click("accept");
  assert.deepEqual(await pixel(),[255,255,255,255]);
  await click("undo");assert.deepEqual(await pixel(),[204,85,68,255]);
  assert.deepEqual(await plan(),scene);
  // Compare the marked cell. Antialiasing along distant arcs can vary across canvas readbacks.
  const template=()=>page.evaluate(()=>{
    const patch=document.createElement("canvas");
    patch.width=patch.height=100;
    patch.getContext("2d").drawImage(outputCanvas("plan"),-100,-100);
    return patch.toDataURL();
  });
  const withoutNotes=await template();
  await tool("note");await draw(1.5,1.5);
  await page.fill("#noteTitle","Тайник");
  await page.fill("#noteBody","Рука в стене держит ключ.");
  await page.selectOption("#noteIcon","chest");
  await click("applyNote");
  assert.ok(await template()===withoutNotes,"The note must stay out of the PNG");
  await draw(1.5,1.5,2.5,1.5);
  const withNotes=await snapshot();
  const note=withNotes.levels[withNotes.active].marks.find(m=>m.kind==="note");
  assert.equal(note.x,2);assert.equal(note.icon,"chest");
  await page.reload();assert.deepEqual(await snapshot(),withNotes);
  assert.deepEqual(await plan(),scene);
  await click("export");
  assert.doesNotMatch(await page.inputValue("#prompt"),/Тайник|держит ключ/);
  await click("sceneTab");await click("jumpNotes");
  const macro=await page.inputValue("#notesScript");
  assert.doesNotMatch(macro,/Тайник|держит ключ/);
  assert.match(macro,/JournalEntry\.create/);
  assert.match(macro,/createEmbeddedDocuments\("Note"/);
  await page.keyboard.press("Escape");
  await click("new");await click("accept");
  await draw(2,9,7,12);
  assert.ok((await plan()).walls.some(w=>w.c.join()==="200,900,700,1200"));
  await tool("door");await draw(6.5,1);
  await page.keyboard.press("9");await page.click('[data-side="down"]');
  await draw(3,1,10,1);
  const half=await snapshot();
  assert.ok(half.levels[0].edges.some(e=>e.join()==="door,6,1,7,1"));
  assert.equal(half.levels[0].edges.filter(e=>e.length===6).length,10);
  await page.reload();assert.deepEqual(await snapshot(),half);
  await tool("select");await draw(6.5,2.5);
  assert.deepEqual(await page.evaluate(()=>[selection.w,selection.h,selection.shape.side]),[7,4,"down"]);
  await draw(6.5,2.5,7.5,3.5);
  assert.ok((await plan()).walls.some(w=>w.door===1&&w.c.join()==="700,200,800,200"));
  await page.keyboard.press("Escape");await tool("semi");await draw(13,6,19,5);
  assert.ok(await page.evaluate(()=>curveGroups(layer().edges).some(g=>g.side==="up"&&g.complete)));
  await tool("rect");await draw(15,10,21,16);await tool("wall");await draw(15,10,21,16);
  assert.deepEqual(await page.evaluate(()=>[enclosed({x:16,y:14}).cells.size,enclosed({x:19,y:11}).cells.size]),[15,21]);

  await click("help");await click("annotated");await click("accept");
  await page.selectOption("#level","1");
  await click("export");
  assert.equal(await page.inputValue("#exportScope"),"all");
  assert.equal(await page.locator("#floorPreviews canvas").count(),2);
  const description="Зимняя крепость. Медные фонари.";
  await page.fill("#commonDescription",description);
  const combined=await page.inputValue("#prompt")+"\nПокажи сумерки.";
  assert.equal(combined.match(/переходы между материалами/g).length,1);
  assert.doesNotMatch(combined,/гравий/);
  for(const label of ["Оружейная","Кристалл",description])assert.ok(combined.includes(label));
  await page.fill("#prompt",combined);
  await page.locator("#floorPreviews button").first().click();
  assert.equal(await page.inputValue("#exportScope"),"0");
  assert.doesNotMatch(await page.inputValue("#prompt"),/Кристалл/);
  assert.ok((await page.inputValue("#prompt")).includes(description));
  await page.selectOption("#exportScope","1");
  assert.doesNotMatch(await page.inputValue("#prompt"),/Оружейная/);
  assert.match(await page.inputValue("#prompt"),/Кристалл/);
  await page.selectOption("#exportScope","all");
  const [zip]=await Promise.all([page.waitForEvent("download"),click("savePng")]);
  const files=readArchive(fs.readFileSync(await zip.path()));
  assert.equal(files.size,3);
  assert.equal(files.get("prompt.txt").toString(),combined);
  for(const name of ["01-Этаж 1.plan.png","02-Этаж 2 · Башни.plan.png"]){
    assert.ok(combined.includes(name));
    const png=files.get(name);
    assert.equal(png.readUInt32BE(16),3200);assert.equal(png.readUInt32BE(20),2000);
  }
  assert.equal((await snapshot()).active,1);
  await page.selectOption("#level","0");
  const square=await plan();
  for(const type of [2,3,4,5]){
    await page.selectOption("#gridType",String(type));
    assert.deepEqual(await plan(),{...square,grid:{...square.grid,type}});
    const {x,y}=await page.evaluate(t=>hexGeometry(0,0,t,100),type);
    const across=type%2?50:0;
    assert.deepEqual([x,y],type<4?[across,100/Math.sqrt(3)]:[100/Math.sqrt(3),across]);
    const doors=await page.evaluate(()=>checkHexDoors(layer(),doc.gridType));
    assert.equal(doors.total,11);
    assert.equal(doors.flagged.length,[2,2,0,1][type-2]);
  }
  await page.keyboard.press("h");assert.equal(await page.getAttribute("#showDraft","aria-pressed"),"true");
  assert.equal((await plan()).grid.type,5);
  await click("export");await click("sceneTab");
  await page.fill("#distance","2.5");await page.selectOption("#sceneGridType","2");
  assert.equal(await page.inputValue("#distance"),"2.5");
  assert.ok(await page.isVisible("#hexCanvas"));
  assert.match(await page.textContent("#hexExplanation"),/9 из 11/);
  const [download]=await Promise.all([page.waitForEvent("download"),click("saveScene")]);
  const result=JSON.parse(fs.readFileSync(await download.path(),"utf8"));
  assert.equal(result.grid.type,2);assert.equal(result.grid.distance,2.5);
  assert.deepEqual(result.walls,square.walls);
  await page.reload();
  assert.equal((await snapshot()).description,description);
  assert.equal(await page.inputValue("#gridType"),"2");
  const legacy=await snapshot();
  legacy.customMaterials.custom1={name:"Сланец",color:"#94899f",description:""};
  legacy.levels[0].materials.push([0,"custom1"]);
  await page.evaluate(data=>newPlan(decode(JSON.stringify(data))),legacy);
  await page.reload();
  assert.deepEqual(await snapshot(),legacy);
  assert.notEqual(await page.evaluate(()=>materialFor("gravel").color),"#94899f");

  await click("new");await click("accept");await click("markTab");await tool("prop");
  await draw(3.5,3.5,5.5,4.5);await page.fill("#markText","Штабель дров");await click("applyMark");
  assert.equal((await plan()).walls.length,0);
  await draw(4.5,4.5);await click("terrainMark");await click("applyMark");
  const rectangle=await plan();
  assert.equal(rectangle.walls.length,4);
  assert.ok(rectangle.walls.some(w=>w.c.join()==="300,300,600,300"));
  await click("terrainProp");await click("roundProp");await draw(9.5,3.5,12.5,6.5);
  assert.ok(await page.isChecked("#terrainMark"));
  await page.fill("#markText","Полотняная палатка");await click("duplicateMark");
  await draw(16.5,3.5);await page.keyboard.press("Escape");
  const camp=await plan(),vertices=new Map();
  assert.ok(camp.walls.length>20);
  for(const w of camp.walls){
    assert.deepEqual([w.sight,w.light,w.sound,w.move,w.door],[10,10,10,20,0]);
    for(const v of [w.c.slice(0,2).join(),w.c.slice(2).join()])vertices.set(v,(vertices.get(v)||0)+1);
  }
  assert.ok([...vertices.values()].every(n=>n===2));
  await page.reload();assert.deepEqual(await plan(),camp);
  await click("export");
  assert.match(await page.inputValue("#prompt"),/оливковый контур, овал 4 × 4/);
  await click("inkMarks");assert.doesNotMatch(await page.inputValue("#prompt"),/Полотняная палатка/);
  await click("sceneTab");assert.match(await page.textContent("#sceneInfo"),/объектов со стенами — 3/);
  assert.deepEqual(await plan(),camp);
  assert.deepEqual(errors,[]);
}
(async()=>{
  const browser=await chromium.launch({channel:"chrome",headless:true});
  try{await check(browser);console.log("OK")}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
