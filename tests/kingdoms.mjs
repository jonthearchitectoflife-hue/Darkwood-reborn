// Run from the repo root with Node 24 and Playwright. All saves are disposable.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {once} from 'node:events';
import {createRealm} from '../online/realm.mjs';
const {chromium}=createRequire(import.meta.url)('playwright');
const host=createRealm();
host.listen(0,'127.0.0.1');
await once(host,'listening');
const url='http://127.0.0.1:'+host.address().port;
let browser;
const errors=[];
async function hero(name){
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 await page.goto(url);
 await page.tap('#gateOffline');await page.tap('#gatePlay');await page.fill('#createName',name);
 for(const id of ['nextStep','nextStep','createDone'])await page.tap('#'+id);
 await page.waitForFunction(()=>ui('creation').hidden&&ui('frontGate').hidden);
 return page
}
async function journal(page){
 if(!await page.isVisible('#journalOpen'))await page.tap('#utilityToggle');
 await page.tap('#journalOpen')
}
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
 const one=await hero('Juniper');
 await one.tap('#answerCall');await one.waitForFunction(()=>battle?.units.length===2);
 const results=await one.evaluate(()=>{
  const names=[];
  for(const q of watches){
   p={x:q.x,y:q.approach};t={...p};streamWorld();
   if(!battle)startWatch(q,performance.now());
   let phases=0;
   for(let i=0;i<4&&battle;i++){
    const e=battle;phases++;
    for(const o of e.units.filter(o=>o.hp>0)){
     damageEnemy(o,o.hp+10,performance.now());reward(o)
    }
    advanceWatch(performance.now(),.01);
    if(battle){battle.clock+=2;advanceWatch(performance.now(),.01)}
   }
   if(!battleEnd?.won||gateReady(q)||!owned(4,q.prize)||phases!==(q.style?2:3))throw Error('Event '+q.id);
   names.push(itemNames[4][q.prize]);
   outfitAction(4,q.prize);
   if(equipment[4]!==q.prize||!itemIcon(4,q.prize).includes('<svg'))throw Error('Mantle '+q.id)
  }
  const gold=stats.gold,q=watches[0];p={x:500,y:403};t={...p};startWatch(q,performance.now());battle.gate=0;
  advanceWatch(performance.now(),.02);
  if(battle||battleEnd.won||stats.gold!==gold||enemies.some(o=>o.band))throw Error('Failed defense cleanup');
  p={x:500,y:556};t={...p};battleEnd=null;townSave();window.dwSlots.save();
  return names
 });
 console.log('Wave transitions, rewards, gear and failed defense:',results);
 await one.reload();await one.tap('#gateOffline');await one.tap('#gatePlay');
 await one.waitForFunction(()=>ui('frontGate').hidden);
 assert.equal(await one.evaluate(()=>equipment[4]===17&&watches.every(q=>worldProgress.watches[q.id].wins===1)),true);
 const two=await hero('Ember');
 assert.equal(await two.evaluate(()=>owned(4,17)),false);
 await journal(one);await one.getByText('Create party',{exact:true}).tap();
 await one.waitForFunction(()=>party?.code);const code=await one.evaluate(()=>party.code);
 await one.tap('#talkContinue');
 await journal(two);await two.getByPlaceholder('Party code').fill(code);
 await two.getByText('Join party',{exact:true}).tap();await two.waitForFunction(()=>party?.code);
 await two.tap('#talkContinue');
 await one.waitForFunction(()=>party.peers.some(m=>m.name==='Ember'));
 await two.waitForFunction(()=>party.peers.some(m=>m.name==='Juniper'));
 console.log('Two isolated heroes share a private party.');
 await Promise.all([one,two].map(async(page,i)=>{
  await page.evaluate(i=>{stopTrip();p={x:452+i*40,y:-250};t={...p};skillWard=1e10},i);
  await page.waitForFunction(()=>worldBoss.engaged);
  await page.evaluate(()=>{foe=worldBoss})
 }));
 await one.waitForFunction(()=>worldBoss.hp<6500);
 await two.waitForFunction(()=>worldBoss.hp<6500);
 const snapshots=await Promise.all([one,two].map(p=>p.evaluate(()=>[party.boss.round,party.boss.hp,party.peers.length])));
 assert.equal(snapshots[0][0],snapshots[1][0]);
 assert.ok(snapshots.every(row=>row[2]===1));console.log('Shared Varkhul damage:',snapshots);
 if(process.env.KINGDOM_SHOT)await one.screenshot({path:process.env.KINGDOM_SHOT});
 if(process.env.FULL_RAID){
  await Promise.all([one,two].map(p=>p.waitForFunction(()=>party.kills===1&&worldBoss.hp===0,null,{timeout:110000})));
  console.log('Both participants credited for one victory.')
 }
 await journal(two);await two.getByText('Leave party',{exact:true}).tap();
 await two.waitForFunction(()=>party===null);await one.waitForFunction(()=>party.peers.length===0);
 assert.deepEqual(errors,[]);console.log('Party departure and local isolation passed.')
}finally{
 await browser?.close();host.closeAllConnections();host.close()
}
