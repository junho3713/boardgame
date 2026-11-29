'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
const {FrontGame}=require('./public/engine.js'),{CoopGame}=require('./public/coop-engine.js');
const {pack,unpack}=require('./public/autoplay.js');
const near=(actual,expected)=>a.ok(Math.abs(actual-expected)<1e-8,`${actual} != ${expected}`);
function scene(coop=false,settings={}){
 const g=coop?new CoopGame({},settings):new FrontGame({},undefined,{map:'livingroom-star',...settings});
 g.units=g.units.filter(u=>u.type==='leader');
 g.obstacles=[];g.defenses=[];g.structures=[];g.buildings=[];g.pickups=[];g.effects=[];
 g.visible=g.lineClear=()=>true;g.defenseFactor=()=>1;g.time=30;
 return g;
}
function spawn(g,team,type,x,y){
 const c=g.commander(0),u=g.addUnit(team,type,c.x+x,c.y+y);
 Object.assign(u,{x:c.x+x,y:c.y+y});
 return u;
}
function tick(g,u,dt=0){
 const run=()=>g.updateSupportDrone(u,g.commander(0),dt,g.stats(u));
 return g.coop?g.withOwner(u.coopOwner,run):run();
}

test('spotlight follows boss priority, buffs each lit enemy, and doubles bubble absorption without doubling spillover',()=>{
 const g=scene(),drone=spawn(g,0,'drone',0,-65),source=g.commander(0);
 const regular=spawn(g,2,'rifle',65,-60),special=spawn(g,2,'bubbleOctopus',25,-169);
 const boss=spawn(g,2,'rhinoBeetle',60,-290),neighbor=spawn(g,2,'pirateCannon',105,-283);
 boss.boss=true;boss.maxHp=boss.hp=1000;neighbor.maxHp=neighbor.hp=1000;
 tick(g,drone);
 a.equal(drone.droneScan.targetId,boss.id);
 a.equal(drone.nextDroneScanAt,36);
 a.equal(g.supportScanAt(regular),null);
 boss.x-=30;g.time=31;tick(g,drone);a.equal(drone.droneScan.x,boss.x);
 boss.bubbleShield={hp:100,sourceId:special.id};
 g.damage(boss,20,source);near(boss.bubbleShield.hp,50);near(boss.hp,1000);
 g.damage(boss,40,source);a.equal(boss.bubbleShield,undefined);near(boss.hp,975);
 g.damage(neighbor,20,source);near(neighbor.hp,975);
 g.time=33.5;tick(g,drone);a.equal(g.supportScanAt(neighbor),null);
 boss.hp=0;g.time=36;tick(g,drone);a.equal(drone.droneScan.targetId,special.id);
});

test('the drone leaves melee danger, returns behind the commander, and keeps its spotlight and shield active',()=>{
 const g=scene(),c=g.commander(0);
 Object.assign(c,{x:900,y:2200});g.formationFacing=-Math.PI/2;
 const drone=spawn(g,0,'drone',0,-95),enemy=spawn(g,2,'bombBug',0,-150);
 for(let i=0;i<28;i++){g.time+=.05;tick(g,drone,.05);}
 a.ok(drone.y>c.y+75,`drone should return behind commander: ${drone.y}`);
 a.ok(Math.hypot(drone.x-enemy.x,drone.y-enemy.y)>190);
 a.equal(drone.droneScan.targetId,enemy.id);
 a.ok(g.supportScanAt(enemy));
 a.ok(c.droneShield.hp>0);
});

test('the drone takes a safer side when riflemen occupy the rear',()=>{
 const g=scene(),c=g.commander(0);
 Object.assign(c,{x:900,y:2200});g.formationFacing=-Math.PI/2;
 const drone=spawn(g,0,'drone',0,108),enemy=spawn(g,2,'rifle',30,285);
 const separation=()=>Math.hypot(drone.x-enemy.x,drone.y-enemy.y);
 for(let i=0;i<25;i++){g.time+=.05;tick(g,drone,.05);}
 a.ok(separation()>g.stats(enemy).range+20,`drone should leave rifle range: ${separation()}`);
 a.ok(Math.hypot(drone.x-c.x,drone.y-c.y)<230);
 a.equal(drone.droneScan.targetId,enemy.id);
});

test('the drone enters stealth to sweep clusters near enemies and is exposed again after the outing',()=>{
 const g=scene(),c=g.commander(0);
 Object.assign(c,{x:900,y:2200});
 const drone=spawn(g,0,'drone',0,-95),enemy=spawn(g,2,'rifle',0,185);
 const crystals=[{x:c.x+25,y:c.y+60,owner:0,amount:10},{x:c.x-23,y:c.y+74,owner:0,amount:8},{x:c.x+48,y:c.y+52,owner:0,amount:12}];
 const beyond={x:c.x+265,y:c.y+60,owner:0,amount:100};
 g.experienceDrops=[...crystals,beyond];
 const [round]=g.fireUnitProjectiles(enemy,drone,{damage:40,critical:false});
 const health=drone.hp;tick(g,drone,.05);
 a.equal(g.canTarget(enemy,drone),false);
 a.ok(g.isDroneStealthed(drone));
 g.damage(drone,40,enemy);a.equal(drone.hp,health);
 g.updateBattleProjectiles(.05,g.combatCandidates());a.equal(round.life,0);
 for(let i=0;i<12;i++){g.time+=.05;tick(g,drone,.05);}
 a.deepEqual(g.experienceDrops,[beyond]);a.equal(g.xp,30);
 a.ok(!g.isDroneStealthed(drone));a.ok(g.canTarget(enemy,drone));
 const shield=drone.droneShield?.hp??0;
 g.damage(drone,40,enemy);near(drone.hp,health-Math.max(0,40*.2-shield));
 const waiting={...crystals[0]};g.experienceDrops.push(waiting);
 tick(g,drone,.05);a.ok(g.experienceDrops.includes(waiting));
 g.time=drone.nextDroneLootAt;tick(g,drone,.05);a.ok(g.isDroneStealthed(drone));
 const remaining={x:c.x-245,y:c.y,owner:0,amount:16};
 g.experienceDrops.push(remaining);g.time=drone.droneLootUntil;tick(g,drone);
 a.ok(!g.isDroneStealthed(drone)&&g.experienceDrops.includes(remaining));
});

test('energy coating uses health ratios, star strength and same-owner recipients; only an evolved break shoves enemies',()=>{
 const g=scene(true),c=g.commander(0),drone=spawn(g,0,'drone',0,-50);
 const friend=g.withOwner(1,()=>spawn(g,0,'rifle',-150,-15));friend.hp=1;
 const troops=Array.from({length:6},(_,i)=>spawn(g,0,'rifle',-80+i*24,-80));
 troops.forEach((u,i)=>{u.hp=u.maxHp*(.1+i*.15);});
 const enemy=spawn(g,2,'ant',25,-104),pushed=[];g.pushSupportTarget=(from,to)=>pushed.push([from.id,to.id]);
 tick(g,drone);
 for(const u of [c,...troops.slice(0,2)])near(u.droneShield.hp,u.maxHp*.22);
 a.equal(troops[2].droneShield,undefined);a.equal(friend.droneShield,undefined);
 const before=c.hp;g.damage(c,c.droneShield.hp+7,enemy);near(c.hp,before-7);a.deepEqual(pushed,[]);
 drone.star=2;g.time=38;tick(g,drone);
 near(troops[2].droneShield.hp,troops[2].maxHp*.28);a.equal(troops[3].droneShield,undefined);
 g.time=46;drone.star=3;drone.summonEvolved=true;tick(g,drone);
 a.equal([c,...troops,drone].filter(u=>u.droneShield?.until>g.time).length,6);
 const patient=troops[3];near(patient.droneShield.hp,patient.maxHp*.34);near(drone.droneScan.vulnerability,.35);
 g.damage(patient,patient.droneShield.hp,enemy);a.ok(pushed.some(([from,to])=>from===patient.id&&to===enemy.id));
 const n=pushed.length;g.time=52;g.damage(troops[0],1,enemy);a.equal(pushed.length,n);
});

test('late assault shield hits delay all drones for that recipient until four seconds after the last absorption',()=>{
 const g=scene(false,{map:'livingroom-assault'}),leader=g.commander(0);
 const patient=spawn(g,0,'rifle',-5,2),first=spawn(g,0,'drone',30,-25),second=spawn(g,0,'multiDrone',50,-10);
 const ant=spawn(g,2,'ant',5,10);
 g.time=480;tick(g,first);
 const full=patient.droneShield.hp,health=patient.hp;
 g.damage(patient,10,ant);
 near(patient.droneShield.hp,full-10);near(patient.droneShieldRechargeAt,484);
 g.time=482;tick(g,second);
 near(patient.droneShield.hp,full-10);near(patient.droneShield.until,486);
 near(leader.droneShield.until,488);a.equal(leader.droneShieldRechargeAt,undefined);
 g.time=484;g.damage(patient,full,ant);
 a.equal(patient.droneShield,undefined);near(patient.hp,health-10);near(patient.droneShieldRechargeAt,488);
 const restored=unpack(scene(false,{map:'livingroom-assault'}),pack(g));
 const saved=restored.units.find(u=>u.id===patient.id),savedFirst=restored.units.find(u=>u.id===first.id);
 near(saved.droneShieldRechargeAt,488);
 restored.time=487.999;tick(restored,spawn(restored,0,'drone',60,0));
 a.equal(saved.droneShield,undefined);
 restored.time=488;tick(restored,savedFirst);
 near(saved.droneShield.hp,full);near(saved.droneShield.until,494);near(savedFirst.nextDroneShieldAt,496);
});

test('shield recharge pressure starts on absorption at eight minutes and only in normal solo assault',()=>{
 const g=scene(false,{map:'livingroom-assault'}),leader=g.commander(0);
 const shield={hp:40,maxHp:40,until:490};
 leader.droneShield={...shield};
 g.time=479.999;near(g.absorbDroneShield(leader,1),0);a.equal(leader.droneShieldRechargeAt,undefined);
 g.time=480;near(g.absorbDroneShield(leader,0),0);a.equal(leader.droneShieldRechargeAt,undefined);
 leader.droneShield.until=480;near(g.absorbDroneShield(leader,8),8);a.equal(leader.droneShieldRechargeAt,undefined);
 for(const other of [scene(),scene(false,{map:'livingroom-assault',captainStackHpMode:true}),scene(true)]){
  const c=other.commander(0);c.droneShield={...shield};other.time=480;
  near(other.absorbDroneShield(c,5),0);near(c.droneShield.hp,35);
  a.equal(c.droneShieldRechargeAt,undefined);
 }
});

test('air pickup collects the drone owner’s boss and ordinary crystals and ignores strategic drops',()=>{
 const g=scene(true),u=g.withOwner(1,()=>spawn(g,0,'drone',200,0));
 const owned={x:u.x,y:u.y,amount:16,owner:1,boss:true};
 const foreign={...owned,owner:0},regular={...owned,boss:false,amount:10};
 g.experienceDrops=[foreign,owned,regular];
 g.pickups=['magnet','heal','rare','star'].map(combatDrop=>({x:u.x,y:u.y,combatDrop,active:true,owner:1}));
 tick(g,u);a.deepEqual(g.experienceDrops,[foreign]);a.equal(g.coopStates[1].xp,26);a.equal(g.coopStates[0].xp,0);a.ok(g.pickups.every(x=>x.active));
 const snapshot=unpack(scene(true),pack(g));
 a.ok(snapshot.isDroneStealthed(snapshot.units.find(x=>x.id===u.id)));
 u.summonEvolved=true;g.time=30.3;tick(g,u);
 const xp={...owned,x:u.x+136},other={...foreign,x:u.x+90};
 g.experienceDrops=[xp,other];g.time=40.3;u.nextDroneLootAt=41;tick(g,u,.05);
 a.equal(xp.dronePullId,u.id);a.ok(xp.x<u.x+136);a.equal(other.dronePullId,undefined);
 const restored=unpack(scene(true),pack(g));
 a.equal(restored.experienceDrops.find(x=>x.dronePullId===u.id).owner,1);
 a.equal(restored.units.find(x=>x.id===u.id).nextDronePulseAt,50.3);
});

test('ordinary defeat gold still credits immediately while a support drone lives',()=>{
 const g=scene(),c=g.commander(0),drone=spawn(g,0,'drone',180,0),enemy=spawn(g,2,'ant',180,0),cash=g.cash[0];
 g.damage(enemy,10000,c);a.equal(g.cash[0],cash+5);
 const drop=g.experienceDrops[0];tick(g,drone);
 a.equal(g.collectExperienceDrop(drop),false);a.equal(g.cash[0],cash+5);
});
