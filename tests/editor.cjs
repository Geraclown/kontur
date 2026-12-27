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
  assert.deepEqual(errors,[]);
}
(async()=>{
  const browser=await chromium.launch({channel:"chrome",headless:true});
  try{await check(browser);console.log("OK")}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
