'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {FrontGame,FrontProfile,PERMANENT}=require('./public/engine.js');
const {CoopGame}=require('./public/coop-engine.js');
require('./public/two-star.js');
require('./public/sword-boss.js');
const {pack,unpack,FrontAutoProfile}=require('./public/autoplay.js');

const fresh=()=>{
 const game=new FrontGame({},undefined,{map:'livingroom-assault'});
 // Recreate a checkpoint from the portal-timed version and exercise its migration path.
 const saved=pack(game);
 delete saved.fields.roomCampaign.rotation;
 saved.fields.bossState.nextAt=180;
 unpack(game,saved);game.phase='playing';
 return game;
};
const bosses=game=>game.units.filter(u=>u.boss&&!u.roadCaptain).map(u=>u.type);
const tickBoss=(game,time)=>{game.time=time;game.updateRoomBosses();};

function liveAssault(profile,options={}){
 const game=new FrontGame({},profile,{map:'livingroom-assault',realtimeSummons:true,...options});
 game.phase='playing';
 return game;
}
function killRewards(game,target){
 const crystals=()=>game.experienceDrops.reduce((sum,drop)=>sum+drop.amount,0);
 const before=[game.cash[0],crystals(),game.profile.gold];
 game.damage(target,1e9,game.commander(0));
 assert.equal(target.hp,0);
 return [game.cash[0]-before[0],crystals()-before[1],game.profile.gold-before[2]];
}
function killAnt(game,flags={roomWave:true}){
 const c=game.commander(0);
 return killRewards(game,Object.assign(game.addUnit(2,'ant',c.x+110,c.y,true),flags));
}
function checkRewards(actual,gold,xp,profileGold){
 assert.equal(actual[0],gold);
 assert.ok(Math.abs(actual[1]-xp)<1e-8,`XP ${actual[1]}, expected ${xp}`);
 assert.equal(actual[2],profileGold);
}

test('rotation wave kill rewards taper from 8 to 9 minutes and stay reduced after the rush',()=>{
 const game=liveAssault();
 for(const [time,gold,xp] of [[479.95,5,7],[480,5,7],[510,4,7*.825],[540,2,7*.65]]){
  game.time=time;
  checkRewards(killAnt(game),gold,xp,2);
 }
 game.startRoomAssault(true);
 checkRewards(killAnt(game),2,7*.65,2);
 game.time=720;
 assert.equal(game.roomFever(),false);
 checkRewards(killAnt(game),2,7*.65,2);
 assert.equal(game.income(0),1.5);
 const restored=unpack(liveAssault(),pack(game));
 checkRewards(killAnt(restored),2,7*.65,2);
 const maxed=new FrontProfile({upgrades:Object.fromEntries(Object.entries(PERMANENT).map(([key,rule])=>[key,rule.max]))});
 const strong=liveAssault(maxed);strong.time=720;
 checkRewards(killAnt(strong),2,7*.65,2*(1+.1*maxed.upgrades.gold));
});

test('early portal closure smoothly tapers only ordinary wave kills and preserves boss and guard rewards',()=>{
 const game=liveAssault();game.time=450;game.startRoomAssault();
 game.time=479;
 checkRewards(killAnt(game),8,7*1.6,2);
 game.time=510;
 checkRewards(killAnt(game),5,7*(1.6+.65)/2,2);
 game.time=600;
 checkRewards(killAnt(game),2,7*.65,2);
 checkRewards(killAnt(game,{}),8,7*1.6,2);
 checkRewards(killAnt(game,{roomWave:true,rareSupplyGuard:true}),8,7*1.6,2);
 game.spawnRoomAssaultBoss('stagBeetle',undefined,0);
 const boss=game.units.find(u=>u.rotationSlot===0&&!u.miniBoss);
 boss.roomWave=true;
 checkRewards(killRewards(game,boss),80*1.6,38*4*1.6,40);
});

test('wave rewards keep their existing rates in stack, legacy, endless, idle and cooperative campaigns',()=>{
 const endless=liveAssault();endless.roomCampaign.endless=true;
 for(const game of [liveAssault(undefined,{captainStackHpMode:true}),fresh(),endless,liveAssault(new FrontAutoProfile())]){
  game.time=550;game.startRoomAssault();
  const [gold,xp]=killAnt(game);
  assert.equal(gold,8);assert.ok(Math.abs(xp-7*1.6)<1e-8);
 }
 for(const game of [new CoopGame({},{realtimeSummons:true}),liveAssault(undefined,{map:'livingroom-star'})]){
  game.phase='playing';game.time=550;
  checkRewards(killAnt(game),5,7,2);
 }
});

test('8–12 minute frontline exchanges are limited to solo normal assault waves',()=>{
 const map='livingroom-assault';
 const solo=new FrontGame({},undefined,{map});
 solo.random=()=>.1;
 for(const [time,type] of [[479.95,'machinegun'],[480,'bayonet'],[719.95,'bayonet'],[720,'machinegun']]){
  solo.time=time;assert.equal(solo.roomWaveFrontlineType('machinegun'),type);
 }
 solo.time=540;
 assert.equal(solo.roomWaveFrontlineType('blizzardMage'),'blizzardMage');
 assert.equal(solo.roomWaveFrontlineType('bombBug'),'bombBug');
 solo.random=()=>.45;assert.equal(solo.roomWaveFrontlineType('rifle'),'bladeGuard');
 solo.random=()=>.81;assert.equal(solo.roomWaveFrontlineType('rifle'),'rifle');
 solo.random=()=>.1;
 solo.roomCampaign.recoveryUntil=541;
 assert.equal(solo.roomWaveFrontlineType('rifle'),'rifle');
 for(const game of [new CoopGame({},{map}),fresh(),new FrontGame({},undefined,{map,captainStackHpMode:true}),
  new FrontGame({},undefined,{map:'livingroom-star'})]){
  game.time=540;game.random=()=>.1;
  assert.equal(game.roomWaveFrontlineType('machinegun'),'machinegun');
 }
});

test('frontline exchanges use existing wave and weak-reinforcement slots',()=>{
 function deploy(adjusted){
  const game=new FrontGame({},undefined,{map:'livingroom-assault'});
  game.start();game.time=550;
  game.startRoomAssault(true);
  game.roomCampaign.antWaveCursor=3;
  game.roomCampaign.weakWaveCursor=1;
  game.roomCampaign.nextSpawnAt=game.time;
  game.roomWavePlan=()=>({count:10,interval:3,forced:['machinegun','sniper'],surge:false});
  game.roomBeat=()=>({density:1,name:'test'});
  game.roomCanSpawnMageGroup=()=>false;
  game.nextPirateCannonAt=Infinity;
  game.roomCampaign.nextOctopusAt=Infinity;
  game.random=()=>.1;
  if(!adjusted)game.roomWaveFrontlineType=type=>type;
  game.updateRoomWaves();
  return {game,enemies:game.units.filter(u=>u.roomWave&&u.spawnedAt===550)};
 }
 const before=deploy(false),after=deploy(true);
 assert.ok(before.enemies.some(u=>u.type==='machinegun'));
 assert.ok(after.enemies.some(u=>u.type==='bayonet'&&!u.weakReinforcement));
 assert.ok(after.enemies.some(u=>u.type==='bayonet'&&u.weakReinforcement));
 assert.equal(after.enemies.length,before.enemies.length);
 assert.equal(after.game.roomCampaign.nextSpawnAt,before.game.roomCampaign.nextSpawnAt);
 assert.equal(after.game.roomWaveCap(),before.game.roomWaveCap());
 assert.equal(after.game.roomCampaign.waveSpawnDebt,before.game.roomCampaign.waveSpawnDebt);
});

test('the three opening bosses have 20 percent less health, including on an older checkpoint',()=>{
 const game=fresh(),reference=new FrontGame({},undefined,{map:'livingroom-star'});
 for(const at of [180,330,480])tickBoss(game,at);
 const opening=game.units.filter(u=>u.boss&&!u.roadCaptain);
 assert.equal(opening.length,3);
 for(const boss of opening)assert.equal(boss.maxHp,reference.stats(boss).hp*.8);
 game.startRoomAssault();tickBoss(game,510);
 const rhino=game.units.find(u=>u.boss&&u.type==='rhinoBeetle');
 assert.equal(rhino.maxHp,reference.stats(rhino).hp);
 const boss=opening[0],newHp=boss.maxHp;
 boss.maxHp=reference.stats(boss).hp;boss.hp=boss.maxHp*.35;
 const saved=pack(game);saved.fields.roomHealthVersion--;
 const restored=unpack(fresh(),saved).units.find(u=>u.id===boss.id);
 assert.equal(restored.maxHp,newHp);
 assert.ok(Math.abs(restored.hp/newHp-.35)<1e-10);
});

test('portal destruction starts one rush and its bosses spawn on time even with survivors',()=>{
 const game=fresh(),portal=game.bases[1];
 assert.equal(game.battlefieldId(),'livingroom-assault');
 assert.equal(game.starExperiment,true);
 assert.equal(game.bossState.nextAt,180);
 for(const time of [179,180,330,480])tickBoss(game,time);
 assert.deepEqual(bosses(game),['stagBeetle','bayonetCaptain','bladeGuard']);
 game.time=500;
 game.damage(portal,1e9,game.commander(0));
 game.roomPortalDestroyed();
 const stars=game.pickups.filter(p=>p.destinyStar);
 assert.equal(stars.length,1);
 assert.ok(Math.hypot(stars[0].x-portal.x,stars[0].y-portal.y)<100);
 assert.equal(game.experienceDrops.reduce((sum,p)=>sum+p.amount,0),360);
 assert.equal(game.pickups.filter(p=>p.combatDrop==='gold').reduce((sum,p)=>sum+p.amount,0),200);
 assert.equal(game.roomAssaultRemaining(),180);
 assert.equal(game.roomWaveCap(),64);
 tickBoss(game,529);
 assert.equal(bosses(game).length,3);
 for(const time of [530,575,630,679.99])tickBoss(game,time);
 assert.deepEqual(bosses(game).slice(3),['rhinoBeetle','bikeRaider','hornet','crimsonAce']);
 tickBoss(game,680);
 tickBoss(game,681);
 assert.equal(bosses(game).filter(type=>type==='swordEmpress').length,1);
 assert.equal(game.roomFever(),false);
 const empress=game.trialBoss;
 empress.swords.blades.forEach(s=>s.mode='attack');
 game.damage(empress,1e9,game.commander(0));
 assert.equal(game.result,'win');
 assert.equal(game.resumeRoomEndless(),true);
 assert.equal(game.phase,'playing');
 assert.equal(game.resumeRoomEndless(),false);
 tickBoss(game,999);
 assert.equal(bosses(game).filter(type=>type==='swordEmpress').length,1);
});

test('the final boss lands an attack on a nearby commander despite repeated Retona flashes',()=>{
 const game=fresh();game.time=100;game.startRoomAssault();game.roomCampaign.assaultRushCursor=3;
 const commander=game.commander(0);
 game.units=[commander];game.updateSwarm=()=>{};game.updateDefenses=()=>{};
 game.updateRareSupplies=()=>{};game.levelCheck=()=>{};
 tickBoss(game,280);
 const boss=game.trialBoss,source={team:0,type:'lucky',x:commander.x,y:commander.y};
 commander.x=boss.x;commander.y=boss.y+70;
 const hp=commander.hp;
 while(game.bossIntro.remaining>0)game.update(.05);
 let flashes=0;
 for(let i=0;i<130&&game.trialStats.attacks===0;i++){
  if(i%16===0&&game.applyLuckyFlash(boss,{evolved:false,source}))flashes++;
  game.update(.05);
 }
 assert.equal(flashes,1);
 assert.equal(game.trialStats.attacks,1);assert.ok(commander.hp<hp);
});

test('the 12 minute overload drops the star near the commander and survives save/restore',()=>{
 let game=fresh();
 game.time=720;
 game.updateRoomMission(0);
 assert.equal(game.bases[1].hp,0);
 const star=game.pickups.find(p=>p.destinyStar),leader=game.commander(0);
 assert.ok(Math.hypot(star.x-leader.x,star.y-leader.y)<120);
 const snapshot=pack(game);
 game=new FrontGame();
 unpack(game,snapshot);
 assert.equal(game.battlefieldId(),'livingroom-assault');
 assert.equal(game.roomAssaultRemaining(),180);
 tickBoss(game,750);
 assert.deepEqual(bosses(game),['rhinoBeetle']);
});

test('fever multiplies combat rewards and front-phase rare supplies spawn upfield',()=>{
 const game=fresh();
 game.time=120;
 game.updateRareSupplies();
 const supply=game.pickups.find(p=>p.rareSupply);
 assert.ok(supply&&supply.y<game.commander(0).y);
 game.startRoomAssault();
 const ant=game.addUnit(2,'ant',850,6600,true);
 const cash=game.cash[0];
 game.damage(ant,1e9,game.commander(0));
 assert.ok(Math.abs(game.cash[0]-cash-8)<1e-8);
 assert.equal(game.experienceDrops.find(p=>!p.boss).amount,7*1.6);
 const gold=game.pickups.find(p=>p.combatDrop==='gold');
 Object.assign(game.commander(0),{x:gold.x,y:gold.y});
 const before=game.cash[0];
 assert.equal(game.collectFieldSupply(gold),true);
 assert.equal(game.cash[0]-before,40);
 assert.equal(game.collectFieldSupply(gold),false);
});
