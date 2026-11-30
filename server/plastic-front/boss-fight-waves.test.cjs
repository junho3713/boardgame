'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {FrontGame}=require('./public/engine.js');
const {CoopGame}=require('./public/coop-engine.js');
const {pack,unpack}=require('./public/autoplay.js');

function arena(coop=false){
 const g=coop?new CoopGame():new FrontGame({},undefined,{map:'livingroom-assault'});
 g.units=g.units.filter(u=>u.type==='leader');
 g.obstacles=[];g.defenses=[];g.structures=[];g.pickups=[];g.phase='playing';
 g.time=480;g.random=()=>.5;
 g.roomEntry=()=>({x:1300+g.serial*25,y:6400,entrySide:1});
 return g;
}

test('formal boss waves use 30% of the normal batch, 1.8x cadence and the exact solo or co-op cap',()=>{
 for(const coop of [false,true])for(const [type,cap] of [['kraken',8],['ninjaAssassin',5],['swordEmpress',6]]){
  const g=arena(coop);
  if(type==='kraken'){
   g.time=600;
   if(!coop){g.updateRoomMission(0);assert.equal(g.roomFever(),true);}
  }
  const ambient=FrontGame.prototype.roomWavePlan.call(g);
  if(type==='swordEmpress')g.spawnRoomAssaultBoss(type);
  else g.spawnRoomAssaultBoss(type,null,2);
  const plan=g.roomWavePlan();
  assert.equal(plan.count,Math.max(2,Math.round(ambient.count*.30)));
  assert.equal(plan.interval,ambient.interval*1.8);
  assert.equal(g.roomWaveCap(),coop?Math.ceil(cap*1.8):cap);
  assert.equal(g.roomEnemyCount(),0);
  assert.equal(g.units.filter(u=>u.assassinClone).length,type==='ninjaAssassin'?3:0);
  assert.equal(g.roomCampaign.nextSpawnAt,g.time+plan.interval);
  g.time=g.roomCampaign.nextSpawnAt-.01;
  assert.equal(g.updateRoomWaves(),0);
  for(const blocked of ['bombBug','assassin','acidBeetle','mortar','sniper','blizzardMage','bubbleOctopus','pirateCannon','crimsonAce'])
   assert.equal(g.spawnRoomEnemy(blocked),null,blocked);
  g.spawnAssassinGroup();
  assert.equal(g.units.some(u=>u.type==='assassin'),false);
  const credit=g.coopSpawnRemainder,weakCredit=g.roomCampaign.weakWaveCredit;
  g.time=g.roomCampaign.nextSpawnAt;
  const current=g.roomWavePlan();
  assert.equal(g.updateRoomWaves(),current.count);
  assert.equal(g.roomCampaign.nextSpawnAt,g.time+current.interval);
  assert.equal(g.roomCampaign.weakWaveCredit,weakCredit);
  assert.equal(g.coopSpawnRemainder,credit);
  for(const u of g.units.filter(u=>u.roomWave))assert.ok(['ant','bladeGuard'].includes(u.type));
  while(g.roomEnemyCount()<g.roomWaveCap())assert.ok(g.spawnRoomEnemy('ant'));
  g.time=g.roomCampaign.nextSpawnAt;
  assert.equal(g.updateRoomWaves(),0);
 }
});

test('the start of a formal fight pushes existing nearby mobs aside, and victory restores the recovery plan',()=>{
 const g=arena(),c=g.commander(0);
 const preview=g.addUnit(2,'kraken',1400,6400);
 Object.assign(preview,{boss:true,miniBoss:true});
 assert.equal(g.roomWavePlan().bossFocus,undefined);
 preview.hp=0;
 const nearby=g.addUnit(2,'ant',c.x+60,c.y),nearHp=nearby.hp;
 const faraway=g.addUnit(2,'ant',c.x-650,c.y);
 for(let i=0;i<10;i++)g.addUnit(2,'ant',1450+i*45,6400,true);
 g.roomCampaign.nextSpawnAt=g.time;
 g.spawnRoomAssaultBoss('kraken',null,2);
 assert.ok(nearby.toyKnockback.dx>0);
 assert.equal(nearby.hp,nearHp);
 assert.equal(faraway.toyKnockback,undefined);
 const overflow=g.roomEnemyCount();
 g.time=g.roomCampaign.nextSpawnAt;
 assert.equal(g.updateRoomWaves(),0);
 assert.equal(g.roomEnemyCount(),overflow);
 const boss=g.activeBoss(),end=g.time;
 g.damage(boss,1e8,c);
 assert.equal(g.roomCampaign.recoveryUntil,end+16);
 assert.equal(g.roomWavePlan().bossFocus,undefined);
 assert.equal(g.roomBeat().name,'보스 격파 후 회복');
 g.time=end+16;
 assert.notEqual(g.roomBeat().name,'보스 격파 후 회복');
 assert.equal(g.roomEnemyReady('bombBug'),true);
});

test('half-health hearts use the full ninja health pool, survive saves and belong to either co-op squad',()=>{
 const g=arena(),c=g.commander(0);
 g.spawnRoomAssaultBoss('ninjaAssassin',null,2);
 const ninja=g.activeBoss(),hearts=game=>game.pickups.filter(p=>p.bossHalfHeart);
 const clone=g.units.find(u=>u.assassinClone);
 g.damage(clone,1e8,c);
 g.damage(ninja,1e8,c);
 assert.equal(ninja.ninjaLives,3);
 assert.equal(hearts(g).length,0);
 ninja.assassinHiddenUntil=0;
 g.damage(ninja,1e8,c);
 assert.equal(ninja.ninjaLives,2);
 assert.equal(hearts(g).length,1);
 assert.ok(g.freePosition(hearts(g)[0].x,hearts(g)[0].y,16));
 const restored=unpack(arena(),JSON.parse(JSON.stringify(pack(g))));
 const restoredNinja=restored.activeBoss();
 restoredNinja.assassinHiddenUntil=0;
 restored.damage(restoredNinja,1e8,restored.commander(0));
 assert.equal(hearts(restored).length,1);

 const coop=arena(true);coop.spawnRoomAssaultBoss('swordEmpress');
 const boss=coop.activeBoss();
 for(const blade of boss.swords.blades)blade.mode='attack';
 const blue=coop.withOwner(1,()=>coop.commander(0));
 const green=coop.commander(0);
 blue.hp=blue.maxHp*.5;green.hp=green.maxHp*.5;
 coop.damage(boss,boss.maxHp*.53/coop.defenseFactor(boss,blue),blue);
 const [heart]=hearts(coop);
 assert.equal(hearts(coop).length,1);
 assert.equal(boss.swords.phase,2);
 assert.equal(coop.canCollectCombatDrop(heart,green),true);
 Object.assign(green,{x:heart.x,y:heart.y,hp:green.maxHp});
 Object.assign(blue,{x:heart.x+20,y:heart.y});
 coop.units=coop.units.filter(u=>u.team!==0||u.type==='leader');
 coop.coopCollectPickups();
 assert.equal(blue.hp,blue.maxHp*.75);
 assert.equal(green.hp,green.maxHp);
 assert.equal(coop.collectCombatDrop(heart,green),false);
});
