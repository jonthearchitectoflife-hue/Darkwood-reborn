// Private development realm. Run "node online/realm.mjs" with Node 24 and
// open http://127.0.0.1:8110 in two browser profiles. Journal > Private party.
// A cookie identifies a local test profile. Only its raid record persists.
// Inventory, character saves, damage mitigation and other encounters stay local.
// Client characters and positions are untrusted. Do not use for a public economy.
import {createServer} from 'node:http';
import {randomBytes,createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {homedir} from 'node:os';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';

const home={x:472,y:-300};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const token=()=>randomBytes(24).toString('hex');
const key=id=>createHash('sha256').update(id).digest('hex');
function boss(now,round=1){
 return {...home,hp:6500,next:now+2000,sequence:0,round,last:now,warning:null,impact:null,engaged:false}
}
function limit(x,y){
 const k=Math.min(1,125/(distance(home,{x,y})||1));
 return {x:home.x+(x-home.x)*k,y:home.y+(y-home.y)*k}
}
function windup(o,target,now){
 const phase=o.hp<=1950?3:o.hp<=4225?2:1;
 const deck=phase===1?['quake','charge','cleave','meteor']:['eclipse','charge','meteor','quake','cleave'];
 let kind=deck[o.sequence++%deck.length];
 const {x,y}=target,angle=Math.atan2(y-o.y,x-o.x),aim=limit(x+42*Math.cos(angle),y+42*Math.sin(angle));
 const d=distance(o,target);
 if(kind==='charge'&&distance(aim,o)<Math.max(36,d-12)||kind==='cleave'&&d>109||kind==='quake'&&d>78)kind='meteor';
 const marks=[[x,y],[x-50,y+26],[x+50,y-26]];
 if(phase>1)marks.push([x-26,y-50],[x+26,y+50]);
 o.warning={x,y,ox:o.x,oy:o.y,angle,kind,phase,aim,marks,at:now,end:now+1900-(phase-1)*180};
}
function step(room,now){
 let o=room.boss;
 const dt=Math.min(.1,(now-o.last)/1000);
 o.last=now;
 if(!o.hp){
  if(now>=o.respawnAt)room.boss=boss(now,o.round+1);
  return
 }
 const targets=[...room.members.values()].filter(a=>a.active&&now-a.last<2300&&distance(home,a)<(o.engaged?238:164));
 if(!targets.length){
  if(o.engaged&&now-o.seen>4500)room.boss=boss(now,o.round+1);
  return
 }
 if(!o.engaged){o.engaged=true;o.next=now+1650}
 o.seen=now;
 if(o.warning){
  if(now<o.warning.end)return;
  o.impact={...o.warning,at:now,end:now+680};o.warning=null;
  o.next=now+2250-(o.impact.phase-1)*410;
 }
 if(o.impact){
  const z=o.impact;
  if(z.kind==='charge'){
   const k=Math.min(1,(now-z.at)/380);
   o.x=z.ox+(z.aim.x-z.ox)*k;o.y=z.oy+(z.aim.y-z.oy)*k
  }
  if(now<z.at+400)return;
  if(z.end<now)o.impact=null
 }
 const target=targets[o.sequence%targets.length];
 if(now>=o.next){windup(o,target,now);return}
 const d=distance(o,target),a=Math.atan2(o.y-target.y,o.x-target.x)+(d<46?.5:0);
 const aim=limit(target.x+Math.cos(a)*32,target.y+Math.sin(a)*32);
 const k=Math.min(1,dt*(d<46?22:58)/(distance(o,aim)||1));
 o.x+=(aim.x-o.x)*k;o.y+=(aim.y-o.y)*k
}

export function createRealm(database=':memory:'){
 const db=new DatabaseSync(database);
 db.exec('CREATE TABLE IF NOT EXISTS profiles (id TEXT PRIMARY KEY, kills INTEGER NOT NULL DEFAULT 0)');
 const rooms=new Map(),sessions=new Map();
 function leave(id){
  const a=sessions.get(id);if(!a)return;
  const room=rooms.get(a.code);room?.members.delete(id);sessions.delete(id);
  if(room&&!room.members.size)rooms.delete(a.code)
 }
 const timer=setInterval(()=>{
  const now=Date.now();
  for(const [id,a] of sessions)if(now-a.last>30000)leave(id);
  for(const room of rooms.values())step(room,now)
 },50);
 const files=new Map([['/',['index.html','text/html; charset=utf-8']],['/icon.svg',['icon.svg','image/svg+xml']],['/manifest.webmanifest',['manifest.webmanifest','application/manifest+json']]]);
 function handle(id,input,send){
  const now=Date.now();
  if(!input||typeof input!=='object')return send(400,{error:'Invalid request'});
  const {action}=input;
  if(action==='leave'){leave(id);return send(200,{left:true})}
  if(action==='create'||action==='join'){
   const code=action==='create'?randomBytes(6).toString('hex').toUpperCase():String(input.code).toUpperCase();
   if(action==='create'){
    if(rooms.size>=32)return send(409,{error:'Realm full'});
    rooms.set(code,{boss:boss(now),members:new Map()})
   }
   const room=rooms.get(code);
   if(!room||room.members.size>=5)return send(404,{error:'Party missing or full'});
   if(sessions.get(id)?.code!==code){
    leave(id);db.prepare('INSERT OR IGNORE INTO profiles (id) VALUES (?)').run(id);
    const member={code,id:token().slice(0,12),next:0,last:now,credit:0,kills:db.prepare('SELECT kills FROM profiles WHERE id=?').get(id).kills};
    room.members.set(id,member);sessions.set(id,member)
   }
  }else if(action!=='pulse')return send(400,{error:'Unknown request'});
  const a=sessions.get(id);
  if(!a)return send(404,{error:'Session expired'});
  const room=rooms.get(a.code),o=room.boss;
  if(!Number.isFinite(input.x)||!Number.isFinite(input.y)||input.x< -2000||input.x>3000||input.y< -1600||input.y>2400)return send(400,{error:'Invalid position'});
  a.x=Math.round(input.x);a.y=Math.round(input.y);a.last=now;a.active=input.active===true;
  a.name=String(input.name||'Visitor').replace(/[^a-zA-Z0-9 ’-]/g,'').slice(0,18)||'Visitor';
  a.role=['Warrior','Ranger','Mage','Rogue','Paladin'].includes(input.role)?input.role:'Warrior';
  if(a.active&&input.attack===true&&input.round===o.round&&now>=a.next&&o.engaged&&o.hp>0&&distance(a,o)<=(['Mage','Ranger'].includes(a.role)?137:60)){
   // Fixed private-test damage, never a client-supplied HP delta.
   o.hp=Math.max(0,o.hp-110);a.next=now+640;a.credit=o.round;
   if(!o.hp){
    o.engaged=false;o.warning=o.impact=null;o.respawnAt=now+180000;
    for(const [uid,m] of room.members)if(m.credit===o.round){
     m.kills++;db.prepare('UPDATE profiles SET kills=kills+1 WHERE id=?').run(uid)
    }
   }
  }
  const peers=[...room.members.values()].filter(m=>m!==a&&m.active&&now-m.last<2300)
    .map(({id,x,y,name,role,next})=>({id,x,y,name,role,attacking:next>now+330}));
  return send(200,{code:a.code,peers,boss:o,kills:a.kills,now})
 }
 const server=createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  const send=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(data))};
  try{
   const port=server.address().port,host=req.headers.host;
   if(!['127.0.0.1:'+port,'localhost:'+port].includes(host))return send(403,{error:'Local realm only'});
   const path=req.url.split('?')[0];
   if(req.method==='GET'&&files.has(path)){
    const [file,type]=files.get(path);
    let output=readFileSync(new URL('../'+file,import.meta.url),'utf8');
    if(path==='/')output=output.replace('<html lang="en">','<html lang="en" data-private-realm>');
    res.writeHead(200,{'Content-Type':type});return res.end(output)
   }
   if(path!=='/party'||req.method!=='POST')return send(404,{error:'Missing route'});
   if(req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json')return send(403,{error:'Local clients only'});
   let raw='';for await(const part of req){raw+=part;if(raw.length>1500)return send(413,{error:'Packet too large'})}
   let sid=req.headers.cookie?.match(/(?:^|;\s*)darkwood=([0-9a-f]{48})(?:;|$)/)?.[1];
   if(!sid){sid=token();res.setHeader('Set-Cookie','darkwood='+sid+'; Path=/; SameSite=Strict; HttpOnly; Max-Age=2592000')}
   handle(key(sid),JSON.parse(raw),send)
  }catch{send(400,{error:'Malformed party request'})}
 });
 server.on('close',()=>{clearInterval(timer);db.close()});
 return server
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const server=createRealm(process.env.REALM_DB||join(homedir(),'.darkwood-test.sqlite'));
 server.listen(8110,'127.0.0.1',()=>console.log('Darkwood private test realm at http://127.0.0.1:8110'))
}
