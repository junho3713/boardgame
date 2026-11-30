'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
const {FrontGame,multiplier}=require('./public/engine.js');
const {CoopGame}=require('./public/coop-engine.js');
function scene(coop=false){const g=coop?new CoopGame():new FrontGame({},undefined,{map:'livingroom-star'});g.start();g.units=[];g.obstacles=[];g.buildings=[];g.defenses=[];g.structures=[];g.mission.stage=3;for(const key of ['updateMission','updateSwarm','updateBosses','updateArtillery','gainXP','levelCheck','syncEnemyGrowth'])g[key]=()=>{};return g;}
function durable(u){u.hp=u.maxHp=100000;u.cooldown=10000;u.aiEvade={x:u.x,y:u.y,until:1e6};return u;}

test('ordinary enemy tank fires when its target keeps moving across its turret at close range',()=>{
 const g=scene(),target=durable(g.addUnit(0,'leader',1570,6000));const tank=g.addUnit(2,'tank',1500,6000,true);g.navigate=()=>{};tank.cooldown=0;tank.turretFace=0;let fired=0;g.events.fire=u=>{if(u===tank)fired++;};
 for(let i=0;i<160;i++){const angle=(tank.turretFace||0)+.6;target.x=tank.x+Math.cos(angle)*70;target.y=tank.y+Math.sin(angle)*70;target.aiEvade={x:target.x,y:target.y,until:g.time+1};g.update(.05);}a.ok(fired>=2,'ordinary tank tracking shots: '+fired);a.ok(target.hp<100000);
});

test('an enemy tank keeps aiming at the captain while nearer soldiers swap order',()=>{
 const g=scene(),main=durable(g.addUnit(0,'leader',1500,6160)),left=durable(g.addUnit(0,'rifle',1490,6100)),right=durable(g.addUnit(0,'rifle',1510,6100));const tank=g.addUnit(2,'tank',1500,6000,true);tank.cooldown=0;tank.turretFace=0;let fired=0;g.events.fire=u=>{if(u===tank)fired++;};
 for(let i=0;i<160;i++){left.x=1490;right.x=1510;left.y=6100+(i%2?1:-1);right.y=6100+(i%2?-1:1);for(const u of [main,left,right])u.aiEvade={x:u.x,y:u.y,until:g.time+1};g.update(.05);}
 a.ok(fired>=3,'retargeting prevented repeated shots: '+fired);a.ok(main.hp<100000);a.equal(tank.tankAimTargetId,main.id);
});
test('ordinary enemy tanks finish aiming and hit even as almost equidistant targets trade nearest priority',()=>{
 for(const coop of [false,true])for(const team of [1,2]){
  const g=scene(coop),left=durable(g.addUnit(0,'leader',1300,6000)),right=durable(coop?g.withOwner(1,()=>g.addUnit(0,'leader',1701,6000)):g.addUnit(0,'tank',1701,6000)),tank=g.addUnit(team,'tank',1500,6000,true);
  tank.cooldown=0;let fired=0;g.events.fire=u=>{if(u===tank)fired++;};
  for(let i=0;i<160;i++){left.x=1300-(i%2);right.x=1700+((i+1)%2);left.y=right.y=6000;for(const u of [left,right])u.aiEvade={x:u.x,y:u.y,until:g.time+1};g.update(.05);}
  a.ok(fired>=3,'tank never finishes aiming: '+fired);a.ok(left.hp<100000||right.hp<100000,'no shell impact');
 }
});

test('an ordinary tank keeps aiming at the firing range edge and lands real shots',()=>{
 const g=scene();
 g.time=720;
 durable(g.addUnit(0,'leader',1500,7000));
 const tank=g.spawnRoomEnemy('tank',0,{x:1500,y:6000,entrySide:3});
 a.ok(tank&&!tank.boss);
 const range=g.stats(tank).range,inside=range-4,outside=range+4;
 const left=durable(g.addUnit(0,'leader',1500-outside,6000)),right=durable(g.addUnit(0,'leader',1500+outside,6000));
 tank.cooldown=0;
 g.navigate=()=>{};
 let fired=0;g.events.fire=u=>{if(u===tank)fired++;};
 g.update(.05);
 a.equal(tank.tankAimTargetId,null,'the extra tracking distance must not acquire a new target');
 for(let i=0;i<120;i++){
  const phase=i%12;
  left.x=1500-(phase<3?inside:outside);
  right.x=1500+(phase>=6&&phase<9?inside:outside);
  for(const u of [left,right])u.aiEvade={x:u.x,y:u.y,until:g.time+1};
  g.update(.05);
 }
 a.ok(fired>=2,'the turret has time to fire at the acquired target');
 a.ok(left.hp<left.maxHp||right.hp<right.maxHp,'a fired shell damages the squad');
});


test('a tank drops a dead, missing, friendly or out-of-range aiming target and acquires another',()=>{
 for(const invalidate of [u=>u.hp=0,(u,g)=>g.units=g.units.filter(v=>v!==u),u=>u.team=1,u=>u.x=2000]){
  const g=scene(),c=durable(g.addUnit(0,'leader',1500,7000)),first=durable(g.addUnit(0,'leader',1500,6200)),next=durable(g.addUnit(0,'leader',1700,6000)),tank=g.addUnit(1,'tank',1500,6000,true);
  tank.cooldown=0;g.update(.05);a.equal(tank.tankAimTargetId,first.id);invalidate(first,g);g.update(.05);a.equal(tank.tankAimTargetId,next.id);
  const hp=next.hp;for(let i=0;i<80;i++)g.update(.05);a.ok(next.hp<hp);a.ok(c.hp>0);
 }
});

test('ordinary red tanks land one aimed shell and the boss fires three timed shells with direct fire retained',()=>{
 for(const coop of [false,true])for(const boss of [false,true]){
  const g=scene(coop),captain=durable(g.addUnit(0,'leader',1500,6220));if(coop)durable(g.withOwner(1,()=>g.addUnit(0,'leader',1800,7000)));
  durable(g.addUnit(0,'rifle',1500,6200));const rear=durable(coop?g.withOwner(1,()=>g.addUnit(0,'medic',1500,6400)):g.addUnit(0,'medic',1500,6400));
  rear.aiEvade={x:rear.x,y:rear.y,until:100};const u=g.addUnit(1,'crimsonAce',1500,6000,true);u.cooldown=0;if(boss)Object.assign(u,{boss:true,bossPattern:'rearBarrage'});
  g.update(.05);const barrage=u.bossBarrage,count=boss?3:1;a.equal(barrage.targets.length,count);a.deepEqual(barrage.targets[0],{x:captain.x,y:captain.y});a.equal(g.effects.filter(e=>e.kind==='bossBarrageWarn'&&e.source===u).length,count);a.equal(g.bossHazards().length,count);a.ok(g.shots.some(p=>p.source===u),'direct shot must remain');
  a.ok(Math.abs(barrage.hitAt-g.time-1.5)<1e-8);const hp=captain.hp;g.time=barrage.hitAt-.01;g.updateBossPattern(u,.01);a.equal(g.mortarShells.length,0);
  for(let i=0;i<count;i++){g.time=barrage.hitAt+i*.55;g.updateBossPattern(u,.01);}const shells=g.mortarShells.filter(p=>p.source===u);a.equal(shells.length,count);
  for(const [i,p] of shells.entries()){a.equal(p.radius,100);a.equal(p.damage,g.stats(u).damage*1.35*(boss?.85:1));a.equal(p.landAt,barrage.hitAt+i*.55+.25);}
  g.time=shells.at(-1).landAt;g.updateMortars();a.ok(captain.hp<hp);a.equal(u.bossBarrage,null);
  g.time=u.nextBossSkillAt-.001;g.updateBossPattern(u,.01);a.equal(u.bossBarrage,null);g.time=u.nextBossSkillAt;g.updateBossPattern(u,.01);a.equal(u.bossBarrage.targets.length,count);
 }
});

test('moving after a red tank warning avoids its fixed landing point, and a dead caster never releases shells',()=>{
 for(const dead of [false,true]){
  const g=scene(),rear=durable(g.addUnit(0,'leader',1500,6400)),u=g.addUnit(1,'crimsonAce',1500,6000,true);u.cooldown=100;
  g.update(.05);const barrage=u.bossBarrage,hp=rear.hp;rear.x+=250;rear.aiEvade={x:rear.x,y:rear.y,until:100};if(dead)u.hp=0;
  g.time=barrage.hitAt;g.update(.01);a.equal(g.mortarShells.filter(p=>p.source===u).length,dead?0:1);a.equal(g.bossHazards().length,0);
  g.time+=.3;g.updateMortars();a.equal(rear.hp,hp);
 }
 const g=scene(),ally=g.addUnit(0,'crimsonAce',1500,6000);g.addUnit(0,'leader',1500,6400);g.updateBossPattern(ally,.05);a.equal(ally.bossBarrage,undefined);
});

test('19-minute tanks gain the spawn damage multiplier and only boss rear shells get the 15% reduction',()=>{
 const near=(actual,expected)=>a.ok(Math.abs(actual-expected)<1e-7,`${actual} != ${expected}`);
 for(const coop of [false,true]){
  const g=scene(coop);g.time=1140;g.roomCampaign.rushCursor=3;g.roomCampaign.bossReadyAt=0;
  const captain=durable(g.addUnit(0,'leader',1500,7250));g.northernSpawn=()=>({x:1500,y:7000});
  a.equal(g.updateRoomBossRush(),true);
  const boss=g.units.find(u=>u.boss&&u.type==='crimsonAce');a.ok(boss);a.equal(boss.bossRushPair,'room-rush-3');a.equal(boss.bossPattern,'rearBarrage');
  const priorDamage=g.stats({...boss,bossPattern:null}).damage,damage=g.stats(boss).damage;
  near(priorDamage,816.3228125*1.3);near(damage,priorDamage);near(g.bossArmorPenetration(boss),.4);
  const target=durable(coop?g.withOwner(1,()=>g.addUnit(0,'tank',1500,7300)):g.addUnit(0,'tank',1500,7300));
  const hp=target.hp,defense=g.defenseFactor(target,boss),shot=g.fireUnitProjectiles(boss,target,g.attackRoll(boss))[0];
  near(shot.damage,priorDamage);g.impact(shot);near(hp-target.hp,priorDamage*defense*.1);
  g.updateBossPattern(boss,.01);const warning=boss.bossBarrage;a.equal(warning.targets.length,3);near(warning.hitAt-g.time,1.5);near(boss.nextBossSkillAt-g.time,7);
  for(let i=0;i<3;i++){g.time=warning.hitAt+i*.55;g.updateBossPattern(boss,.01);}const shells=g.mortarShells.filter(p=>p.source===boss);a.equal(shells.length,3);
  for(const [i,shell] of shells.entries()){near(shell.damage,priorDamage*1.35*.85);a.equal(shell.radius,100);near(shell.landAt-warning.hitAt-i*.55,.25);}
  const beforeBarrage=captain.hp;g.time=shells[0].landAt;g.updateMortars();near(beforeBarrage-captain.hp,priorDamage*1.35*.85*multiplier('tank','leader')*g.defenseFactor(captain,boss));
  a.equal(g.spawnRoomEnemy('crimsonAce'),null);
  for(const u of g.units.filter(u=>u.boss))u.hp=0;
  const regular=g.spawnRoomEnemy('crimsonAce',0,{x:1500,y:7000,entrySide:0});a.ok(regular&&!regular.boss&&regular.roomWave);
  // The existing late solo two-star wave reduction remains separate from the new boss reduction.
  near(g.stats(regular).damage,82*1.25*1.25*2.9*1.3*(coop?1:.85));
  g.updateBossPattern(regular,.01);a.equal(regular.bossBarrage.targets.length,1);
  g.time=regular.bossBarrage.hitAt;g.updateBossPattern(regular,.01);const ordinaryShells=g.mortarShells.filter(p=>p.source===regular);
  a.equal(ordinaryShells.length,1);near(ordinaryShells[0].damage,g.stats(regular).damage*1.35);
 }
});
