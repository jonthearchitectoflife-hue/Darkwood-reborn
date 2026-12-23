import { chromium, devices } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
await mkdir('playtest-results',{recursive:true});
const browser=await chromium.launch({args:['--no-sandbox']});
const results=[];
for(const [name,options] of [['desktop',{viewport:{width:1280,height:800}}],['mobile',{...devices['Pixel 7']}]]){
 const context=await browser.newContext({...options,serviceWorkers:'block'});
 const page=await context.newPage(); const errors=[]; const checks=[];
 page.on('pageerror',e=>errors.push(e.stack||e.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 const click=async id=>page.locator(id).click({timeout:10000});
 const shot=async label=>page.screenshot({path:'playtest-results/'+name+'-'+label+'.png'});
 const pos=()=>page.evaluate(()=>({x:p.x,y:p.y}));
 const check=(label,ok)=>{checks.push({label,ok});if(!ok)throw Error(label)};
 try{
 await page.goto(process.env.GAME_URL||'http://127.0.0.1:8000/',{waitUntil:'load'});
 await shot('title'); await click('#gateOffline'); await click('#gatePlay');
 await page.locator('#createName').fill('Jon');
 await click('#nextStep'); await click('#nextStep');
 
 await shot('creation'); await click('#createDone');
 await page.waitForFunction(()=>document.querySelector('#creation').hidden&&document.querySelector('#frontGate').hidden);
 await page.waitForTimeout(800); await shot('spawn');
 check('finite player position',await page.evaluate(()=>Number.isFinite(p.x)&&Number.isFinite(p.y)));
 await click('#bag'); check('inventory opens',await page.locator('#panel').isVisible());await shot('inventory');await click('#close');
 for(const [label,coords] of [['ravens-rest','500,690'],['dawnspire','500,-1320'],['blackthorn-hold','2680,680'],['ironcrag','-850,570']]){
 if(!await page.locator('#devWarp').isVisible())await click('#utilityToggle');
 await click('#devWarp');await click('[data-warp="'+coords+'"]');
 const [x,y]=coords.split(',').map(Number);
 await page.waitForFunction(({x,y})=>Math.hypot(p.x-x,p.y-y)<5,{x,y},{timeout:10000});
 await page.waitForTimeout(700);await shot(label);checks.push({label:'warp '+label,ok:true});
 }
 const before=await pos();
 if(name==='mobile'){
 check('tap-only movement',await page.locator('#stick').count()===0);
 const b=await page.locator('body > canvas').first().boundingBox();
 await page.touchscreen.tap(b.x+b.width/2+60,b.y+b.height/2);
 await page.waitForTimeout(900);
 }else{const b=await page.locator('body > canvas').first().boundingBox();await page.mouse.click(b.width/2+65,b.height/2);await page.waitForTimeout(850);}
 const after=await pos();check('movement changes position',Math.hypot(after.x-before.x,after.y-before.y)>2);
 await shot('movement');
 // Ancient axe: exercise real backpack equip UI, nonstacking fire and save data.
 if(await page.evaluate(()=>typeof tailor==='function'))check('Names do not grant special equipment',await page.evaluate(()=>!owned(0,11)&&!owned(0,7)));
 await page.evaluate(()=>{if(!owned(0,11)){loot.push('0:11');save()}});
 await click('#bag');await click('#packTab');await click('[data-item="0,11"]');
 await shot('ancient-axe-tooltip');
 await click('[data-quick="0,11"]');
 check('Ancient Axe equips and persists',await page.evaluate(()=>equipment[0]===11&&JSON.parse(localStorage.getItem('darkwood.progress')).equipment[0]===11));
 await shot('ancient-axe-equipped');await click('#close');
 const fireCheck=await page.evaluate(()=>{
  const now=performance.now(),target={hp:100,kind:0};
  igniteAncient(target,now);igniteAncient(target,now+500);
  const refresh=target.ancientNext===now+1000&&target.ancientUntil===now+5500;
  tickAncient(target,now+1000);const first=target.hp===88;
  tickAncient(target,now+5500);const full=target.hp===40&&target.ancientNext===0;
  return refresh&&first&&full;
 });
 check('Ancient Fire refreshes, does not stack, deals 60 damage',fireCheck);
 await page.evaluate(()=>{stopTrip();p.x=500;p.y=350;t={...p};foe=null;pendingHit=null;const o=enemies.find(e=>e.hp>0&&e.kind===5);if(o){o.x=p.x+40;o.y=p.y;o.homeX=o.x;o.homeY=o.y;o.hp=o.max;igniteAncient(o,performance.now());}});
 await page.waitForTimeout(400);await shot('ancient-axe-fire-1');await page.waitForTimeout(1150);await shot('ancient-axe-fire-2');



 // World boss visual and mechanics audit in a disposable browser profile.
 check('World boss spawns with 11700 HP',await page.evaluate(()=>worldBoss.hp===11700&&worldBoss.max===11700&&enemies.includes(worldBoss)));
 if(!await page.locator('#devWarp').isVisible())await click('#utilityToggle');
 await click('#devWarp');check('World boss advertised on realm map',await page.locator('#worldBossMapStatus').innerText().then(t=>t.includes('11700 / 11700 HP')));
 await shot('world-boss-map');await click('#warpClose');
 await page.evaluate(()=>{stopTrip();p.x=worldBoss.x;p.y=worldBoss.y+70;t={...p};foe=null;pendingHit=null;worldBoss.next=performance.now()+300;});
 await page.waitForTimeout(900);await shot('world-boss-telegraph');
 await page.waitForTimeout(1600);await shot('world-boss-impact');
 const bossChecks=await page.evaluate(()=>{
  let o=worldBoss,now=performance.now(),before=stats.xp,prior=groundLoot.length;
  const shapes=worldBossDanger(o,{kind:'quake'},o.x,o.y)&&!worldBossDanger(o,{kind:'quake'},o.x+100,o.y)&&worldBossDanger(o,{kind:'eclipse'},o.x+80,o.y)&&!worldBossDanger(o,{kind:'eclipse'},o.x+20,o.y)&&worldBossDanger(o,{kind:'cleave',angle:0},o.x+70,o.y)&&!worldBossDanger(o,{kind:'cleave',angle:0},o.x-70,o.y)&&worldBossDanger(o,{kind:'meteor',x:o.x,y:o.y},o.x,o.y);
  o.hp=1000;o.sequence=0;worldBossAttack(o,now);const enrage=o.warning.kind==='eclipse'&&o.warning.phase===3;
  o.hp=0;o.dead=now;worldBossReward(o);worldBossReward(o);
  const rewards=stats.xp===before+2500&&groundLoot.slice(prior).some(q=>q.i===12&&itemNames[q.j][12])&&o.respawnAt>now;
  return {shapes,enrage,rewards};
 });
 check('Boss attacks have distinct safe zones',bossChecks.shapes);check('Boss enrages below 30% HP',bossChecks.enrage);check('Boss awards exclusive relic and XP exactly once',bossChecks.rewards);
 await page.waitForTimeout(350);await shot('world-boss-loot');

 // Audit every declared landmark, district and NPC dialogue in isolated test saves.
 const audit=await page.evaluate(()=>{
  const points=[...sites.map(q=>({name:q.name,x:q.x,y:q.y})),...wards.map(q=>({name:q.city+' / '+q.title,x:q.x,y:q.y}))];
  const dialogues=[];const issues=[];
  for(const n of [...townNPCs,...wards.flatMap(q=>Array.from({length:7},(_,i)=>resident(q,i)))]){
   try{townDialog(n);const body=document.querySelector('#townBody');const text=body.innerText;const actions=[...body.querySelectorAll('button')].map(b=>b.innerText);
    dialogues.push({name:n.name,role:n.role,text,actions});if(!text.trim()||/\\bundefined\\b/.test(text))issues.push('Invalid dialogue: '+n.name);
   }catch(e){issues.push(n.name+': '+e.message)}
   document.querySelector('#townPanel').hidden=true;
  }
  return {points,dialogues,issues};
 });
 await writeFile('playtest-results/'+name+'-audit.json',JSON.stringify(audit,null,2));
 for(const [i,q] of audit.points.entries()){
  await page.evaluate(({x,y})=>{stopTrip();p.x=x;p.y=y;t={...p};foe=null;pendingHit=null;},q);
  await page.waitForTimeout(160);
  await shot('landmark-'+i);
 }
 for(const issue of audit.issues)errors.push(issue);
 checks.push({label:'NPC dialogue audit ('+audit.dialogues.length+' NPCs)',ok:!audit.issues.length});
 checks.push({label:'landmark screenshots ('+audit.points.length+' locations)',ok:true});

 }catch(e){errors.push(String(e));await shot('failure').catch(()=>{});}
 results.push({name,checks,errors});await context.close();
}
await browser.close();
await writeFile('playtest-results/report.json',JSON.stringify(results,null,2));
console.log(JSON.stringify(results,null,2));
if(results.some(r=>r.errors.length||r.checks.some(c=>!c.ok)))process.exitCode=1;
