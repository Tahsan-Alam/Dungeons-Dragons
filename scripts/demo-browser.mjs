// Optional end-to-end check of the built Worker. All rooms, saves and browser profiles
// are disposable. Never load .dev.vars or connect to the published site.
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import path from 'node:path';
import {Miniflare, createFetchMock} from 'miniflare';
import {chromium, firefox, webkit} from 'playwright';
import {localMigrationPlan} from './local-db-plan.mjs';

const engine = process.argv[2] ?? 'chromium';
const browserType = {chromium, firefox, webkit}[engine];
assert.ok(browserType?.launch, 'Choose chromium, firefox or webkit');
const screens = [[1366,820], [1024,600], [390,844], [320,568], [844,390]];

function localWorker() {
  const dir = path.resolve('dist/server');
  const config = JSON.parse(readFileSync(path.join(dir,'wrangler.json'), 'utf8'));
  const files = readdirSync(dir, {recursive:true})
    .filter(name => name.endsWith('.js') && name !== 'index.js' && !name.startsWith('.'));
  const modules = ['index.js', ...files].map(name => ({type:'ESModule', path:path.join(dir,name)}));
  const fetchMock = createFetchMock();
  fetchMock.disableNetConnect();
  return new Miniflare({
    host:'127.0.0.1', port:0, modules, modulesRoot:dir, fetchMock,
    compatibilityDate:config.compatibility_date, compatibilityFlags:config.compatibility_flags,
    bindings:{AI_MODE:'fixture', AI_ENABLE_PAID:'DISABLED'},
    assets:{routerConfig:{has_user_worker:true}, directory:path.resolve('dist/client')},
    d1Databases:['DB'], d1Persist:false,
  });
}

async function prepareDatabase(worker) {
  const db = await worker.getD1Database('DB');
  const files = readdirSync('drizzle').filter(name=>name.endsWith('.sql')).sort()
    .map(name=>({name, sql:readFileSync(path.join('drizzle',name), 'utf8')}));
  for (const sql of localMigrationPlan(files, {}, [])) await db.prepare(sql).run();
}

async function click(page, name) {
  await page.getByRole('button', {name}).first().click();
}

async function checkLayout(page, selector, parts, action) {
  await page.locator(selector).waitFor();
  for (const [width,height] of screens) {
    await page.setViewportSize({width,height});
    const errors = await page.locator(selector).evaluate(async (root, {parts, action})=>{
      await document.fonts.ready;
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      const errors = [];
      const bounds = key=>root.querySelector(key).getBoundingClientRect();
      for (const [i, key] of parts.entries()) {
        const a = bounds(key);
        if (a.left < -1 || a.right > innerWidth+1 || !a.height || !a.width) errors.push(key+' bounds');
        for (const other of parts.slice(i+1)) {
          const b = bounds(other);
          if (Math.min(a.right,b.right) > Math.max(a.left,b.left)+1 &&
              Math.min(a.bottom,b.bottom) > Math.max(a.top,b.top)+1) errors.push(key+' overlaps '+other);
        }
      }
      const title = root.querySelector('#jp-hero-title');
      if (title && title.clientHeight > 2 * parseFloat(getComputedStyle(title).lineHeight)+1) {
        errors.push('Join heading squeezed into more than two lines');
      }
      const fire = root.querySelector('.camp-fire');
      if (fire && !fire.getBoundingClientRect().height) errors.push('camp illustration collapsed');
      const button = root.querySelector(action);
      const box = bounds(action);
      const center = document.elementFromPoint(box.x+box.width/2, box.y+box.height/2);
      if (box.top < -1 || box.bottom > innerHeight+1 || !button.contains(center)) errors.push(action+' blocked');
      return errors;
    }, {parts,action});
    assert.deepEqual(errors, [], selector+' at '+width+' × '+height+': '+errors.join(', '));
  }
}

async function draftControls(page,origin){
  await page.setViewportSize({width:390,height:844});
  const button=name=>page.getByRole('button',{name,exact:true});
  const tab=async name=>button(name).click();
  const open=async()=>{await click(page,/New quest/i);await click(page,/Create your own/i);};
  const reset=async name=>{
    await tab('Reset draft');
    const dialog=page.getByRole('dialog',{name:'Reset quest draft'});
    if(!name)await dialog.getByRole('radio',{name:/Start from scratch/}).check();
    await dialog.getByRole('button',{name:name?'Reset '+name:'Clear entire draft'}).click();
    await dialog.waitFor({state:'hidden'});
  };
  await page.route('**/api/ai/access',route=>route.fulfill({json:{
    available:true,enabled:true,unlocked:true,configured:{adventures:false},imagesAvailable:true,imagesPerDay:4,
    limits:{campaign:1,day:2,month:3}
  }}));
  await page.goto(origin);
  await open();
  const master=page.locator('#game-master-name'),firstName=await master.inputValue();
  assert.ok(firstName);
  await tab('Random');
  assert.notEqual(await master.inputValue(),firstName);
  await page.locator('#master-direction').fill('A wizard named Linden');
  await tab('From description');
  assert.equal(await master.inputValue(),'Linden');
  await page.locator('#master-direction').fill('A quiet lantern keeper');
  await tab('Next portrait');
  const portrait=await page.locator('.gm-setup-art').getAttribute('src');
  await tab('World');
  await tab('Browse starter worlds');
  await tab('Hollow Reach');
  await tab('Invent a place');
  const brief='On an island named Veyra';
  await page.locator('#world-message').fill(brief);
  await tab('Hero');
  await click(page,/Create your own hero/i);
  await page.locator('#hero-brief').fill('A runaway mage named Rook');
  await tab('Generate hero');
  await page.waitForFunction(()=>document.querySelector('#own-hero-name')?.value==='Rook');
  await tab('Done');
  await page.getByRole('button',{name:/Play as Rook/i}).waitFor();
  await tab('World');
  await tab('Back');
  await open();
  await page.locator('.gm-ether').waitFor();
  assert.equal(await page.locator('.gm-setup-art').count(),0);
  await tab('Hero');
  await page.reload();
  await tab('Game Master');
  await page.locator('.gm-ether').waitFor();
  await click(page,/Resume draft · Linden/i);
  await tab('Browse starter worlds');
  assert.equal(await button('Hollow Reach').getAttribute('aria-pressed'),'true');
  await tab('Invent a place');
  assert.equal(await page.locator('#world-message').inputValue(),brief);
  await click(page,/^Create world$/i);
  const title=await page.locator('.world-review h2').innerText();
  await tab('Make changes');
  await page.locator('#world-message').fill('Unsent revision');
  await page.reload();
  assert.equal(await page.locator('.world-edit h2').innerText(),title);
  assert.equal(await page.locator('#world-message').inputValue(),'Unsent revision');
  await tab('Cancel');
  assert.ok((await page.locator('.world-history').textContent()).includes(brief));
  await tab('Accept world');
  await tab('Advanced options');
  await page.getByLabel('World seed').fill('keep-my-seed');
  await page.reload();
  assert.equal(await page.getByLabel('World seed').inputValue(),'keep-my-seed');
  await reset('Set Out');
  assert.equal(await page.getByLabel('World seed').count(),0);
  await tab('Advanced options');
  assert.notEqual(await page.getByLabel('World seed').inputValue(),'keep-my-seed');
  await tab('World');
  await tab('Reset draft');
  await tab('Cancel');
  assert.equal(await page.locator('.world-review h2').innerText(),title);
  await reset('World');
  assert.equal(await page.locator('#world-message').inputValue(),'');
  await button('Browse starter worlds').waitFor();
  assert.equal(await page.locator('.world-history').count(),0);
  assert.equal(await button('Set Out').getAttribute('aria-haspopup'),'dialog');
  await tab('Hero');
  await page.getByRole('button',{name:/Play as Rook/i}).waitFor();
  await page.getByRole('button',{name:/Create your own hero/}).click();
  const name=page.locator('[name="own-hero-name"]');
  const figure=page.locator('.qs-bench-stage .qs-stage-figure img');
  const first=await figure.getAttribute('src');
  const randomName=await name.inputValue();
  assert.ok(randomName);
  await tab('Random');
  assert.notEqual(await name.inputValue(),randomName);
  await page.locator('#hero-brief').fill('A mage named Skye');
  await tab('From description');
  assert.equal(await name.inputValue(),'Skye');
  assert.equal(await figure.getAttribute('src'),first,'a name is independent of the drawing');
  assert.equal(await page.locator('.qs-own-classes img').count(),0);
  await page.getByRole('button',{name:'Feminine',exact:true}).click();
  assert.notEqual(await figure.getAttribute('src'),first);
  await page.getByRole('switch',{name:'Reuse character art'}).uncheck();
  const painting=page.locator('[name="paint-description"]');
  await painting.fill('A travel-stained cloak');
  await page.reload();
  assert.equal(await painting.inputValue(),'A travel-stained cloak');
  assert.equal(await name.inputValue(),'Skye');
  assert.equal(await page.getByRole('slider',{name:'Appearance preference'}).getAttribute('aria-valuetext'),'Feminine');
  assert.equal(await page.getByRole('switch',{name:'Reuse character art'}).isChecked(),false);
  await reset('Hero');
  assert.equal(await page.locator('#hero-brief').count(),0);
  await page.getByRole('button',{name:/Create your own hero/}).waitFor();
  await tab('Game Master');
  assert.equal(await page.locator('#game-master-name').inputValue(),'Linden');
  assert.equal(await page.locator('.gm-setup-art').getAttribute('src'),portrait);
  await reset('Game Master');
  await page.locator('.gm-ether').waitFor();
  assert.match(await page.locator('#game-master-name').inputValue(),/^\w+ \w+$/);
  await page.locator('#game-master-name').fill('Juniper');
  await tab('Hero');
  await click(page,/Create your own hero/i);
  await page.locator('#hero-brief').fill('A brave ranger');
  await tab('World');
  await page.locator('#world-message').fill('A jungle crossroads');
  await page.setViewportSize({width:320,height:568});
  await reset();
  await page.locator('.gm-ether').waitFor();
  await page.reload();
  assert.match(await page.locator('#game-master-name').inputValue(),/^\w+ \w+$/);
  await tab('Hero');
  assert.equal(await page.locator('#hero-brief').count(),0);
  await tab('World');
  assert.equal(await page.locator('#world-message').inputValue(),'');
  await page.goBack();
  await button('New quest').waitFor();
  await page.close();
  console.log('Draft exit, refresh, hero editing, tab resets and starting from scratch passed');
}

async function guideCollection(page,origin){
  await page.goto(origin);
  for(const action of [/New quest/i,/Create your own/i])await click(page,action);
  const name=page.locator('#game-master-name');
  const open=()=>click(page,/^Choose Game Master$/i);
  const picker=page.getByRole('dialog',{name:'Choose a Game Master'});
  const cards=picker.locator('.guide-tile');
  const guideCount=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('painted-realms.guides.v1')??'[]').length);
  for(const title of ['Amber','Bram','Coral']){
    await name.fill(title);
    await click(page,/^Generate$/i);
    await page.getByText('Saved on this device.',{exact:true}).waitFor();
  }
  assert.equal(await guideCount(),3);
  await page.reload();
  await open();
  await picker.waitFor();
  assert.equal(await cards.count(),3);
  await picker.getByRole('searchbox').fill('Amber');
  assert.equal(await cards.count(),1);
  await cards.first().click();
  assert.equal(await name.inputValue(),'Amber');
  await open();
  await click(page,/^Manage$/i);
  const first=await cards.nth(0).boundingBox(),second=await cards.nth(1).boundingBox();
  await page.mouse.move(first.x+20,first.y+20);
  await page.mouse.down();
  await page.mouse.move(second.x+20,second.y+20,{steps:10});
  await page.mouse.up();
  assert.equal(await picker.getByRole('checkbox',{checked:true}).count(),2);
  await click(page,/Delete \(2\)/);
  await click(page,/^Cancel$/);
  assert.equal(await guideCount(),3);
  await click(page,/Delete \(2\)/);
  await click(page,/Confirm deletion/);
  assert.equal(await guideCount(),1);
  await click(page,/^Manage$/);
  await click(page,/Select all/);
  await click(page,/Delete \(1\)/);
  await click(page,/Confirm deletion/);
  assert.equal(await guideCount(),0);
  await click(page,/Presets · 16/);
  assert.equal(await cards.count(),16);
  for(const [width,height] of screens){
    await page.setViewportSize({width,height});
    assert.ok(await picker.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    assert.ok(await cards.evaluateAll(items=>items.every(el=>el.scrollHeight<=el.clientHeight+1)));
  }
  await cards.filter({hasText:'Pip'}).click();
  assert.equal(await name.inputValue(),'Pip');
  assert.equal(await guideCount(),0);
  await page.close();
  console.log('Guide picker search, reuse, drag selection, cancel and deletion passed');
}

async function freeformQuest(page, origin) {
  const requests=[];
  page.on('request',request=>{if(request.url().endsWith('/api/quest/create'))requests.push(request.url());});
  await page.goto(origin);
  for(const step of [/New quest/i,/Create your own/i,/^Hero$/])await click(page,step);
  const review=page.getByRole('button',{name:'Set Out',exact:true});
  assert.equal(await review.getAttribute('aria-haspopup'),'dialog');
  await review.click();
  await page.getByRole('dialog',{name:'Quest checklist'}).getByRole('button',{name:/Hero/}).click();
  await page.locator('.qs-footer button.quest-spotlight').waitFor();
  const idea='A runaway mage named Rook';
  await click(page,/Create your own hero/i);
  await page.locator('#hero-brief').fill(idea);
  const backstories=new Set();
  for(let i=0;i<3;i++){
    await click(page,/^Generate hero$/i);
    await page.waitForFunction(prior=>!prior.includes(document.querySelector('[name="own-hero-who"]').value)&&document.querySelector('[name="own-hero-who"]').value,[...backstories]);
    assert.equal(await page.locator('#own-hero-name').inputValue(),'Rook');
    backstories.add(await page.locator('[name="own-hero-who"]').inputValue());
  }
  assert.equal(backstories.size,3);
  await click(page,/^World$/);
  const brief='An island named Veyra. Chapter 1 has a tower called Bellhouse.';
  await page.locator('#world-message').fill(brief);
  await click(page,/^Hero$/);
  assert.equal(await page.locator('#hero-brief').inputValue(),idea);
  await click(page,/^Done$/);
  await click(page,/^World$/);
  await click(page,/^Back$/i);
  for(const step of [/New quest/i,/Create your own/i])await click(page,step);
  assert.equal(await page.locator('#world-message').inputValue(),brief);
  await click(page,/^Create world$/i);
  const titles=new Set();
  for(let i=0;i<3;i++){
    if(i)await click(page,/^Regenerate$/i);
    const title=await page.locator('.world-review h2').innerText();
    assert.match(title,/Veyra/i);titles.add(title);
  }
  assert.equal(titles.size,3);
  await click(page,/^Game Master$/);
  await page.locator('#game-master-name').fill('Pip');
  await page.locator('#master-direction').fill('A funny, annoying clown in a velvet hat');
  const portraits=new Set();
  let previous=null;
  for(let i=0;i<4;i++){
    await click(page,/^Generate$/i);
    const art=previous
      ?page.locator(`.gm-setup-stage[data-phase="ready"] .gm-setup-art:not([src="${previous}"])`)
      :page.locator('.gm-setup-stage[data-phase="ready"] .gm-setup-art');
    await art.waitFor({state:'visible'});
    previous=await art.getAttribute('src');
    portraits.add(previous);
  }
  assert.equal(portraits.size,4);
  assert.equal(await review.getAttribute('aria-haspopup'),'dialog');
  const portrait=await page.locator('.gm-setup-art').getAttribute('src');
  await checkLayout(page,'.qs',['.qs-top','.gm-gallery','.gm-setup-panel'],'.qs-footer .realm-primary');
  await page.setViewportSize({width:390,height:844});
  await page.reload();
  await page.locator('.gm-setup-art').waitFor();
  await click(page,/^World$/);
  assert.equal(await page.locator('.world-speaker img').getAttribute('src'),portrait);
  assert.equal(await page.locator('.world-review h2').innerText(),[...titles].at(-1));
  await click(page,/^Accept world$/i);
  assert.equal(await page.locator('.qs-line img').first().getAttribute('src'),portrait);
  await click(page,/Begin adventure/i);
  await page.locator('.gm-opening[open]').waitFor();
  assert.equal(await page.locator('.gm-opening .gm-figure img').getAttribute('src'),portrait);
  await click(page,/^Enter /i);
  await page.locator('.ph-ask').click();
  assert.equal(await page.locator('.gm-ask .gm-figure img').getAttribute('src'),portrait);
  assert.deepEqual(requests,[]);
  await page.close();
  console.log('Any-order setup, repeated prompts, draft recovery and portrait continuity passed');
}

async function enableMockAI(page,speech=false){
  await page.addInitScript(()=>{
    localStorage.setItem('painted-realms.ai-enabled.v1','true');
    localStorage.setItem('painted-realms.ai-preference-revision','2');
  });
  await page.route('**/api/ai/access',route=>route.fulfill({json:{
    available:true,enabled:true,unlocked:true,remembered:true,imagesAvailable:true,imagesPerDay:null,
    configured:{adventures:true,speech},audioAvailable:speech,limits:{campaign:1,day:2,month:3},
  }}));
}

async function atlasApproval(page,origin){
  // The most crowded layout has both live speech controls and optional art.
  await enableMockAI(page,true);
  await page.route('**/api/ai/access',route=>route.fulfill({json:{
    available:true,enabled:true,unlocked:true,remembered:true,configured:{adventures:true,worldArt:true,speech:true},
    audioAvailable:true,worldArtAvailable:true,limits:{campaign:1,day:2,month:3}
  }}));
  const approvals=[];
  await page.route('**/api/ai/world-art',route=>{
    approvals.push(route.request().postDataJSON());
    return route.fulfill({json:{art:{scene:{kind:'curated',key:'reach'},creatures:{}},
      painted:0,reused:0,note:'The painter is resting.'}});
  });
  await page.setViewportSize({width:390,height:844});
  await page.goto(origin);
  for(const name of [/New quest/i,/Create your own/i,/Next portrait/i,/Continue to world/i,/Browse starter worlds/i])await click(page,name);
  const cost=page.locator('.world-art-hint');
  await cost.filter({hasText:/four paintings/}).waitFor();
  const accept=page.getByRole('button',{name:'Use this world'});
  const bounds=await cost.boundingBox(),action=await accept.boundingBox();
  assert.ok(bounds.y>=0&&bounds.y+bounds.height<=action.y);
  assert.deepEqual(approvals,[]);
  await accept.click();
  await page.getByText('The painter is resting.').waitFor();
  assert.equal(approvals.length,1);
  assert.equal(approvals[0].generate,true);
  assert.equal(approvals[0].freshScene,false);
  await click(page,/Continue to hero/i);
  await page.locator('.qs-create-hero').waitFor();
  await page.close();
  console.log('Atlas previews are free and painting notices precede mobile approval');
}

async function worldPaths(page,origin){
  await enableMockAI(page);
  const requests=[],art=[];
  const first=deferred(),pending=deferred();
  await page.route('**/api/quest/create',async route=>{
    const data=route.request().postDataJSON();
    requests.push(data);
    if(requests.length===1){
      first.resolve();
      await pending.promise;
      return route.fulfill({status:503,json:{error:'The storyteller paused.'}});
    }
    const story={world:'Sugarveil',title:'The lost moon',biome:'woodland',locations:['Caramel Ford'],timeline:'At dawn',
      synopsis:'Find the missing moon.',encounters:[],allowOptionalStructures:true};
    return route.fulfill({json:{source:'openai',reply:'A sweet beginning.',story}});
  });
  await page.route('**/api/ai/world-art',route=>{
    art.push(route.request().postDataJSON());
    return route.fulfill({json:{art:{scene:{kind:'curated',key:'reach'},creatures:{}},painted:0,reused:0}});
  });
  await page.goto(origin);
  const press=name=>page.getByRole('button',{name,exact:true}).click();
  for(const step of [/New quest/i,/Create your own/i,/^World$/])await click(page,step);
  const idea='Keep the black cat in the story.';
  await page.locator('#world-message').fill(idea);
  await press('Guide me');
  await press('A land of sweets');
  const answer=page.getByLabel('What went wrong?');
  await answer.fill('The moon has gone missing.');
  await page.reload();
  assert.equal(await answer.inputValue(),'The moon has gone missing.');
  assert.deepEqual(requests,[]);
  await answer.press('Enter');
  await first.promise;
  await page.locator('.world-progress').waitFor();
  assert.match(requests[0].prompt,/candy kingdom.*moon has gone missing/);
  assert.equal(requests[0].action,'story');
  pending.resolve();
  await page.getByText('The storyteller paused.').waitFor();
  assert.equal(await answer.inputValue(),'The moon has gone missing.');
  await press('A missing moon');
  await page.getByRole('heading',{name:'The lost moon'}).waitFor();
  assert.equal(requests.length,2);
  assert.match(requests[1].prompt,/candy kingdom.*missing moon/);
  await page.locator('.world-preview-art[data-world-theme="candy"]').waitFor();
  assert.equal(await page.locator('.world-details details[open]').count(),0);
  await press('Back to your idea');
  await press('Write freely');
  assert.equal(await page.locator('#world-message').inputValue(),idea);
  await press('Browse starter worlds');
  for(const [pin,title] of [['Saltreach','Salt and Silver'],['Lanternwood','The Lantern Road'],['Hollow Reach','The Hollow Crown']]){
    await press(pin);
    assert.equal(await page.locator('.world-atlas .world-stack h2').innerText(),title);
  }
  await press('Add a twist');
  await page.locator('#world-message').fill('A red door.');
  await press('Cancel');
  await press('Back to atlas');
  assert.deepEqual(art,[]);
  assert.equal(requests.length,2);
  await press('Use this world');
  await page.locator('.qs-create-hero').waitFor();
  assert.equal(art.length,1);
  assert.equal(art[0].story.title,'The Hollow Crown');
  assert.equal(art[0].brief,'');
  assert.equal(art[0].generate,false);
  await press('World');
  assert.equal(await page.locator('.world-review h2').innerText(),'The Hollow Crown');
  await page.close();
  console.log('Guided world request, retry, independent drafts, atlas and world-first acceptance passed');
}

async function worldScenery(page,origin,source='local'){
  const painted=source!=='local',damaged=source==='damaged';
  const sheet='d'.repeat(32),paints=[],errors=[];
  let images=0;
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  page.on('request',r=>{if(r.url().endsWith('/api/ai/world-art'))paints.push(r.postDataJSON())});
  if(painted){
    // Simulate a reusable image from the shared library, even with paid painting disabled.
    const {paintingReferences}=await import('./painting-references.mjs');
    const references=await paintingReferences();
    const reference=damaged?references.scene:references.sheet;
    await page.route('**/api/ai/world-art',route=>{
      if(route.request().postDataJSON().action!=='prepare')return route.fulfill({json:{rejected:true}});
      return route.fulfill({json:{art:{sheet,scene:{kind:'curated',key:'reach'},creatures:{}},painted:0,reused:1}});
    });
    await page.route('**/api/ai/image/'+sheet,route=>{
      images++;
      return route.fulfill({contentType:'image/webp',body:Buffer.from(reference,'base64')});
    });
  }
  await page.goto(origin);
  assert.match(await page.title(),/Painted Realms/);
  for(const step of [/New quest/i,/Create your own/i,/Next portrait/i,/Continue to world/i])await click(page,step);
  await page.locator('#world-message').fill(painted?'A futuristic city with neon assets':'Make the world candy-themed with candy assets');
  await click(page,/^Create world$/i);
  const motif=painted?'tech':'candy';
  const preview=page.locator('.world-preview-art[data-world-theme="'+motif+'"]');
  await preview.waitFor();
  await page.locator('.world-materials summary').click();
  assert.equal(await page.locator('.world-materials dd').count(),4);
  if(!painted)assert.match(await page.locator('.world-materials').innerText(),/lollipop/i);
  if(process.env.GAME_SCREENSHOTS&&!painted)await page.screenshot({path:'outputs/candy-preview.png'});
  for(const step of [/Accept world/i,/Play as /i,/Begin adventure/i])await click(page,step);
  await page.locator('.gm-opening .gm-backdrop[data-world-theme="'+motif+'"]').waitFor();
  await click(page,/^Enter /i);
  const viewport=page.locator('.board-viewport[data-world-theme="'+motif+'"]');
  await viewport.waitFor();
  const later=page.getByRole('button',{name:/^Later$/i});
  if(await later.isVisible())await later.click();
  const verify=async()=>{
    await viewport.locator('[data-theme-ground="'+motif+'"]').waitFor();
    const pieces=await viewport.locator('use[data-theme-prop]').evaluateAll(els=>els.map(el=>{
      const ref=el.getAttribute('href');
      return document.getElementById(ref.slice(1))&&el.getBBox().width>0?el.dataset.themeProp:'missing';
    }));
    assert.ok(!pieces.includes('missing'));
    for(const piece of ['chest','gateway'])assert.ok(pieces.includes(piece));
    assert.ok(pieces.length>15);
    if(damaged){
      assert.equal(await viewport.locator('[data-painted-prop]').count(),0);
      assert.ok(await viewport.locator('defs g[id$="-tree-0"] path').count()>0);
    }else if(painted){
      await viewport.locator('[data-painted-prop="tree"] image').waitFor({state:'attached'});
      assert.equal(await viewport.locator('[data-painted-prop]').count(),4);
      assert.equal(await viewport.locator('defs use[id$="-tree-1"][transform]').count(),1);
    }
    await viewport.locator('.board-actor [data-foe-theme="'+motif+'"]').first().waitFor();
    assert.equal(await page.locator('vite-error-overlay, nextjs-portal [data-nextjs-dialog-overlay]').count(),0);
  };
  await verify();
  if(process.env.GAME_SCREENSHOTS)await page.screenshot({path:'outputs/'+motif+(damaged?'-fallback':'')+'-board.png'});
  await click(page,/Show the tactical map/);
  await page.getByRole('button',{name:'Show the scene'}).waitFor();
  await verify();
  if(process.env.GAME_SCREENSHOTS&&!painted)await page.screenshot({path:'outputs/candy-map.png'});
  await click(page,/Show the scene/);
  await page.setViewportSize({width:390,height:844});
  await verify();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if(process.env.GAME_SCREENSHOTS&&!painted)await page.screenshot({path:'outputs/candy-mobile.png'});
  assert.equal(paints.length,damaged?2:1);
  if(damaged)assert.deepEqual(paints[1],{action:'reject',id:sheet});
  assert.equal(paints[0].generate,false);
  assert.equal(paints[0].story.visualTheme.motif,motif);
  assert.equal(images,painted?1:0);
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('World materials reached both board views and mobile with '+(damaged?'local fallback for an invalid sheet':painted?'one cached prop sheet':'built-in candy art'));
}

async function worldAndVoice(page,origin){
  await enableMockAI(page,true);
  const brief='Make a candy-themed world. Make the world entirely pink. Make all the sounds effects farts.';
  const requests=[];
  // The proposal deliberately omits all three directions. The approved brief
  // should still reach the actual fixture Worker, room save and board.
  await page.route('**/api/quest/create',route=>route.fulfill({json:{
    source:'openai',reply:'Meet me at the bridge.',
    story:{world:'Vale',title:'Festival of Lanterns',biome:'woodland',encounters:[],structures:[],allowOptionalStructures:false,locations:['The bridge'],timeline:'Spring',synopsis:'Follow a lantern across the river.'},
  }}));
  // Use the real browser decoder and a tiny local WAV. Keep device speech
  // deterministic on headless machines with no installed system voices.
  const clip='data:audio/wav;base64,'+readFileSync('public/audio/hover-thock.wav').toString('base64');
  await page.addInitScript(()=>{
    window.deviceLines=[];
    window.recordings=0;
    const play=HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play=function(){
      if(this.src.startsWith('data:audio/wav;base64,'))window.recordings++;
      return play.call(this);
    };
    Object.defineProperty(window,'speechSynthesis',{value:Object.assign(new EventTarget(),{
      getVoices:()=>[],cancel(){},speak:line=>window.deviceLines.push(line.text),
    })});
    window.SpeechSynthesisUtterance??=class {constructor(text){this.text=text;}};
  });
  await page.route('**/api/rooms/*/assist',route=>{
    const body=route.request().postDataJSON();
    if(!body.audio)return route.continue();
    requests.push(body);
    return route.fulfill({json:{version:body.version,audio:requests.length===1?clip:null}});
  });
  await page.goto(origin);
  for(const step of [/New quest/i,/Create your own/i,/Next portrait/i,/Continue to world/i])await click(page,step);
  await page.locator('#world-message').fill(brief);
  await click(page,/^Create world$/i);
  const preview=page.locator('.world-preview-art[data-world-color="pink"]');
  await preview.waitFor();
  assert.match(await preview.evaluate(el=>getComputedStyle(el).filter),/world-ink-/);
  assert.equal(await page.getByRole('combobox',{name:'Sound effects'}).inputValue(),'fart');
  if(process.env.GAME_SCREENSHOTS)await page.screenshot({path:'outputs/world-pink-preview.png'});
  for(const step of [/Accept world/i,/Play as /i])await click(page,step);
  const started=page.waitForResponse(r=>r.request().method()==='POST'&&/\/api\/rooms\/[A-Z]{6}$/.test(r.url()));
  await click(page,/Begin adventure/i);
  const {room}=await (await started).json();
  assert.equal(room.game.options.creation.story.soundTheme,'fart');
  assert.equal(room.game.options.creation.story.worldColor,'pink');
  await page.locator('.gm-opening .gm-backdrop[data-world-color="pink"]').waitFor();
  await click(page,/^Enter /i);
  const terrain=page.locator('.board-viewport g[data-world-color="pink"][filter]').first();
  assert.match(await terrain.getAttribute('filter'),/world-ink-/);
  const later=page.getByRole('button',{name:/^Later$/i});
  if(await later.isVisible())await later.click();
  await click(page,/^Music and voice$/);
  const menu=page.getByRole('group',{name:'Sound',exact:true});
  const openAI=menu.getByRole('checkbox',{name:/OpenAI/});
  const device=menu.getByRole('checkbox',{name:'Device voice'});
  await openAI.waitFor();
  assert.ok(!await openAI.isChecked());
  await device.check();
  await page.waitForFunction(()=>window.deviceLines.length>0);
  assert.deepEqual(requests,[]);
  await openAI.check();
  assert.ok(!await device.isChecked());
  const replay=menu.getByRole('button',{name:'Play voice'});
  await replay.click();
  await page.waitForFunction(()=>window.recordings===2);
  assert.deepEqual(requests,[{version:room.version,audio:true}]);
  if(process.env.GAME_SCREENSHOTS)await page.screenshot({path:'outputs/world-pink-board.png'});

  // A fresh visit restores the approved world and seat, never paid autoplay.
  const restored=page.waitForResponse(origin+'/api/rooms/'+room.code);
  await page.goto(origin+'/?room='+room.code);
  const saved=(await (await restored).json()).room.game.options.creation.story;
  assert.equal(saved.soundTheme,'fart');assert.equal(saved.worldColor,'pink');
  assert.equal(saved.visualTheme.motif,'candy');
  await page.locator('.board-viewport[data-world-theme="candy"] use[data-theme-prop="chest"]').waitFor();
  await terrain.waitFor();
  await page.setViewportSize({width:390,height:844});
  await click(page,/^Music and voice$/);
  assert.ok(!await openAI.isChecked());
  assert.equal(requests.length,1);
  await openAI.check();
  await menu.getByRole('status').filter({hasText:/Using the device voice/i}).waitFor();
  assert.ok(await page.evaluate(()=>window.deviceLines.length>0&&window.recordings===0));
  assert.equal(requests.length,2);
  assert.ok(await menu.evaluate(el=>el.getBoundingClientRect().left>=0&&el.getBoundingClientRect().right<=innerWidth));
  if(process.env.GAME_SCREENSHOTS)await page.screenshot({path:'outputs/world-pink-voice-mobile.png'});
  await page.close();
  console.log('World directions survive room restore, narration is opt-in, cached and falls back to device speech');
}

async function heroAndSound(page,world,origin){
  const paints=[];
  await enableMockAI(page);
  await page.route('**/api/ai/paint',route=>{
    paints.push(route.request().postDataJSON());
    return route.fulfill({status:503,json:{error:'Test painter unavailable'}});
  });
  await page.goto(origin);
  for(const step of [/New quest/i,/Create your own/i,/^Hero$/,/Create your own hero/])await click(page,step);
  const figure=page.locator('.qs-bench-stage .qs-stage-figure img');
  const name=page.locator('[name="own-hero-name"]'),appearance=page.locator('[name="paint-description"]');
  const description='Braided red hair, green eyes, glasses, freckles.';
  await name.fill('Moira');
  await appearance.fill(description);
  await page.getByRole('slider',{name:'Appearance preference'}).press('ArrowRight');
  await click(page,/Another look/);
  const drawing=await figure.getAttribute('src');
  await name.fill('Rowan');
  assert.equal(await figure.getAttribute('src'),drawing);
  await page.getByRole('switch',{name:'Reuse character art'}).uncheck();
  assert.equal(paints.length,0);
  await click(page,/^Generate portrait$/);
  await page.getByText('Test painter unavailable').waitFor();
  assert.equal(paints.length,1);
  assert.equal(paints[0].presentation,'feminine');
  assert.equal(paints[0].description,description);
  await page.getByRole('switch',{name:'Reuse character art'}).check();
  await click(page,/^Done$/);
  await page.locator('.saved-heroes summary').waitFor();
  await page.reload();
  await page.getByRole('button',{name:'Reset draft'}).click();
  await page.getByRole('button',{name:'Reset Hero',exact:true}).click();
  await page.setViewportSize({width:390,height:844});
  await click(page,/Use Rowan, Ranger/);
  assert.equal(await figure.getAttribute('src'),drawing);
  assert.equal(await appearance.inputValue(),description);
  assert.equal(await page.getByRole('slider',{name:'Appearance preference'}).getAttribute('aria-valuetext'),'Feminine');
  for(const [width,height] of [[320,568],[390,844],[1366,820]]){
    await page.setViewportSize({width,height});
    assert.ok(await page.locator('.qs-scroll').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  }
  await click(page,/^Done$/);
  assert.match(await page.locator('.saved-heroes summary').innerText(),/Saved heroes · 1.*On this device/);
  await click(page,/Remove Rowan/);
  await click(page,/^Remove$/);
  assert.equal(await page.locator('.saved-heroes summary').count(),0);
  assert.equal(paints.length,1);
  await page.close();

  await world.goto(origin);
  for(const step of [/New quest/i,/Create your own/i,/^World$/])await click(world,step);
  await world.locator('#world-message').fill('An island of lanterns. I want every sound to be water drops.');
  await click(world,/^Create world$/i);
  const sound=world.getByRole('combobox',{name:'Sound effects'});
  assert.equal(await sound.inputValue(),'droplets');
  await click(world,/Preview sound/);
  await world.getByRole('status').filter({hasText:/Turn on game effects/}).waitFor();
  await sound.selectOption('water');
  await world.reload();
  assert.equal(await sound.inputValue(),'water');
  await sound.selectOption('');
  assert.equal(await sound.inputValue(),'');
  await click(world,/Preview sound/);
  await world.getByRole('status').filter({hasText:/Turn on game effects/}).waitFor();
  await world.close();
  console.log('Hero reuse, saved copies, explicit portrait requests and water sound selection passed');
}

async function assistedQuest(page,origin){
  await enableMockAI(page);
  const id='a'.repeat(32),heroId='c'.repeat(32),paints=[];
  const heroGate=deferred();
  await page.route('**/api/ai/paint',route=>{
    paints.push(route.request().postDataJSON());
    if(paints.at(-1).kind==='hero')return heroGate.promise.then(()=>route.fulfill({json:{images:[heroId]}}));
    return route.fulfill({json:{images:[id]}});
  });
  await page.route('**/api/ai/image/'+heroId,route=>route.fulfill({path:'public/art/heroes/corin.svg',contentType:'image/svg+xml'}));
  await page.route('**/api/ai/image/'+id,route=>route.fulfill({path:'public/art/guides/jester.webp',contentType:'image/webp'}));
  const calls=[];
  await page.route('**/api/quest/create',route=>{
    const data=route.request().postDataJSON();
    calls.push(data);
    const response=data.action==='master'
      ?{master:{name:'Bells',disposition:'mischievous',guise:'jester',temperament:'Cheerfully ominous'}}
      :data.action==='hero'
      ?{hero:{name:'Rose',heroClass:'bard',color:'#edcf75',personality:['Brave'],background:'I sing for lost travelers.'}}
      :{story:{world:'Dusk',title:'The last dance',biome:'coast',locations:['Jetty'],timeline:'Winter',synopsis:'The waves call your name.',encounters:[],allowOptionalStructures:true}};
    return route.fulfill({json:{source:'openai',reply:'A song for the road.',...response}});
  });
  await page.goto(origin);
  for(const step of [/New quest/i,/Create your own/i])await click(page,step);
  await page.locator('#game-master-name').fill('');
  await page.locator('#master-direction').fill('A jester with brass bells');
  assert.equal(paints.length,0);
  await click(page,/^Generate$/i);
  await page.locator('strong').filter({hasText:/^Bells$/}).waitFor();
  assert.equal(await page.locator('.gm-temperament strong').innerText(),'Cheerfully ominous');
  assert.equal(await page.locator('.gm-setup-art').getAttribute('src'),'/api/ai/image/'+id);
  await click(page,/^Illustration$/);
  assert.equal(await page.locator('.gm-setup-art').getAttribute('src'),'/art/guides/jester.webp');
  await click(page,/^Painting 1$/);
  assert.equal(paints.length,1);
  assert.equal(paints[0].kind,'master');assert.equal(paints[0].description,'A jester with brass bells');
  await click(page,/^Hero$/);
  const heroBrief='A bard named Rose, a floating fire spirit with three sapphire eyes and a silver crown.';
  await click(page,/Create your own hero/i);
  await page.locator('#hero-brief').fill(heroBrief);
  const reuse=page.getByRole('switch',{name:'Reuse character art'});
  assert.ok(await reuse.isChecked());
  await reuse.uncheck();
  await click(page,/^Generate hero$/i);
  await page.getByRole('status').filter({hasText:'Painting portrait'}).waitFor();
  assert.ok(await page.locator('.hero-basics').evaluate(el=>el.inert));
  assert.ok(await page.locator('.qs-footer .realm-primary').isDisabled());
  heroGate.resolve();
  await page.waitForFunction(()=>document.querySelector('#own-hero-name')?.value==='Rose');
  assert.equal(calls[1].prompt,heroBrief);
  assert.equal(paints[1].kind,'hero');
  assert.equal(paints[1].description,heroBrief);
  assert.equal(paints[1].heroClass,'bard');
  assert.ok(!await reuse.isChecked());
  assert.equal(await page.locator('[name="paint-description"]').inputValue(),heroBrief);
  assert.equal(paints.length,2,'entering paint mode never spends a painting');
  const hint=page.locator('.qs-paint-hint');
  await hint.filter({hasText:'uses your daily allowance'}).waitFor();
  for(const [width,height] of [[390,844],[1366,820]]){
    await page.setViewportSize({width,height});
    await hint.scrollIntoViewIfNeeded();
    assert.ok(await hint.evaluate(el=>el.scrollWidth<=el.clientWidth+1 && el.getBoundingClientRect().right<=innerWidth+1));
    if(process.env.GAME_SCREENSHOTS)await page.screenshot({path:'outputs/ai-portrait-'+width+'.png'});
  }
  await reuse.check();
  await click(page,/^Done$/);
  await click(page,/^World$/);
  await click(page,/^Surprise me$/i);
  await page.getByRole('heading',{name:'The last dance'}).waitFor();
  assert.deepEqual(calls.map(c=>c.action),['master','hero','story']);
  assert.equal(calls[1].story,undefined);
  assert.equal(calls[1].narrator.temperament,'Cheerfully ominous');
  assert.equal(await page.locator('.world-speaker img').getAttribute('src'),'/api/ai/image/'+id);
  assert.equal(paints.length,2);
  assert.equal(new Set(calls.map(c=>c.scope)).size,1);
  assert.ok(calls.every(c=>c.enabled&&Number.isInteger(c.roll)));
  await page.close();
  console.log('Simulated creation preserves the hero brief for painting and shares one spending scope');
}

async function recoverAI(page, origin) {
  // A player who had opted in should keep their draft when the server goes away.
  await page.addInitScript(()=>{
    localStorage.setItem('painted-realms.ai-enabled.v1','true');
    localStorage.setItem('painted-realms.ai-preference-revision','2');
  });
  let online = false;
  const posts = [];
  await page.route('**/api/**', route=>{
    const request = route.request();
    if (request.method()!=='GET') posts.push(new URL(request.url()).pathname);
    if (online && request.method()==='GET' && request.url().endsWith('/api/ai/access')) {
      return route.fulfill({json:{
        available:true, enabled:true, unlocked:true, remembered:true,
        configured:{adventures:true}, limits:{playerDay:{openai:5000000,fal:2000000},day:8000000,month:25000000},
      }});
    }
    return route.fulfill({status:503,json:{error:'Simulated connection loss'}});
  });
  await page.goto(origin);
  for (const name of [/New quest/i, /Create your own/i, /Next portrait/i, /Continue to world/i]) await click(page,name);
  const draft = 'Keep Mira as the lighthouse keeper.';
  const field = page.locator('#world-message');
  await field.fill(draft);
  await page.getByRole('button',{name:/Use built-in storyteller/i}).waitFor();
  assert.ok(await page.locator('.world-form button[type=submit]').isDisabled());
  await field.press('Control+Enter');
  await click(page,/^Storyteller settings/i);
  const retry = page.getByRole('button',{name:/Check again/i});
  await retry.waitFor();
  online = true;
  await retry.click();
  await page.getByText('Shared limits',{exact:true}).waitFor();
  await page.getByText('Daily limits',{exact:true}).waitFor();
  assert.deepEqual(await page.locator('.ai-limits b').allTextContents(),['$5.00','$2.00','$8.00','$25.00']);
  for(const [width,height] of [[390,844],[1366,820]]){
    await page.setViewportSize({width,height});
    await page.locator('.ai-limits').last().scrollIntoViewIfNeeded();
    assert.ok(await page.locator('.ai-limits').evaluateAll(rows=>rows.every(el=>el.scrollWidth<=el.clientWidth+1 && el.getBoundingClientRect().right<=innerWidth+1)));
    if(process.env.GAME_SCREENSHOTS)await page.screenshot({path:'outputs/ai-budget-'+width+'.png'});
  }
  await page.keyboard.press('Escape');
  await page.locator('.world-form button[type=submit]:enabled').waitFor();
  assert.equal(await field.inputValue(),draft);
  assert.deepEqual(posts,[]);
  console.log('AI connection recovery kept the draft without posting it');
}

async function titleAudio(page,origin){
  const music=[];
  page.on('request',req=>{if(req.url().includes('/audio/music/'))music.push(req.url())});
  await page.goto(origin);
  await page.getByRole('button',{name:'Mute game sounds',exact:true}).waitFor();
  await page.evaluate(()=>localStorage.setItem('painted-realms.audio.v1',JSON.stringify({musicOn:true,effectsOn:true,interfaceOn:false,musicVolume:.35})));
  await page.reload();
  await click(page,/^Mute game sounds$/);
  await page.getByRole('button',{name:'Unmute game sounds'}).waitFor();
  await page.reload();
  await page.getByRole('button',{name:'Unmute game sounds'}).waitFor();
  assert.deepEqual(music,[]);
  const track=page.waitForRequest(req=>req.url().endsWith('/audio/music/title.mp3'));
  await click(page,/^Unmute game sounds$/);
  await track;
  const prefs=await page.evaluate(()=>JSON.parse(localStorage.getItem('painted-realms.audio.v1')));
  assert.ok(prefs.musicOn&&prefs.effectsOn&&!prefs.interfaceOn);
  assert.equal(prefs.musicVolume,.35);
  await page.route('**/api/ai/usage',route=>route.fulfill({json:{asOf:Date.now(),
    openai:{used:1230000,held:20000,limit:5000000},fal:{used:900000,held:0,limit:2000000},
    shared:{day:{used:3000000,held:20000,limit:8000000},month:{used:13000000,held:20000,limit:25000000}}}}));
  await click(page,/^Sound settings$/);
  await page.getByRole('tab',{name:'Sound',selected:true}).waitFor();
  const usage=page.locator('.ai-usage');
  assert.match(await usage.getByRole('meter',{name:'OpenAI daily usage'}).textContent(),/\$1\.25 \/ \$5\.00/);
  assert.match(await usage.getByRole('meter',{name:'FAL daily usage'}).textContent(),/\$0\.90 \/ \$2\.00/);
  assert.match(await usage.locator('.ai-usage-shared').textContent(),/\$4\.98/);
  for(const [width,height] of screens){
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
    assert.ok(await usage.evaluate(el=>{
      const b=el.getBoundingClientRect();
      return b.left>=0&&b.top>=0&&b.right<=innerWidth+1&&b.bottom<=innerHeight+1&&el.scrollWidth<=el.clientWidth+1;
    }), 'Daily usage readable at '+width);
    if(process.env.GAME_SCREENSHOTS)await page.screenshot({path:'outputs/realms-qa/settings-'+width+'.png'});
  }
  await page.close();
  console.log('First press mute, mix restoration and direct sound settings passed');
}

async function aiDiagrams(page, origin, sizes) {
  const requests=[];
  page.on('request',r=>{if(/\/(ai|system)-pipeline\//.test(r.url()))requests.push(r.url())});
  await page.goto(origin);
  await page.locator('.title-screen[aria-busy="false"]').waitFor();
  await click(page,/^Game settings$/);
  await page.getByRole('tab',{name:'AI Features'}).click();
  const launch=page.getByRole('button',{name:/How AI works/});
  const gallery=page.getByRole('dialog',{name:'Painted Realms diagrams'});
  const image=gallery.locator('img');
  const capture=async name=>{
    if(process.env.GAME_SCREENSHOTS)await page.screenshot({path:'outputs/realms-qa/diagrams-'+name+'.png'});
  };
  const download=async label=>{
    const link=gallery.getByRole('link',{name:label,exact:true});
    const file=await link.getAttribute('href');
    const [result]=await Promise.all([page.waitForEvent('download'),link.click()]);
    assert.ok(readFileSync(await result.path()).equals(readFileSync('public'+file)),file);
    await result.delete();
  };
  await launch.waitFor();
  assert.deepEqual(requests,[]);
  for(const [width,height] of sizes){
    await page.setViewportSize({width,height});
    await launch.scrollIntoViewIfNeeded();
    await capture('settings-'+width);
    await launch.click();
    await gallery.waitFor();
    await image.evaluate(el=>el.decode());
    await capture('gallery-'+width);
    assert.ok(await gallery.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Gallery overflow at '+width);
    await click(page,'Zoom in');
    await page.getByRole('button',{name:'Fit diagram'}).click();
    if(width===1366){
      for(const name of ['Overview','Creation','Art','Gameplay','Audio']){
        await gallery.getByRole('button',{name,exact:true}).click();
        await image.evaluate(el=>el.decode());
        assert.equal(await gallery.locator('nav [aria-pressed=true]').innerText(),name);
        assert.equal(await gallery.getByRole('link',{name:'SVG'}).getAttribute('href'),await image.getAttribute('src'));
        await download('4K PNG');
        await download('SVG');
      }
    }else if(width===390){
      await download('Download all');
    }
    await click(page,/^Present$/);
    await gallery.locator('.diagram-present-tools').waitFor();
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowRight');
    assert.match(await image.getAttribute('src'),/01-Creation/);
    await image.click();
    assert.match(await image.getAttribute('src'),/02-Illustrations/);
    await click(page,'Previous diagram');
    await click(page,/^Exit$/);
    await gallery.getByRole('button',{name:'Creation',pressed:true}).waitFor();
    await gallery.getByRole('button',{name:'Game system'}).click();
    await image.evaluate(el=>el.decode());
    assert.match(await image.getAttribute('src'),/system-pipeline\/00-System-Pipeline/);
    assert.ok(await gallery.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'System gallery overflow at '+width);
    await capture('system-'+width);
    if(width===1024){
      for(const name of ['Overview','Setup','Turns','Rooms','Saves']){
        await gallery.getByRole('button',{name,exact:true}).click();
        await image.evaluate(el=>el.decode());
        assert.equal(await gallery.getByRole('link',{name:'SVG'}).getAttribute('href'),await image.getAttribute('src'));
        await download('4K PNG');
        await download('SVG');
      }
    }else if(width===390){
      assert.match(await gallery.getByRole('link',{name:'Download all'}).getAttribute('href'),/Painted-Realms-System.zip/);
      await download('Download all');
    }
    await click(page,/^Present$/);
    await gallery.locator('.diagram-present-tools').waitFor();
    await page.keyboard.press('3');
    assert.match(await image.getAttribute('src'),/03-Rooms/);
    await image.click();
    assert.match(await image.getAttribute('src'),/04-Saves/);
    await click(page,/^Exit$/);
    await click(page,'Zoom in');
    await gallery.getByRole('button',{name:'AI pipeline',exact:true}).click();
    assert.match(await image.getAttribute('src'),/00-AI-Pipeline/);
    await gallery.getByRole('button',{name:'Zoom in'}).waitFor();
    await page.keyboard.press('Escape');
    await gallery.waitFor({state:'detached'});
    assert.ok(await launch.evaluate(el=>el===document.activeElement));
  }
  await page.keyboard.press('Escape');
  await launch.waitFor({state:'detached'});
  const campLink=page.getByRole('button',{name:'Game & AI diagrams',exact:true});
  for(const [width,height] of sizes){
    await page.setViewportSize({width,height});
    await campLink.focus();
    await capture('camp-'+width);
    if(width===1366)await page.keyboard.press('Enter');
    else await campLink.click();
    await gallery.waitFor();
    await gallery.getByRole('button',{name:'AI pipeline',pressed:true}).waitFor();
    await gallery.getByRole('button',{name:'Gameplay',exact:true}).click();
    await image.evaluate(el=>el.decode());
    assert.match(await image.getAttribute('src'),/ai-pipeline\/03-Gameplay/);
    await gallery.getByRole('button',{name:'Game system',exact:true}).click();
    await gallery.getByRole('button',{name:'Overview',pressed:true}).waitFor();
    await gallery.getByRole('button',{name:'Saves',exact:true}).click();
    await image.evaluate(el=>el.decode());
    assert.match(await image.getAttribute('src'),/system-pipeline\/04-Saves/);
    await page.keyboard.press('Escape');
    await gallery.waitFor({state:'detached'});
    assert.ok(await campLink.evaluate(el=>el===document.activeElement));
  }
  await page.close();
  console.log('AI and game system diagrams from Camp and Settings, downloads, zoom and presentation passed');
}

async function campTrailer(page, origin) {
  const movie='**/trailer/roll-for-persuasion.mp4';
  const requests=[];
  page.on('request',r=>{if(r.url().endsWith('.mp4'))requests.push(r.url())});
  await page.goto(origin);
  await page.locator('.title-screen[aria-busy="false"]').waitFor();
  const launch=page.getByRole('button',{name:'Watch trailer'});
  const dialog=page.getByRole('dialog',{name:'Roll for Persuasion'});
  await launch.focus();
  assert.deepEqual(requests,[]);
  await page.keyboard.press('Enter');
  await dialog.waitFor();
  const supported=await page.evaluate(()=>!!document.createElement('video').canPlayType('video/mp4; codecs="avc1.640029, mp4a.40.2"'));
  if(supported){
    await page.waitForFunction(()=>{
      const v=document.querySelector('video');
      return v?.currentTime>0&&v.buffered.length&&v.buffered.end(0)>33;
    });
    const video=dialog.locator('video');
    assert.ok(await video.evaluate(v=>v.muted&&v.controls&&v.playsInline&&v.videoWidth===1920));
    await video.evaluate(v=>{v.currentTime=33});
    await page.waitForFunction(()=>{
      const v=document.querySelector('video');
      return v&&!v.seeking&&v.currentTime>=33&&v.textTracks[0]?.cues?.length>0;
    });
  }
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'detached'});
  assert.ok(await launch.evaluate(el=>el===document.activeElement));
  await page.setViewportSize({width:390,height:844});
  await page.route(movie,r=>r.fulfill({status:503}));
  await launch.click();
  await dialog.getByRole('link',{name:'Watch on Google Drive'}).waitFor();
  await page.unroute(movie);
  await dialog.getByRole('button',{name:'Try again'}).click();
  if(supported)await page.waitForFunction(()=>document.querySelector('video')?.currentTime>0);
  await dialog.getByRole('button',{name:'Close dialog'}).click();
  await dialog.waitFor({state:'detached'});
  assert.equal(await page.locator('video').count(),0);
  await page.close();
  console.log('Camp trailer, keyboard return and mobile recovery passed',supported?'with playback':'(no H.264 decoder)');
}

async function quickStart(page, origin) {
  const ai=await mockMasterAI(page);
  await page.setViewportSize({width:320,height:568});
  await page.goto(origin);
  await click(page,/New quest/i);
  await click(page,/Quick start/i);
  const roll=()=>page.locator('.qs-summary-row strong').allTextContents();
  await page.getByText('Quick start · No live AI',{exact:true}).waitFor();
  const first=await roll();
  const change=page.getByRole('button',{name:'Change guide'});
  const choices=page.getByRole('group',{name:'Choose a Game Master'});
  await change.click();
  assert.equal(await choices.getByRole('button').count(),16);
  const current=choices.getByRole('button',{pressed:true});
  assert.equal(await current.count(),1);
  await page.keyboard.press('Escape');
  assert.equal(await change.getAttribute('aria-expanded'),'false');
  assert.ok(await change.evaluate(el=>document.activeElement===el));
  await change.click();
  const next=await current.innerText()==='Pip'?'Lyra':'Pip';
  await choices.getByRole('button',{name:next,exact:true}).click();
  assert.deepEqual(await roll(),first);
  assert.equal(await change.getAttribute('aria-expanded'),'false');
  await change.click();
  assert.equal(await current.innerText(),next);
  await page.keyboard.press('Escape');
  await click(page,/Roll again/i);
  const second=await roll();
  assert.equal(second.length,2);
  assert.ok(second.every((label,i)=>label!==first[i]));
  await click(page,/Use starter quest/i);
  await change.click();
  assert.equal(await current.innerText(),'Alden');
  await choices.getByRole('button',{name:'Pip',exact:true}).click();
  const short = page.getByRole('radio',{name:'Short',exact:true});
  await short.waitFor();
  assert.equal(await short.getAttribute('aria-checked'),'true');
  const count = page.locator('.qs-party-options .qs-note');
  assert.equal(await count.innerText(),'2 companions');
  await click(page,/Advanced options/i);
  // The waystone is within Corin's first move on this board.
  await page.getByLabel('World seed').fill('waystone-6');
  const picker = page.getByRole('combobox',{name:'Companions',exact:true});
  await picker.selectOption('0');
  await page.locator('.qs-alone').waitFor();
  assert.equal(await count.innerText(),'No companions');
  await picker.selectOption('1');
  assert.equal(await count.innerText(),'1 companion');
  assert.equal(await page.locator('.qs-alone').count(),0);
  await click(page,/Begin adventure/i);
  await page.locator('.ph-end').waitFor({state:'attached'});
  const proceed=page.getByRole('button',{name:/^Continue$/i});
  const enter=page.getByRole('button',{name:/^Enter /i});
  await proceed.or(enter).first().waitFor();
  if(await proceed.isVisible())await proceed.click();
  await page.locator('.gm-opening .gm-figure img[src="/art/guides/jester.webp"]').waitFor();
  assert.deepEqual(ai.calls,[]);
  assert.deepEqual(ai.paints,[]);
  console.log('Quick Start guide, built-in story and solo companion choices passed');
  await enter.click();
  const later=page.getByRole('button',{name:/^Later$/i});
  if(await later.isVisible())await later.click();
  await page.setViewportSize({width:1366,height:820});
  const hero=page.locator('.board-actor[aria-label^="Corin Vale,"]');
  const hint=page.locator('.actor-tooltip:visible');
  await hero.locator('.actor-hit').hover();
  await hint.filter({hasText:/Power strike.*extra damage/i}).waitFor();
  assert.ok(await hero.getAttribute('aria-describedby'));
  assert.equal(await hero.locator('.hero-pose').getAttribute('data-speed'),'skip');
  await page.keyboard.press('Escape');
  await hint.waitFor({state:'hidden'});
  await page.mouse.move(0,0);
  await page.locator('.ph-member').first().focus();
  await hint.filter({hasText:/Power strike/i}).waitFor();
  await page.keyboard.press('Enter');
  await page.locator('.hero-details .hs-ability').first().waitFor();
  await hint.waitFor({state:'hidden'});
  await click(page,/Close dialog/);
  await page.locator('.ph-action').filter({hasText:'Guard'}).hover();
  await page.locator('.app-button-tooltip:visible').filter({hasText:/lower die/i}).waitFor();
  console.log('Hero hover, keyboard inspection, power and guard explanations passed');
  for(const name of ['Abilities','Pack']){
    await page.locator('.ph-kit-buttons').getByRole('button',{name,exact:true}).click();
    const panel=page.locator('dialog.field-kit');
    await panel.getByText(name==='Abilities'?/Refills each new chapter/:/If you fall/).first().waitFor();
    await page.keyboard.press('Escape');
    await panel.waitFor({state:'detached'});
  }
  const object=page.locator('.board-object[data-board-hit="chest"]');
  await object.press('Enter');
  await page.locator('dialog.board-choice').getByText(/Defeat the guardians/).waitFor();
  await page.keyboard.press('Escape');
  const chest=page.locator('.game-board [aria-label="Chest"]');
  const bubble=page.locator('.board-thought');
  const lookAtChest=async()=>{
    const box=await chest.boundingBox();
    await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
    await bubble.filter({hasText:/guardians/i}).waitFor();
    await page.mouse.move(0,0);
    await bubble.locator('strong').waitFor({state:'hidden'});
  };
  await lookAtChest();
  const camera=page.getByRole('button',{name:'Camera controls'});
  const zoom=page.getByRole('button',{name:'Zoom in',exact:true});
  assert.ok(!(await zoom.isVisible()));
  await camera.click();await zoom.waitFor();
  await page.keyboard.press('Escape');
  assert.ok(!(await zoom.isVisible()));
  const stone=page.locator('.board-ground-overlay [aria-label="Waystone"]');
  await stone.waitFor();
  const position=await stone.getAttribute('transform');
  await click(page,/Show the tactical map/);
  await page.getByRole('button',{name:'Show the scene'}).waitFor();
  assert.equal(await stone.getAttribute('transform'),position);
  await lookAtChest();
  await click(page,/Show the scene/);
  await page.setViewportSize({width:320,height:568});
  assert.equal(await page.locator('.intent-line').count(),0);
  await page.locator('.ph-turn.foe').first().click();
  await page.locator('.intent-line.chosen').first().waitFor({state:'attached'});
  await page.locator('.foe-temper').click();
  await page.locator('dialog[open] .od-tip').filter({hasText:/Once at/}).waitFor();
  await click(page,/Close dialog/);
  const approach=page.getByRole('button',{name:/Preview route to /});
  await approach.waitFor();
  for(const [width,height] of screens){
    await page.setViewportSize({width,height});
    const before=await page.locator('.ph-hero-stats').innerText();
    await approach.click();
    await page.locator('.board-route-cost').filter({hasText:/still out of reach|% to hit/}).waitFor();
    assert.equal(await page.locator('.ph-hero-stats').innerText(),before);
    if(process.env.GAME_SCREENSHOTS)await page.screenshot({path:'outputs/route-'+width+'.png'});
  }
  await click(page,/Clear selection/);
  for(const [width,height] of screens){
    await page.setViewportSize({width,height});
    const overflow=await page.locator('.ph-actions').evaluate(async row=>{
      await document.fonts.ready;
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      return row.scrollWidth-row.clientWidth;
    });
    assert.ok(overflow<=1,`Starting actions overflow by ${overflow}px at ${width} × ${height}`);
    if(process.env.GAME_SCREENSHOTS)await page.screenshot({path:'outputs/hud-'+width+'.png'});
  }
  await click(page,/Sites · Explore/);
  const dialog=page.locator('dialog.ws-dialog[open]');
  await click(page,/^Field$/);
  await dialog.getByText('High ground',{exact:true}).waitFor();
  assert.equal(await dialog.getByText('Thorns',{exact:true}).count(),2);
  if(process.env.GAME_SCREENSHOTS)await page.screenshot({path:'outputs/terrain.png'});
  await click(page,/^Landmark$/);
  await dialog.locator('.site-emblem').waitFor();
  await click(page,/^Gear$/);
  assert.equal(await dialog.locator('[data-relic]:disabled').count(),3);
  await page.setViewportSize({width:390,height:844});
  if(process.env.GAME_SCREENSHOTS)await page.screenshot({path:'outputs/gear.png'});
  await click(page,/^Runes$/);
  await dialog.locator('.ws-option').first().waitFor();
  assert.equal(await dialog.locator('.ws-option').count(),3);
  await checkLayout(page,'dialog.ws-dialog[open]',['.modal-head','.ws-hint','[data-rune=ember]','[data-rune=bloom]','[data-rune=gale]'],'.modal-head button');
  await page.setViewportSize({width:390,height:844});
  if(process.env.GAME_SCREENSHOTS)await page.screenshot({path:'outputs/stone-mobile.png'});
  await click(page,/Preview route/);
  const preview=page.locator('.board-route-cost');
  await preview.waitFor();
  assert.match(await preview.innerText(),/free rune/);
  await page.keyboard.press('Enter');
  await page.locator('.ws-trigger[data-ready=true]').waitFor();
  await click(page,/Sites · Explore/);
  await dialog.locator('[data-rune=gale]:enabled').click();
  await dialog.waitFor({state:'detached'});
  await page.locator('.ph-hero-face').click();
  await page.locator('.ws-history [data-rune=gale]').waitFor();
  await click(page,/Close dialog/);
  await click(page,/Sites · Explore/);
  await click(page,/Preview route/);
  await preview.filter({hasText:/Dawn prism in reach/}).waitFor();
  await page.keyboard.press('Enter');
  await page.locator('.ws-trigger[data-ready=true]').waitFor();
  await click(page,/Sites · Explore/);
  await dialog.locator('.site-targets').filter({hasText:/Corin/}).waitFor();
  if(process.env.GAME_SCREENSHOTS)await page.screenshot({path:'outputs/landmark.png'});
  await click(page,/Channel light/);
  await page.locator('.board-ground-overlay [aria-label="Dawn prism · spent"]').waitFor();
  console.log('Enemy temperament, map switch, rune choice, hero sheet and landmark activation passed');
  // Stay in formation until the companion lands a hit. Previewing it costs no action.
  const follow=page.locator('.ph-follow');
  for(let round=1;round<=3&&!await follow.count();round++){
    await page.locator('.ph-action').filter({hasText:'Guard'}).click();
    await page.locator('.ph-end').click();
    await page.locator(`.ph-turns[aria-label$="round ${round+1}"]`).waitFor({state:'attached'});
    await page.locator('.ph-end:enabled').waitFor();
  }
  await follow.waitFor();
  await page.locator('.ph-decide').click();
  const choice=page.locator('dialog.party-decision[open]');
  await choice.waitFor();
  assert.equal(await choice.locator('[data-choice]').count(),2);
  for(const [width,height] of screens){
    await page.setViewportSize({width,height});
    const overflow=await choice.evaluate(d=>d.scrollWidth-d.clientWidth);
    assert.ok(overflow<=1,`Party decision wider than dialog at ${width}`);
    if(process.env.GAME_SCREENSHOTS)await page.screenshot({path:'outputs/decision-'+width+'.png'});
  }
  await choice.getByRole('button',{name:'Keep playing'}).click();
  for(const [width,height] of screens){
    await page.setViewportSize({width,height});
    assert.ok(await follow.isVisible());
    assert.ok(await page.locator('.ph-ask').isVisible());
    if(process.env.GAME_SCREENSHOTS)await page.screenshot({path:'outputs/team-'+width+'.png'});
  }
  await page.setViewportSize({width:390,height:844});
  const stats=await page.locator('.ph-hero-stats').innerText();
  await follow.click();
  await page.locator('.ph-hint').filter({hasText:/Follow-up with/}).waitFor();
  assert.equal(await page.locator('.ph-hero-stats').innerText(),stats);
  await page.locator('.ph-odds').click();
  await page.locator('dialog[open] .od-note').filter({hasText:/Follow-up with/}).waitFor();
  await click(page,/Close dialog/);
  await click(page,/Clear selection/);
  await page.locator('.ph-decide').click();
  await choice.locator('[data-choice=pursue]').click();
  await choice.waitFor({state:'detached'});
  await page.locator('.ph-decide').waitFor({state:'detached'});
  assert.notEqual(await page.locator('.ph-hero-stats').innerText(),stats);
  console.log('Companion setup, Game Master preview and follow-up odds passed');
  await page.locator('.ph-ask').click();
  const trial=page.locator('.gm-trial');
  await trial.getByText(/Promise me safe passage/).waitFor();
  await click(page,/^Back to questions$/);
  await page.locator('.gm-idea').click();
  await trial.locator('#gm-intent').fill('I teleport directly to the end');
  await click(page,/^Preview idea$/);
  await trial.getByText(/can’t resolve that here/).waitFor();
  await trial.locator('#gm-intent').fill('I search for supplies');
  await click(page,/^Preview idea$/);
  await trial.getByText(/Investigation · \d+%/).waitFor();
  await checkLayout(page,'.gm-ask[open]',['.gm-title','.gm-figure','.gm-panel'],'footer .gm-primary');
  for(const [width,height] of screens){
    await page.setViewportSize({width,height});
    const roll=trial.getByRole('button',{name:'Roll Investigation'});
    await roll.scrollIntoViewIfNeeded();
    await roll.click({trial:true});
    if(process.env.GAME_SCREENSHOTS)await page.screenshot({path:'outputs/idea-'+width+'.png'});
  }
  await click(page,/^Roll Investigation$/);
  await trial.waitFor({state:'detached'});
  await page.locator('.ph-action').filter({hasText:'Guard'}).waitFor({state:'detached'});
  await page.locator('.ph-ask').click();
  assert.equal(await page.locator('.gm-idea').count(),0);
  await click(page,/What do you remember about our choices/);
  await page.locator('.gm-asked + .gm-line').filter({hasText:/Investigation/}).waitFor();
  await click(page,/Return to the encounter/i);
  console.log('Idea preview, skill roll and party memory passed');
}

async function seedJournal(page){
  for(const action of [/New quest/i,/Quick start/i,/Use starter quest/i,/Begin adventure/i])await click(page,action);
  await page.locator('.ph-hero').waitFor({state:'attached'});
  await page.evaluate(async()=>{
    const db=await new Promise((resolve,reject)=>{const req=indexedDB.open('painted-realms.library.v1');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});
    const tx=db.transaction('adventures','readwrite'),store=tx.objectStore('adventures');
    const rows=store.getAll();
    rows.onsuccess=()=>{
      const [r]=rows.result;
      store.put({...r,meta:{...r.meta,id:'unavailable',title:'Host · MZKCTG',status:'unavailable',updatedAt:r.meta.updatedAt+1000},game:null});
      for(let i=1;i<=9;i++){
        const title=['','The Ashen Reach','Flooded Signal Tower','The Map at the Edge of the World','The Quiet Mountain','The Lost Letter','The Golden Ring','A Whisper in the Dark','The Last Chapter','Lanterns at Dusk'][i];
        store.put({...r,meta:{...r.meta,id:'slot-'+i,title,biome:i===1?'coast':i===2?'ruins':r.meta.biome,updatedAt:r.meta.updatedAt-i*3600000,archived:i===9,status:i===8?'victory':'playing',round:i},game:{...r.game,round:i}});
      }
    };
    await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error)});db.close();
  });
  await page.reload();
  await page.getByRole('button',{name:/Browse all/i}).waitFor();
}

async function checkBeacon(page,origin){
  await page.goto(origin);
  await seedJournal(page);
  const cards=page.locator('.recent-card[data-save]');
  const resume=page.locator('.camp-continue');
  const camp=page.locator('.title-screen');
  await cards.first().locator('.cover-hero img').first().waitFor();
  const cardTop=()=>cards.first().evaluate(el=>el.getBoundingClientRect().top+el.closest('main').scrollTop);
  const start=await cardTop();
  await camp.evaluate(el=>{el.scrollTop=64});
  await page.getByRole('tab',{name:/In progress/}).waitFor();
  assert.ok(Math.abs(await cardTop()-start)<1);
  await camp.evaluate(el=>{el.scrollTop=0});
  await page.getByRole('button',{name:/Browse all/}).waitFor();
  assert.equal(await cards.count(),8);
  const checkInk=async()=>{
    const colors=await resume.evaluate(el=>[...el.querySelectorAll('svg,span,small')].map(part=>getComputedStyle(part).color));
    const ink='rgb(48, 28, 11)';
    assert.deepEqual(colors,[ink]);
    assert.equal(await resume.evaluate(el=>getComputedStyle(el).color),ink);
  };
  await checkInk();
  await resume.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  assert.ok(await resume.evaluate(b=>b.matches(':focus-visible')));
  await checkInk();
  await resume.hover();
  await checkInk();
  await page.mouse.down();
  await checkInk();
  await page.mouse.move(2,2);
  await page.mouse.up();

  const headline=page.locator('.camp-focus h1');
  await cards.nth(1).click();
  await page.getByRole('dialog',{name:'The Ashen Reach'}).waitFor();
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({state:'detached'});
  assert.match(await headline.innerText(),/The Ashen Reach/);
  await page.locator('.title-art img[src="/art/title/coast.webp"]').waitFor();
  await cards.nth(1).press('ArrowRight');
  assert.match(await headline.innerText(),/Flooded Signal Tower/);
  assert.equal(await cards.nth(2).getAttribute('data-selected'),'true');
  await page.locator('.title-art img[src="/art/title/castle.webp"]').waitFor();
  await page.keyboard.press('Escape');
  assert.ok(await resume.evaluate(b=>b===document.activeElement));

  for(const [width,height] of screens){
    await page.setViewportSize({width,height});
    assert.ok(await page.locator('.title-screen').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Camp overflow at '+width);
    assert.ok(await resume.evaluate(el=>el.getBoundingClientRect().width<=innerWidth));
    if(width<820||height<500){
      for(const name of ['New quest','Play with friends']){
        await page.getByRole('button',{name,exact:true}).click();
        const options=page.locator('.title-branch');
        await options.waitFor();
        assert.ok(await options.evaluate(el=>el.scrollWidth<=el.clientWidth+1),name+' overflow at '+width);
        await page.keyboard.press('Escape');
        await options.waitFor({state:'hidden'});
      }
    }
  }
  await page.setViewportSize({width:390,height:844});
  await cards.nth(2).click();
  const details=page.getByRole('dialog',{name:'Flooded Signal Tower'});
  await details.waitFor();
  assert.match(await details.innerText(),/Round 2/i);
  assert.ok(await details.locator('.quest-member').count()>=2);
  await page.keyboard.press('Escape');
  await details.waitFor({state:'detached'});
  await page.setViewportSize({width:1366,height:820});
  await page.keyboard.press('Escape');
  await resume.click();
  await page.locator('.ph-hero').waitFor({state:'attached'});
  assert.match(await page.locator('.ph-title').innerText(),/round 2/i);
  await page.close();
  console.log('Camp contrast, scenery, party details and resuming the chosen quest passed');
}

async function campStarter(page,origin){
  await page.goto(origin);
  await page.locator('.title-screen[aria-busy="false"]').waitFor();
  await page.evaluate(()=>localStorage.setItem('painted-realms-creator-v2-solo','older custom draft'));
  const firstSet=await page.locator('.starter-card strong').allTextContents();
  const titles=[...firstSet];
  for(let i=0;i<2;i++){
    await click(page,/Next starter tales/i);
    titles.push(...await page.locator('.starter-card strong').allTextContents());
  }
  assert.equal(new Set(titles).size,9);
  await click(page,/Next starter tales/i);
  assert.deepEqual(await page.locator('.starter-card strong').allTextContents(),firstSet);
  await click(page,/Previous starter tales/i);
  assert.deepEqual(await page.locator('.starter-card strong').allTextContents(),titles.slice(6,9));
  await page.locator('.starter-card').last().press('ArrowRight');
  assert.equal(await page.locator('.starter-card:focus strong').textContent(),firstSet[0]);
  await page.locator('.starter-card').first().press('ArrowLeft');
  assert.equal(await page.locator('.starter-card:focus strong').textContent(),titles[8]);
  await click(page,/Next starter tales/i);
  await page.locator('.starter-card').filter({hasText:'Salt and Silver'}).click();
  await click(page,/Choose hero/i);
  await page.getByRole('heading',{name:/Choose a hero for Salt and Silver/}).waitFor();
  await click(page,/Play as Corin/);
  await page.locator('.qs-summary-row').filter({hasText:'Salt and Silver'}).waitFor();
  await click(page,/Begin adventure/i);
  await page.locator('.ph-hero').waitFor({state:'attached'});
  assert.equal(await page.evaluate(()=>localStorage.getItem('painted-realms-creator-v2-solo')),'older custom draft');
  await page.goto(origin+'/#games');
  await page.reload();
  await page.getByRole('tab',{name:/In progress/}).waitFor();
  assert.deepEqual(await page.locator('.starter-card strong').allTextContents(),titles.slice(3,6));
  await page.locator('.recent-card[data-save]').filter({hasText:'Salt and Silver'}).click();
  await click(page,/^Delete$/i);
  await page.getByRole('dialog',{name:'Delete saved adventure?'}).waitFor();
  await click(page,/^Delete adventure$/i);
  await page.locator('.quest-details').waitFor({state:'detached'});
  assert.equal(await page.locator('.recent-card[data-save]').count(),0);
  await page.close();
  console.log('Starter tale, preserved draft, direct library link and delete confirmation passed');
}

async function journal(page,origin){
  await page.goto(origin);
  const button=name=>page.getByRole('button',{name,exact:true});
  const focused=name=>button(name).and(page.locator(':focus')).waitFor();
  const press=key=>page.keyboard.press(key);
  const tab=name=>page.getByRole('tab',{name,selected:true}).waitFor();
  // The server-rendered title can appear before the interactive menu has hydrated.
  await page.locator('.title-screen[aria-busy="false"]').waitFor();
  await press('ArrowDown');await focused('New quest');
  await press('ArrowRight');await focused('Quick start');
  await press('ArrowDown');await focused('Create your own');
  await press('ArrowLeft');await focused('New quest');
  await press('ArrowDown');await focused('Play with friends');
  await press('Space');await focused('Gather party');
  await press('Tab');await focused('Join party');
  await press('Escape');await focused('Play with friends');
  await button('New quest').hover();
  await button('Quick start').waitFor();
  await button('Play with friends').hover();
  const join=button('Join party');
  await join.hover();
  assert.ok((await join.boundingBox()).x>(await button('Play with friends').boundingBox()).x+300);
  await page.mouse.move(5,5);
  await join.waitFor({state:'hidden'});
  await seedJournal(page);
  await click(page,/Browse all/i);
  await tab(/In progress/);
  const cards=page.locator('.recent-card[data-save]');
  await page.locator('.quest-unavailable summary').click();
  await click(page,/Host · MZKCTG/);
  await page.locator('.quest-details').waitFor();
  assert.equal(await page.locator('.quest-details .qd-main').count(),0);
  await press('Escape');await page.locator('.quest-details').waitFor({state:'detached'});
  await page.getByRole('tab',{name:/In progress/}).click();
  await press('ArrowRight');await tab(/Finished/);
  await cards.first().click();
  await button('Watch replay').waitFor();
  await press('Escape');
  await page.getByRole('dialog').waitFor({state:'hidden'});
  await page.getByRole('tab',{name:/Archived/}).click();
  await tab(/Archived/);assert.equal(await cards.count(),1);
  await press('ArrowLeft');await tab(/Finished/);
  await press('ArrowLeft');await tab(/In progress/);
  await press('ArrowDown');await press('ArrowRight');
  assert.match(await page.locator('.recent-card:focus').innerText(),/Ashen Reach/i);
  await press('ArrowRight');await press('Enter');
  await page.getByText('Saved board',{exact:false}).first().click();
  await page.getByRole('img',{name:/Saved board .*round 2/}).waitFor();
  await button('Rename').click();
  await page.getByRole('dialog',{name:'Rename adventure'}).waitFor();
  await press('ArrowRight');await press('Escape');
  await page.locator('.quest-confirm').waitFor({state:'detached'});
  await button('Pin').click();await button('Unpin').click();
  await page.getByRole('button',{name:'Pin',exact:true,disabled:false}).waitFor();
  await press('Escape');
  await page.getByRole('dialog').waitFor({state:'detached'});
  await button('Search saved adventures').click();
  const input=page.getByRole('searchbox');
  await input.fill('Reach');await press('ArrowLeft');await press('Enter');
  assert.equal(await cards.count(),1);
  await press('Escape');assert.equal(await input.inputValue(),'');
  await input.fill('Lanterns at Dusk');assert.equal(await cards.count(),1);
  assert.match(await cards.first().innerText(),/Archived/i);
  await button('Close search').click();
  await tab(/In progress/);
  for(const [width,height] of screens){
    await page.setViewportSize({width,height});
    await button('Back to camp').waitFor();
    assert.ok(await page.locator('.recent-quests').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    assert.equal(await cards.count(),8);
  }
  await button('Back to camp').click();
  await page.setViewportSize({width:1366,height:820});
  await button('Browse all').click();
  await tab(/In progress/);
  await press('Escape');await button('Browse all').click();
  await tab(/In progress/);
  await cards.nth(2).click();
  await page.locator('.quest-details .qd-main').click();
  await page.locator('.ph[data-light] .ph-hero').waitFor({state:'attached'});
  assert.match(await page.locator('.ph-title').innerText(),/round 2/i);
  await page.close();
  console.log('Camp hover, keyboard navigation, journal previews and continuing the selected save passed');
}

async function solo(page, origin) {
  const posts = [];
  page.on('request', req=>{
    if (req.method()!=='POST') return;
    const url = new URL(req.url()).pathname;
    if (url.startsWith('/api/')) posts.push([url, req.postDataJSON()?.generate]);
  });
  await page.goto(origin);
  for (const name of [/New quest/i, /Create your own/i, /Next portrait/i, /Continue to world/i]) await click(page,name);
  await page.locator('#world-message').fill('On the fogbound coast, find Mira in a flooded signal tower. Save a stranded ferry. Water drops for footsteps and thunder for attacks.');
  await click(page,/^Create world$/i);
  await page.locator('.world-cues summary').click();
  assert.equal(await page.getByRole('combobox',{name:'Footsteps',exact:true}).inputValue(),'droplets');
  assert.equal(await page.getByRole('combobox',{name:'Combat',exact:true}).inputValue(),'thunder');
  await page.getByRole('combobox',{name:'Combat',exact:true}).selectOption('bell');
  await click(page,/^Preview combat$/i);
  await page.locator('.world-cues summary').click();
  for (const name of [/Accept world/i, /Heroes from this world/i]) await click(page,name);
  const ideas = page.locator('dialog.hero-ideas .idea-card');
  await ideas.first().waitFor();
  assert.equal(await ideas.count(),3);
  await ideas.first().locator('button').first().click();
  for (const name of [/Save story hero/i, /Play as /i, /Begin adventure/i]) await click(page,name);
  const parts = ['.gm-title','.gm-figure','.gm-panel'];
  await checkLayout(page, '.gm-opening[open]', parts, '.gm-primary');
  await click(page,/^Enter /i);
  await page.locator('.ph-ask').click();
  await checkLayout(page, '.gm-ask[open]', parts, '.gm-primary');
  await click(page,/What should I do next/i);
  await page.locator('.gm-asked + .gm-line').waitFor();
  await click(page,/Return to the encounter/i);
  const hero = page.locator('.ph-hero');
  await page.setViewportSize({width:1366,height:820});
  const saved = await hero.innerText();
  await page.reload();
  await click(page,/Browse all/i);
  await page.locator('.recent-card[data-save]').click();
  await click(page,/^Archive$/i);
  await page.getByRole('tab',{name:/Archived.*1/}).waitFor();
  await click(page,/^Back to camp$/i);
  await page.reload();
  await page.getByRole('button',{name:'New quest',exact:true,disabled:false}).waitFor();
  assert.equal(await page.locator('.recent-card[data-save]').count(),0);
  await click(page,/Saved adventures/i);
  await page.getByRole('tab',{name:/Archived/}).click();
  await page.locator('.recent-card[data-save]').click();
  await click(page,/^Restore$/i);
  await page.getByRole('tab',{name:/In progress.*1/}).waitFor();
  await click(page,/^Back to camp$/i);
  await click(page,/Continue quest/i);
  await hero.waitFor({state:'attached'});
  assert.equal(await hero.innerText(),saved);
  // The only server work is a free match against existing art, with painting disabled.
  assert.deepEqual(posts, [['/api/ai/world-art', false]]);
  console.log('Solo creation, opening, guidance, layout and resume passed');
}

async function party(host, guest, phone, origin) {
  // Give the guest a deterministic speech device that keeps reading until interrupted.
  await guest.addInitScript(()=>{
    window.heard=[];
    Object.defineProperty(window,'speechSynthesis',{value:Object.assign(new EventTarget(),{
      getVoices:()=>[],speak:line=>{window.heard.push(line.text);line.onstart?.()},cancel(){},pause(){},resume(){}
    })});
    Object.defineProperty(window,'SpeechSynthesisUtterance',{value:class {constructor(text){this.text=text;}}});
  });
  await host.goto(origin);
  for (const name of [/Play with friends/i, /Gather party/i]) await click(host,name);
  const code = await host.locator('.camp-code').innerText();
  const invite = origin+'/?room='+code;
  await host.locator('.pace-setting select').selectOption('30');
  await click(host,/^Create quest$/);
  await click(host,/Next portrait/i);
  await guest.goto(invite);
  await click(guest,/^Join party/i);
  await checkLayout(guest, 'main[aria-labelledby="jp-hero-title"]',
    ['#jp-hero-title','.jp-joining','.realm-tools'],'.qs-footer button:last-child');
  await guest.getByRole('button',{name:/Create your own hero/}).click();
  await guest.locator('input[name="own-hero-name"]').fill('Rook');
  await click(guest,/^Done$/);
  await click(guest,/^Join as Rook$/);
  await guest.locator('.camp-action').getByText(/Waiting for the host/).waitFor();
  for (const name of [/Continue to world/i, /Browse starter worlds/i, /Use this world/i, /Play as /i, /Save quest to camp/i]) await click(host,name);
  await host.locator('.camp-list').getByText('Rook',{exact:true}).waitFor();
  await host.locator('.camp-list li').filter({hasText:'Rook'}).getByText(/Online/).waitFor();
  await click(guest,/^Edit hero$/);
  await click(guest,/^Save as Rook$/);
  await host.locator('.camp-list li').filter({hasText:'Rook'}).getByText('Not ready',{exact:true}).waitFor();
  await click(host,/Add companion/i);
  await host.locator('.camp-list [data-state="Bot"]').first().waitFor();
  await click(host,/Add companion/i);
  await guest.locator('.camp-list li').nth(3).waitFor();
  await click(guest,/^Ready$/i);
  await guest.getByRole('button',{name:/Not ready yet/}).waitFor();
  // Wait for the host to receive the guest's ready command before changing the roster.
  await host.getByText('Everyone is ready',{exact:true}).waitFor();
  const seats = host.locator('.camp-list li');
  await seats.nth(3).waitFor();
  for (let i=await seats.count(); i<10; i++) {
    await click(host,/Add companion/i);
    await seats.nth(i).waitFor();
  }
  await checkLayout(host,'.camp',['.camp-title','.camp-art','.camp-invite','.camp-seats','.camp-gm'],'.camp-action button');
  assert.ok(await host.locator('.camp-fire').isVisible());
  await click(host,/^Start quest/i);
  for (const page of [host,guest]) await page.locator('.ph-end').waitFor({state:'attached'});
  assert.equal(await host.locator('.ph-title h1').textContent(),await guest.locator('.ph-title h1').textContent());
  console.log('Two independent players, ten seats and a shared start passed');

  // Hand off the host's seat to an unrelated browser profile using only the visible UI.
  const hero = page=>page.locator('.ph-hero-info strong').first().textContent();
  const hostName = await hero(host);
  assert.notEqual(await hero(guest), hostName);
  await click(host, /^Continue$/i);
  await click(host, /^Enter /i);
  const later = host.getByRole('button',{name:/^Later$/i});
  if (await later.isVisible()) await later.click();
  await click(guest, /^Continue$/i);
  await click(guest, /^Enter /i);
  const guestLater=guest.getByRole('button',{name:/^Later$/i});
  if(await guestLater.isVisible())await guestLater.click();
  await guest.setViewportSize({width:390,height:844});
  await host.locator('.ph-ask').click();
  await host.locator('#ask-own').fill('Which way should we go?');
  await click(host,/^Speak$/);
  await guest.waitForFunction(()=>window.heard.length>0);
  await guest.locator('.ph-ask').click();
  const chat=guest.locator('.gm-chat');
  await chat.getByText('Which way should we go?',{exact:true}).waitFor();
  assert.ok((await chat.boundingBox()).height<844*.85);
  for(const name of ['Pause Game Master','Resume Game Master','Stop Game Master','Mute Game Master replies','Expand chat','Compact chat']){
    await chat.getByRole('button',{name,exact:true}).click();
  }
  const heard=await guest.evaluate(()=>window.heard.length);
  await host.locator('#ask-own').fill('Are there more foes?');
  await click(host,/^Speak$/);
  await chat.getByText('Are there more foes?',{exact:true}).waitFor();
  assert.equal(await guest.evaluate(()=>window.heard.length),heard);
  for(const p of [guest,host])await click(p,/Return to the encounter/i);
  console.log('Shared chat, local voice transport and independent mute passed');
  await click(host, /^Menu$/i);
  await click(host, /^Switch devices$/i);
  await phone.setViewportSize({width:390,height:844});
  await phone.goto(invite);
  await click(phone, /Already playing on another device/i);
  await phone.getByRole('dialog',{name:'Continue on this device'}).waitFor();
  await phone.getByRole('timer').filter({hasText:/[0-3]:\d\d left/}).waitFor();
  await phone.getByRole('img',{name:'Device switch code'}).waitFor();
  const request = phone.locator('.device-digits').filter({hasText:/\d{4} \d{4}/});
  const digits = (await request.innerText()).replace(/\s/g, '');
  if(process.env.GAME_SCREENSHOTS){
    await phone.screenshot({path:'outputs/realms-qa/switch-phone.png'});
    await host.screenshot({path:'outputs/realms-qa/switch-host.png'});
  }
  if(engine==='chromium'){
    // Present actual rendered QR pixels to the camera reader in memory.
    const svg=await phone.locator('.device-pairing svg').evaluate(el=>new XMLSerializer().serializeToString(el));
    await host.evaluate(async svg=>{
      const img=new Image();
      img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
      await img.decode();
      const frame=document.createElement('canvas');frame.width=frame.height=400;
      frame.getContext('2d').drawImage(img,0,0,400,400);
      window.scannerStream=frame.captureStream(6);
      navigator.mediaDevices.getUserMedia=async()=>window.scannerStream;
    },svg);
    await click(host,/Scan QR/);
    await host.waitForFunction(value=>document.querySelector('#device-code')?.value===value,digits);
    await host.waitForFunction(()=>window.scannerStream.getTracks().every(track=>track.readyState==='ended'));
    assert.ok(await phone.getByRole('timer').isVisible(),'Scan still requires approval');
  }
  await host.locator('#device-code').fill(digits.slice(0,4)+' '+digits.slice(4));
  assert.equal(await host.locator('#device-code').inputValue(),digits);
  await click(host, /Approve switch/i);
  await host.getByText(/hero moved|another device/i).first().waitFor();
  assert.equal(await hero(phone), hostName);
  await phone.reload();
  assert.equal(await hero(phone), hostName);
  console.log('Approved device transfer and resume passed');
}

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return {promise, resolve};
}

async function mockMasterAI(page) {
  await enableMockAI(page);
  const calls = [], paints = [], paintId = 'b'.repeat(32);
  let createPlan = null, paintPlan = null;
  await page.route('**/api/quest/create', async route => {
    calls.push(route.request().postDataJSON());
    const plan = createPlan;
    createPlan = null;
    if (plan?.gate) await plan.gate.promise;
    try { await route.fulfill(plan?.reply ?? {status: 500, json: {error: 'Unexpected create request'}}); } catch { /* Browser aborted on cancel. */ }
  });
  await page.route('**/api/ai/paint', async route => {
    paints.push(route.request().postDataJSON());
    const plan = paintPlan;
    paintPlan = null;
    if (plan?.gate) await plan.gate.promise;
    try { await route.fulfill(plan?.reply ?? {status: 500, json: {error: 'Unexpected paint request'}}); } catch { /* Browser aborted on cancel. */ }
  });
  await page.route('**/api/ai/image/' + paintId, route =>
    route.fulfill({path: 'public/art/guides/jester.webp', contentType: 'image/webp'}));
  return {
    calls, paints, paintId,
    planCreate(reply, delayed = true) {
      createPlan = {arrived: page.waitForRequest('**/api/quest/create'), gate: delayed ? deferred() : null, reply};
      return createPlan;
    },
    planPaint(reply, delayed = true) {
      paintPlan = {arrived: page.waitForRequest('**/api/ai/paint'), gate: delayed ? deferred() : null, reply};
      return paintPlan;
    },
  };
}

async function guideVoice(page,origin) {
  // Verify casting and the preview without sending speech to a provider or the speakers.
  await page.addInitScript(()=>{
    window.spoken=[];
    Object.defineProperty(window,'speechSynthesis',{value:{
      getVoices:()=>[{lang:'en-US',name:'Female natural'},{lang:'en-US',name:'Male natural'}],
      cancel(){},addEventListener(){},removeEventListener(){},speak(line){
        window.spoken.push({voice:line.voice?.name,pitch:line.pitch,rate:line.rate});
        line.onend?.();
      }
    }});
    Object.defineProperty(window,'SpeechSynthesisUtterance',{value:class {constructor(text){this.text=text;}}});
  });
  const traffic=[];
  page.on('request',request=>{if(request.method()==='POST'&&/\/api\/(?:quest|audio|ai\/paint)/.test(request.url()))traffic.push(request.url())});
  await page.goto(origin);
  for(const step of [/New quest/i,/Create your own/i,/Next portrait/i])await click(page,step);
  const voice=page.getByRole('combobox',{name:'Game Master voice'});
  await voice.waitFor();
  const direction=page.locator('#master-direction');
  await direction.fill('A kind old man with a silver beard');
  assert.match(await voice.locator('option:checked').innerText(),/Auto · Elder man/);
  await click(page,/^Device sample$/);
  await page.waitForFunction(()=>window.spoken.length>0);
  assert.equal(await page.evaluate(()=>window.spoken[0].voice),'Male natural');
  for (const [width,height] of [[1366,820],[390,844]]){
    await page.setViewportSize({width,height});
    await voice.scrollIntoViewIfNeeded();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(process.env.GAME_SCREENSHOTS)await page.screenshot({path:'outputs/voice-'+width+'.png'});
  }
  await voice.selectOption('elder-woman');
  await direction.fill('A young man');
  assert.equal(await voice.inputValue(),'elder-woman');
  await page.reload();
  await voice.waitFor();
  assert.equal(await voice.inputValue(),'elder-woman');
  await voice.selectOption('');
  assert.match(await voice.locator('option:checked').innerText(),/Auto · Light tenor/);
  assert.deepEqual(traffic,[]);
  await page.close();
  console.log('Guide voice, free device sample, draft and auto casting passed');
}

async function gameMasterReveal(page, reducedPage, origin) {
  const guideNames = /\b(?:Pip|Moxie|Bumbles|Finch|Alden|Lyra|Vael|Hazel|Rowan|Briar|Russet|Moss|Hollow|Vesper|Flint|Veil|Ever-Speaking One)\b/i;
  const ai = await mockMasterAI(page);
  await page.goto(origin);
  for (const step of [/New quest/i, /Create your own/i]) await click(page, step);
  const stage = page.locator('.gm-setup-stage');
  const ether = page.locator('.gm-medallion .gm-ether');
  const art = page.locator('.gm-setup-art');
  const next = page.getByRole('button', {name: /Continue to world/i});
  const review = page.getByRole('button', {name: 'Set Out', exact: true});

  await ether.waitFor();
  assert.equal(await art.count(), 0);
  assert.equal(await stage.locator('blockquote').count(), 0);
  assert.doesNotMatch(await stage.innerText(), guideNames);
  assert.ok(await next.isDisabled());
  assert.equal(await review.getAttribute('aria-haspopup'),'dialog');

  // Typing fields and picking a personality keep ether and trigger no automatic requests.
  await page.locator('#game-master-name').fill('Sable');
  await page.locator('#master-direction').fill('A sharp-tongued lantern keeper');
  const mischievous = page.getByRole('button', {name: 'Mischievous', exact: true});
  await mischievous.click();
  assert.equal(await mischievous.getAttribute('aria-pressed'), 'true');
  await page.getByRole('button', {name: /^Generate$/i}).waitFor();
  assert.ok(await ether.isVisible());
  assert.equal(await art.count(), 0);
  assert.equal(await stage.locator('blockquote').count(), 0);
  assert.ok(await next.isDisabled());
  assert.equal(await review.getAttribute('aria-haspopup'),'dialog');
  assert.deepEqual(ai.calls, []);
  assert.deepEqual(ai.paints, []);

  // Cancelling or failing from ether restores ether and leaves Continue locked.
  const cancelledFromEther = ai.planCreate({json: {source: 'openai', reply: 'Cancelled.', master: {name: 'Ghost', disposition: 'severe', guise: 'skull'}}});
  await click(page, /^Generate$/i);
  await cancelledFromEther.arrived;
  await page.locator('.gm-setup-stage[data-phase="summoning"]').waitFor();
  assert.ok(await ether.isVisible());
  assert.equal(await art.count(), 0);
  await click(page, /^Cancel$/i);
  cancelledFromEther.gate.resolve();
  await page.locator('.gm-setup-stage:not([data-phase="summoning"])').waitFor();
  assert.ok(await ether.isVisible());
  assert.equal(await art.count(), 0);
  assert.ok(await next.isDisabled());

  const failedFromEther = ai.planCreate({status: 503, json: {error: 'Simulated guide outage'}}, false);
  await click(page, /^Generate$/i);
  await failedFromEther.arrived;
  await page.locator('.gm-setup-panel [role="alert"]').filter({hasText: /Simulated guide outage/}).waitFor();
  await page.locator('.gm-setup-stage:not([data-phase="summoning"])').waitFor();
  assert.ok(await ether.isVisible());
  assert.equal(await art.count(), 0);
  assert.ok(await next.isDisabled());

  // Delayed mocked AI response summons with ether, then reveals the portrait and unlocks Continue.
  const firstAI = ai.planCreate({json: {source: 'openai', reply: 'Keep your lantern close.', master: {name: 'Bells', disposition: 'mischievous', guise: 'jester'}}});
  await click(page, /^Generate$/i);
  await firstAI.arrived;
  await page.locator('.gm-setup-stage[data-phase="summoning"]').waitFor();
  assert.ok(await ether.isVisible());
  assert.equal(await art.count(), 0);
  const noImage=ai.planPaint({status:503,json:{error:'Painter unavailable'}});
  firstAI.gate.resolve();
  await noImage.arrived;
  assert.ok(await ether.isVisible());
  assert.equal(await art.count(),0);
  noImage.gate.resolve();
  await page.getByRole('alert').filter({hasText:'Painter unavailable'}).waitFor();
  assert.ok(await next.isDisabled());
  const textCalls=ai.calls.length;
  const retry=ai.planPaint({json:{images:[ai.paintId]}},false);
  await click(page,/^Retry portrait$/);
  await retry.arrived;
  assert.equal(ai.calls.length,textCalls);
  assert.equal(ai.paints[1].description,'A sharp-tongued lantern keeper');
  assert.notEqual(ai.paints[0].requestId,ai.paints[1].requestId);
  await page.locator('.gm-setup-stage[data-phase="ready"] .gm-setup-art').waitFor({state: 'visible'});
  assert.ok(await next.isEnabled());
  assert.match(await stage.locator('blockquote').innerText(), /Keep your lantern close\./);
  const firstSrc = await art.getAttribute('src');
  assert.equal(firstSrc,'/api/ai/image/'+ai.paintId);

  // Explicit portrait stepping and built-in rerolls work cleanly.
  await click(page, /^Next portrait$/i);
  await page.locator(`.gm-setup-stage[data-phase="ready"] .gm-setup-art:not([src="${firstSrc}"])`).waitFor({state: 'visible'});
  await click(page, /^Previous portrait$/i);
  await page.locator(`.gm-setup-stage[data-phase="ready"] .gm-setup-art[src="${firstSrc}"]`).waitFor({state: 'visible'});
  await click(page, /^Random preset$/i);
  await page.locator(`.gm-setup-stage[data-phase="ready"] .gm-setup-art:not([src="${firstSrc}"])`).waitFor({state: 'visible'});
  const rolledSrc = await art.getAttribute('src');
  await click(page, /^Random preset$/i);
  await page.locator(`.gm-setup-stage[data-phase="ready"] .gm-setup-art:not([src="${rolledSrc}"])`).waitFor({state: 'visible'});
  const acceptedSrc = await art.getAttribute('src');

  // Cancelled or failed requests after acceptance restore the last accepted selection.
  const cancelledReroll = ai.planCreate({json: {source: 'openai', reply: 'Ignored reroll.', master: {name: 'Vex', disposition: 'mischievous', guise: 'fool'}}});
  await click(page, /^Generate$/i);
  await cancelledReroll.arrived;
  await page.locator('.gm-setup-stage[data-phase="summoning"]').waitFor();
  assert.ok(await ether.isVisible());
  assert.ok(!(await art.isVisible()));
  await click(page, /^Cancel$/i);
  cancelledReroll.gate.resolve();
  await page.locator(`.gm-setup-stage[data-phase="ready"] .gm-setup-art[src="${acceptedSrc}"]`).waitFor({state: 'visible'});

  const failedReroll = ai.planCreate({status: 500, json: {error: 'Simulated reroll outage'}}, false);
  await click(page, /^Generate$/i);
  await failedReroll.arrived;
  await page.locator('.gm-setup-panel [role="alert"]').filter({hasText: /Simulated reroll outage/}).waitFor();
  await page.locator(`.gm-setup-stage[data-phase="ready"] .gm-setup-art[src="${acceptedSrc}"]`).waitFor({state: 'visible'});

  // Delayed Paint portrait transitions summoning -> ready and restores from draft after reload.
  const painted = ai.planPaint({json: {images: [ai.paintId]}});
  await click(page, /^Paint portrait$/i);
  await painted.arrived;
  await page.locator('.gm-setup-stage[data-phase="summoning"]').waitFor();
  assert.ok(await ether.isVisible());
  assert.ok(!(await art.isVisible()));
  painted.gate.resolve();
  const paintedSrc = '/api/ai/image/' + ai.paintId;
  await page.locator(`.gm-setup-stage[data-phase="ready"] .gm-setup-art[src="${paintedSrc}"]`).waitFor({state: 'visible'});
  assert.equal(ai.paints.length, 3);

  const beforeReload = {calls: ai.calls.length, paints: ai.paints.length};
  await page.reload();
  await page.locator(`.gm-setup-stage[data-phase="ready"] .gm-setup-art[src="${paintedSrc}"]`).waitFor({state: 'visible'});
  assert.ok(await next.isEnabled());
  assert.equal(ai.calls.length, beforeReload.calls);
  assert.equal(ai.paints.length, beforeReload.paints);
  // A lost server asset must not silently turn into a familiar preset.
  await page.route('**'+paintedSrc, route=>route.fulfill({status:404}));
  await page.reload();
  await page.locator('.gm-medallion .gm-missing').waitFor();
  assert.equal(await art.count(),0);
  assert.equal(ai.paints.length,beforeReload.paints);

  // Resuming the saved draft mid-generation would allow a late result to overwrite it.
  for(const step of [/^Back$/i,/New quest/i,/Create your own/i])await click(page,step);
  const resume=page.getByRole('button',{name:/Resume draft/});
  await resume.waitFor();
  const replacing=ai.planCreate({json:{source:'openai',reply:'Cancelled.',master:{name:'Ghost',disposition:'severe',guise:'skull'}}});
  await click(page,/^Generate$/i);
  await replacing.arrived;
  assert.ok(await resume.isDisabled());
  await click(page,/^Cancel$/i);
  replacing.gate.resolve();
  assert.ok(await resume.isEnabled());
  await resume.click();
  await page.locator('.gm-medallion .gm-missing').waitFor();
  assert.equal(ai.paints.length,beforeReload.paints);
  await page.close();

  // Reduced-motion mode keeps static ether and pending feedback without motion animations.
  const reducedAI = await mockMasterAI(reducedPage);
  await reducedPage.goto(origin);
  for (const step of [/New quest/i, /Create your own/i]) await click(reducedPage, step);
  const rStage = reducedPage.locator('.gm-setup-stage');
  const rEther = reducedPage.locator('.gm-medallion .gm-ether');
  const rArt = reducedPage.locator('.gm-setup-art');
  const rNext = reducedPage.getByRole('button', {name: /Continue to world/i});
  const isStatic = loc => loc.evaluate(el =>
    getComputedStyle(el).animationName === 'none' && el.getAnimations({subtree: true}).length === 0
  );
  await rEther.waitFor();
  assert.ok(await isStatic(rEther));
  const staticSky=await rEther.evaluate(canvas=>canvas.toDataURL());
  assert.equal(await rArt.count(), 0);
  assert.ok(await rNext.isDisabled());

  const reducedPending = reducedAI.planCreate({json: {source: 'openai', reply: 'Steady on the road.', master: {name: 'Lyra', disposition: 'steady', guise: 'stargazer'}}});
  await click(reducedPage, /^Generate$/i);
  await reducedPending.arrived;
  await reducedPage.getByRole('button', {name: /^Cancel$/i}).waitFor();
  await reducedPage.getByRole('status').filter({hasText: /Creating/i}).waitFor();
  assert.ok(await rEther.isVisible());
  assert.ok(await isStatic(rEther));
  assert.equal(await rArt.count(), 0);
  assert.equal(await rEther.evaluate(canvas=>canvas.toDataURL()),staticSky);
  reducedAI.planPaint({json:{images:[reducedAI.paintId]}},false);
  reducedPending.gate.resolve();
  await reducedPage.locator('.gm-setup-stage[data-phase="ready"] .gm-setup-art').waitFor({state: 'visible'});
  assert.ok(await rNext.isEnabled());
  assert.equal(await rStage.evaluate(el => el.getAnimations({subtree: true}).length), 0);
  await reducedPage.close();
  console.log('Custom Game Master reveal, cancellation, failure recovery, draft restore and reduced motion passed');
}

const worker = localWorker();
let browser;
try {
  const origin = (await worker.ready).origin;
  await prepareDatabase(worker);
  browser = await browserType.launch(engine==='chromium'?{channel:'chromium',executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{});
  const errors = [];
  async function player(reducedMotion='reduce') {
    const page = await browser.newPage({reducedMotion, viewport:{width:1366,height:820}});
    page.setDefaultTimeout(15000);
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>{
      localStorage.setItem('painted-realms.audio.v1',JSON.stringify({musicOn:false,effectsOn:false,interfaceOn:false}));
      localStorage.setItem('painted-realms.controls.v1',JSON.stringify({turnSpeed:'skip'}));
    });
    return page;
  }
  await titleAudio(await browser.newPage({reducedMotion:'reduce'}),origin);
  await campTrailer(await player(),origin);
  // Chromium stops issuing download events after the 20 individual files in one
  // browser profile. Exercise the two mobile archive links on a fresh profile.
  await aiDiagrams(await player(),origin,screens.filter(([w])=>w>=1000));
  await aiDiagrams(await player(),origin,screens.filter(([w])=>w<1000));
  await recoverAI(await player(), origin);
  await gameMasterReveal(await player('no-preference'), await player('reduce'), origin);
  await draftControls(await player(),origin);
  await guideCollection(await player(),origin);
  await freeformQuest(await player(),origin);
  await worldPaths(await player(),origin);
  await atlasApproval(await player(),origin);
  await heroAndSound(await player(),await player(),origin);
  await assistedQuest(await player(),origin);
  if(engine==='chromium'){
    await guideVoice(await player(),origin);
    await worldAndVoice(await player(),origin);
    await worldScenery(await player(),origin);
    await worldScenery(await player(),origin,'cached');
    await worldScenery(await player(),origin,'damaged');
  }
  await quickStart(await player(), origin);
  await campStarter(await player(),origin);
  await checkBeacon(await player(),origin);
  await journal(await player(),origin);
  await solo(await player(), origin);
  await party(await player(), await player(), await player(), origin);
  assert.deepEqual(errors, []);
} finally {
  try {await browser?.close();} finally {await worker.dispose();}
}
