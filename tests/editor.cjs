// Optional browser regression check. The editor itself has no dependencies.
const {chromium}=require("playwright");
const path=require("node:path");
const {pathToFileURL}=require("node:url");
const assert=require("node:assert/strict");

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
    const {levels,...data}=JSON.parse(encode(doc));
    const old=decode(JSON.stringify({...data,format:"kontur-1",edges:levels[0].edges}));
    return layer(old).edges.size;
  }),178);

  await click("markTab");
  await draw(4.5,4.5);await page.fill("#markText","Дозорная башня");
  await click("duplicateMark");await draw(27.5,4.5);
  assert.deepEqual((await snapshot()).levels[0].marks.map(m=>m.num),[1,1]);
  await tool("surface");await page.click('[data-brush="fill"]');await draw(4.5,5.5);
  assert.equal((await snapshot()).levels[0].materials.length,32);
  await tool("free");await page.click('[data-brush="box"]');await draw(15.5,6.5,16.5,17.5);
  assert.equal((await snapshot()).levels[0].free.length,24);
  await tool("prop");await draw(16.5,9.5);
  assert.equal(await page.isVisible("#markBox"),false);
  await draw(12.5,8.5,13.5,9.5);await page.fill("#markText","Алтарь");await click("applyMark");
  await tool("light");await draw(14.5,6.5);await page.fill("#markText","Кристалл");
  await click("duplicateMark");await draw(17.5,6.5);
  await click("planTab");await tool("secret");await draw(13.5,2);
  await click("export");
  const prompt=await page.inputValue("#prompt");
  for(const label of ["Дозорная башня","Алтарь","Кристалл","штриховка","камень"])assert.ok(prompt.includes(label));
  assert.deepEqual(await page.evaluate(()=>Array.from(outputCanvas("plan").getContext("2d")
    .getImageData(1350,200,1,1).data)),[0,0,0,255]);
  await click("inkMarks");assert.ok(!(await page.inputValue("#prompt")).includes("Алтарь"));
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
  assert.deepEqual(errors,[]);
}
(async()=>{
  const browser=await chromium.launch({channel:"chrome",headless:true});
  try{await check(browser);console.log("OK")}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
