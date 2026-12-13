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
        configured:{adventures:true}, limits:{campaign:1,day:2,month:3},
      }});
    }
    return route.fulfill({status:503,json:{error:'Simulated connection loss'}});
  });
  await page.goto(origin);
  for (const name of [/New quest/i, /Create your own/i, /Continue to world/i]) await click(page,name);
  const draft = 'Keep Mira as the lighthouse keeper.';
  const field = page.locator('#world-message');
  await field.fill(draft);
  await page.getByRole('button',{name:/Use built-in storyteller/i}).waitFor();
  assert.ok(await page.locator('.world-form button[type=submit]').isDisabled());
  await field.press('Control+Enter');
  await click(page,/^AI Features$/i);
  const retry = page.getByRole('button',{name:/Check again/i});
  await retry.waitFor();
  online = true;
  await retry.click();
  await page.getByText('Shared limits',{exact:true}).waitFor();
  await page.keyboard.press('Escape');
  await page.locator('.world-form button[type=submit]:enabled').waitFor();
  assert.equal(await field.inputValue(),draft);
  assert.deepEqual(posts,[]);
  console.log('AI connection recovery kept the draft without posting it');
}

async function quickStart(page, origin) {
  await page.setViewportSize({width:320,height:568});
  await page.goto(origin);
  await click(page,/New quest/i);
  await click(page,/Quick start/i);
  const short = page.getByRole('radio',{name:'Short',exact:true});
  await short.waitFor();
  assert.equal(await short.getAttribute('aria-checked'),'true');
  const count = page.locator('.qs-party-options .qs-note');
  assert.equal(await count.innerText(),'2 companions');
  await click(page,/Advanced options/i);
  const picker = page.getByRole('combobox',{name:'Companions',exact:true});
  await picker.selectOption('0');
  await page.locator('.qs-alone').waitFor();
  assert.equal(await count.innerText(),'No companions');
  await picker.selectOption('1');
  assert.equal(await count.innerText(),'1 companion');
  assert.equal(await page.locator('.qs-alone').count(),0);
  await click(page,/Begin adventure/i);
  await page.locator('.ph-end').waitFor({state:'attached'});
  console.log('Short quest and solo companion choices passed');
}

async function solo(page, origin) {
  const posts = [];
  page.on('request', req=>{
    if (req.method()!=='POST') return;
    const url = new URL(req.url()).pathname;
    if (url.startsWith('/api/')) posts.push([url, req.postDataJSON()?.generate]);
  });
  await page.goto(origin);
  for (const name of [/New quest/i, /Create your own/i, /Continue to world/i]) await click(page,name);
  await page.locator('#world-message').fill('On the fogbound coast, find Mira in a flooded signal tower. Save a stranded ferry.');
  for (const name of [/^Create world$/i, /Approve world/i, /Continue to hero/i, /Heroes from this world/i]) await click(page,name);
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
  const saved = await hero.innerText();
  await page.reload();
  await click(page,/Continue quest/i);
  await hero.waitFor({state:'attached'});
  assert.equal(await hero.innerText(),saved);
  // The only server work is a free match against existing art, with painting disabled.
  assert.deepEqual(posts, [['/api/ai/world-art', false]]);
  console.log('Solo creation, opening, guidance, layout and resume passed');
}

async function party(host, guest, phone, origin) {
  await host.goto(origin);
  for (const name of [/Play with friends/i, /Gather party/i, /Continue to world/i,
    /Preview starter world/i, /Approve world/i, /Continue to hero/i, /Play as /i, /Gather the Party/i]) {
    await click(host,name);
  }
  const code = await host.locator('.camp-code').innerText();
  const invite = origin+'/?room='+code;
  await guest.goto(invite);
  await click(guest,/^Join party/i);
  await checkLayout(guest, 'main[aria-labelledby="jp-hero-title"]',
    ['#jp-hero-title','.jp-joining','.realm-tools'],'.qs-footer button:last-child');
  for (const name of [/^Join as /i, /^Ready$/i]) await click(guest,name);
  await guest.getByRole('button',{name:/Not ready yet/}).waitFor();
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
  await click(host, /^Menu$/i);
  await click(host, /Move my hero/i);
  await phone.setViewportSize({width:390,height:844});
  await phone.goto(invite);
  await click(phone, /Move my hero here/i);
  const request = phone.locator('.device-digits').filter({hasText:/\d{4} \d{4}/});
  const digits = (await request.innerText()).replace(/\s/g, '');
  await host.locator('#device-code').fill(digits);
  await click(host, /Approve move/i);
  await host.getByText(/hero moved|another device/i).first().waitFor();
  assert.equal(await hero(phone), hostName);
  await phone.reload();
  assert.equal(await hero(phone), hostName);
  console.log('Approved device transfer and resume passed');
}

const worker = localWorker();
let browser;
try {
  const origin = (await worker.ready).origin;
  await prepareDatabase(worker);
  browser = await browserType.launch(engine==='chromium'?{channel:'chromium'}:{});
  const errors = [];
  async function player() {
    const page = await browser.newPage({reducedMotion:'reduce', viewport:{width:1366,height:820}});
    page.setDefaultTimeout(15000);
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>{
      localStorage.setItem('painted-realms.audio.v1',JSON.stringify({musicOn:false,effectsOn:false,interfaceOn:false}));
      localStorage.setItem('painted-realms.controls.v1',JSON.stringify({turnSpeed:'skip'}));
    });
    return page;
  }
  await recoverAI(await player(), origin);
  await quickStart(await player(), origin);
  await solo(await player(), origin);
  await party(await player(), await player(), await player(), origin);
  assert.deepEqual(errors, []);
} finally {
  try {await browser?.close();} finally {await worker.dispose();}
}
