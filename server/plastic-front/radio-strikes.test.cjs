'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {FrontGame}=require('./public/engine.js');
const {CoopGame}=require('./public/coop-engine.js');
require('./public/two-star.js');
const {pack,unpack}=require('./public/autoplay.js');

function field(coop=false,captainStackHpMode=false){
 const g=coop?new CoopGame({}, {captainStackHpMode}):new FrontGame({},undefined,{map:'livingroom-star',captainStackHpMode});
 g.start();g.mission.stage=3;
 g.units=g.units.filter(u=>u.team===0&&u.type==='leader');
 g.obstacles=[];g.structures=[];g.defenses=[];g.buildings=[];g.effects=[];
 g.visible=g.lineClear=()=>true;
 Object.assign(g.commander(0),{x:900,y:5900});
 g.camera={x:1000,y:5900};g.viewport={width:750,height:500};
 const radio=g.addUnit(0,'guntruck',900,5900);
 const enemy=g.addUnit(2,'ant',1120,5900);enemy.hp=enemy.maxHp=100000;
 return {g,radio,enemy};
}
function fire(g,radio,target,faces,damage=100){
 let calls=0,auxiliary=0;
 g.diceFace=()=>calls<faces.length?faces[calls++]:2+auxiliary++%2;
 g.random=()=>.62;
 g.fireUnitProjectiles(radio,target,{damage,critical:false});
 assert.equal(calls,faces.length);
 return g.effects.findLast(e=>e.kind==='radioRoll');
}
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b);

test('normal and evolved one-star signals preserve their six separate outcomes',()=>{
 for(const evolved of [false,true]){
  for(let face=1;face<=6;face++){
   const {g,radio,enemy}=field();
   g.evolved.guntruck=evolved;
   const outcome=fire(g,radio,g.commandFirePoint(radio,620,Math.PI),[face,face]);
   const strikes=evolved?['turret','turret','incendiary','incendiary','missile','nuke']:
    ['turret','turret','incendiary','incendiary','missile','missile'];
   const strike=strikes[face-1];
   assert.deepEqual(outcome.rolls.map(r=>r.dice),[[face,face]]);
   assert.equal(outcome.strike,strike);assert.ok(g.radioStrikes.every(s=>s.strike===strike));
   assert.equal(g.radioStrikes.length,strike==='turret'?0:strike==='missile'?(evolved?4:face-2):1);
   assert.equal(g.radioTurrets.length,strike==='turret'?1:0);
   if(strike==='incendiary'){
    assert.equal(outcome.rolls[0].tx,enemy.x);
    g.time=g.radioStrikes[0].landAt;g.updateEvolutionCombat();
    assert.equal(g.radioFireZones[0].radius,evolved?120:80);
    close(g.radioFireZones[0].until-g.time,evolved?7:5);
   }
  }
 }
});

test('regular signal missiles reduce impact damage and hit radius together while their art matches the hit area',()=>{
 for(const [evolved,face] of [[false,5],[false,6],[true,5]]){
  const {g,radio,enemy}=field();
  g.evolved.guntruck=evolved;
  fire(g,radio,enemy,[face,face]);
  const [shell]=g.radioStrikes,marker=g.effects.find(e=>e.kind==='radioIncoming');
  close(shell.radius,79.2);
  close(marker.radius,shell.radius);
  const edge=g.addUnit(2,'ant',enemy.x+84,enemy.y);
  edge.x=enemy.x+84+Math.max(0,g.collisionRadius(edge)-5);edge.y=enemy.y;
  const edgeHp=edge.hp;
  g.time=shell.landAt;g.updateEvolutionCombat();
  close(enemy.maxHp-enemy.hp,100*.75*1.7*g.defenseFactor(enemy,radio));
  assert.equal(edge.hp,edgeHp);
  close(g.effects.findLast(e=>e.kind==='radioImpact').radius,shell.radius);
 }
});

test('five completely missed turns guarantee one double on the next turn at every rank',()=>{
 for(const rank of [1,2,3]){
  const {g,radio,enemy}=field();radio.star=rank;
  for(let n=0;n<5;n++)assert.equal(fire(g,radio,enemy,[1,2]).strike,null);
  assert.equal(radio.radioMisses,5);
  const roll=fire(g,radio,enemy,rank===1?[1]:[1,2,3,4,5,6]);
  assert.deepEqual(roll.rolls.map(pair=>pair.dice),rank===1?[[1,1]]:[[1,1],[3,4],[5,6]]);
  assert.equal(roll.strike,'turret');assert.equal(radio.radioMisses,0);
 }
});

test('missile bursts follow a running target and lock the displayed landing point before impact',()=>{
 const {g,radio,enemy}=field(),start=enemy.y;
 fire(g,radio,enemy,[5,5]);
 const [shell]=g.radioStrikes,marker=g.effects.find(e=>e.kind==='radioIncoming'&&e.seq===0);
 for(let tick=1;tick<=20;tick++){
  g.time=tick*.05;enemy.y=start+g.time*230;g.updateEvolutionCombat();
 }
 assert.ok(enemy.y-start>shell.radius+g.collisionRadius(enemy));
 assert.ok(shell.y>start+200);assert.equal(marker.y,shell.y);
 const locked=shell.y;
 enemy.y=start+260;g.time=shell.landAt-.05;g.updateEvolutionCombat();
 assert.equal(shell.y,locked);assert.equal(marker.y,locked);
 g.time=shell.landAt;g.updateEvolutionCombat();
 assert.ok(enemy.hp<enemy.maxHp);
 assert.equal(g.effects.findLast(e=>e.kind==='radioImpact').y,locked);
});

test('saved missiles can retarget a nearby survivor while attacks into empty aim directions stay fixed',()=>{
 const {g,radio,enemy}=field(),near=g.addUnit(2,'rifle',enemy.x+65,enemy.y+45);
 fire(g,radio,enemy,[5,5]);
 const enemyId=enemy.id;
 const save=unpack(new FrontGame(),pack(g));
 save.visible=save.lineClear=()=>true;
 const [shell]=save.radioStrikes,savedTarget=save.units.find(u=>u.id===enemyId);
 assert.equal(shell.guidance.target,savedTarget);
 savedTarget.hp=0;save.time=.5;save.updateEvolutionCombat();
 assert.equal(shell.guidance.target.id,near.id);
 close(shell.x,near.x);close(shell.y,near.y);
 const move=field(),angle=Math.PI,aim=move.g.commandFirePoint(move.radio,620,angle);
 fire(move.g,move.radio,aim,[5,5]);
 assert.ok(move.g.radioStrikes.every(shot=>!shot.guidance));
 move.enemy.x-=210;move.g.time=.6;move.g.updateEvolutionCombat();
 close(move.g.radioStrikes[0].x,aim.x);close(move.g.radioStrikes[0].y,aim.y);
});

test('real fusion and the Destiny Star scale damage once and scale every blast radius',()=>{
 const {g,radio,enemy}=field(),leader=g.commander(0);
 g.addUnit(0,'guntruck',920,5900);g.addUnit(0,'guntruck',940,5900);
 g.evolved.guntruck=true;
 const base=g.stats(radio);
 for(const [rank,damageScale,radiusScale] of [[1,1,1],[2,2.9,1.15],[3,8,1.30]]){
  if(rank===2)assert.equal(g.fuseUnit('guntruck'),radio);
  if(rank===3){
   for(let i=0;i<2;i++)g.addUnit(0,'guntruck',960+i*20,5900).star=2;
   const destiny={destinyStar:true,active:true,x:leader.x,y:leader.y};
   g.pickups.push(destiny);assert.ok(g.collectFieldSupply(destiny));
  }
  const stats=g.stats(radio);
  close(stats.damage,base.damage*damageScale);
  close(stats.rate,base.rate/radiusScale);
  const turretRoll=fire(g,radio,enemy,[1,1],stats.damage),turret=g.radioTurrets.at(-1);
  assert.equal(turretRoll.strike,'turret');assert.equal(turret.rank,rank);
  close(turret.damage,base.damage*damageScale*.22*.7);
  close(turret.range,285*radiusScale);close(turret.splash,18*radiusScale);close(turret.scale,radiusScale);
  for(const [face,strike,count,radius,delay] of [[3,'incendiary',1,96,.65],[5,'missile',4,79.2,1.16],[6,'nuke',1,225,2.4]]){
   g.radioStrikes=[];
   g.radioNextNukeAt=0;
   const roll=fire(g,radio,enemy,[face,face],stats.damage);
   assert.equal(roll.rank,rank);assert.equal(roll.strike,strike);
   assert.deepEqual(roll.rolls.map(pair=>pair.dice),rank===1?[[face,face]]:[[face,face],[2,3],[2,3]]);
   assert.equal(g.radioStrikes.length,count);
   close(g.radioStrikes[0].landAt-g.time,delay);
   for(const shell of g.radioStrikes){
    close(shell.damage,base.damage*damageScale*(strike==='missile'?.75:1));
    close(shell.radius,radius*radiusScale);
   }
   if(strike==='missile'){
    g.time=g.radioStrikes[0].landAt;g.updateEvolutionCombat();
    close(g.effects.findLast(e=>e.kind==='radioImpact').radius,radius*radiusScale);
   }
   if(strike==='incendiary'){
    g.time=g.radioStrikes[0].landAt;g.updateEvolutionCombat();
    close(g.radioFireZones.at(-1).radius,120*radiusScale);
    close(g.radioFireZones.at(-1).damage,base.damage*damageScale*.32);
   }
  }
 }
 const saved=unpack(new FrontGame(),JSON.parse(JSON.stringify(pack(g))));
 assert.equal(saved.radioStrikes[0].source,saved.units.find(u=>u.id===radio.id));
});

test('airdrop guns are independent of troops and obstacles, fire at 6.5 rounds per second and expire after five seconds',()=>{
 const {g,radio,enemy}=field();
 const units=[...g.units],solids=g.solidObstacles();
 fire(g,radio,enemy,[2,2]);
 const [turret]=g.radioTurrets;
 assert.deepEqual(g.units,units);assert.deepEqual(g.solidObstacles(),solids);
 assert.equal(turret.hp,75);
 assert.equal(turret.mountRank,1);
 close(turret.until-turret.landAt,5);
 g.time=turret.landAt-.01;g.updateEvolutionCombat();assert.equal(enemy.hp,enemy.maxHp);
 for(let i=0;i<500;i++){g.time=turret.landAt+i/100;g.updateEvolutionCombat();}
 const shots=g.effects.filter(e=>e.kind==='radioTurretShot');
 assert.equal(shots.length,33);
 assert.ok(shots.every(s=>s.tx===enemy.x&&s.ty===enemy.y&&!s.pierced));
 close(enemy.maxHp-enemy.hp,33*18*.7*g.defenseFactor(enemy,radio));
 g.time=turret.until;g.updateEvolutionCombat();assert.deepEqual(g.radioTurrets,[]);
 assert.equal(g.effects.filter(e=>e.kind==='radioTurretEnd').length,1);
});

test('a cooperative drop at the three-gun limit overclocks the earliest expiring owned gun',()=>{
 const {g,radio,enemy}=field(true);
 const blue=()=>g.withOwner(1,()=>g.addUnit(0,'guntruck',1000,5900));
 const sources=[radio,blue(),blue()];
 for(let i=0;i<sources.length;i++){
  g.time=i*.25;
  g.withOwner(sources[i].coopOwner,()=>fire(g,sources[i],enemy,[1,1]));
 }
 const [first,second,third]=g.radioTurrets,oldFirst=first.until,oldThird=third.until;
 g.time=2;g.updateEvolutionCombat();
 g.withOwner(1,()=>fire(g,blue(),enemy,[2,2]));
 assert.deepEqual(g.radioTurrets,[first,second,third]);
 assert.equal(g.effects.filter(e=>e.kind==='radioTurretEnd').length,0);
 close(first.until,oldFirst);close(third.until,oldThird);
 close(second.until,g.time+5);close(second.overclockUntil,g.time+3);
 assert.equal(second.source,sources[1]);assert.equal(second.owner,1);
});

test('every radio has one wounded turret, with rank health and at most a ten-percent synced size bonus',()=>{
 for(const [rank,hp] of [[1,75],[2,135],[3,260]]){
  const {g,radio,enemy}=field();
  radio.star=rank;
  const unsynced=rank===1?[1,1]:[1,1,2,3,4,5];
  fire(g,radio,enemy,unsynced);
  const [t]=g.radioTurrets;
  assert.equal(t.maxHp,hp);close(t.modelScale,1.1**(rank-1));
  g.time=t.landAt;
  g.damage(t,15,enemy);
  fire(g,radio,enemy,rank===1?[1,1]:[1,1,2,2,4,5]);
  assert.deepEqual(g.radioTurrets,[t]);
  assert.equal(t.hp,hp-15);
  close(t.modelScale,1.1**(rank-1)*(rank>=2?1.1:1));
  close(t.until,g.time+5);
  close(t.overclockUntil,g.time+3);
  g.updateEvolutionCombat();
  assert.ok(g.effects.findLast(e=>e.kind==='radioTurretShot').boosted);
  close(t.nextShot-g.time,1/(6.5*1.3));
 }
});

test('a drop reuses a same-tick destroyed or overdue slot without removing a live gun',()=>{
 for(const end of ['damage','expiry']){
  const {g,radio,enemy}=field();
  const sources=[radio,...Array.from({length:3},(_,i)=>g.addUnit(0,'guntruck',920+i*20,5900))];
  for(let i=0;i<3;i++){
   g.time=i*.25;fire(g,sources[i],enemy,[1,1]);
  }
  const prior=[...g.radioTurrets];
  const stale=end==='damage'?prior.at(-1):prior[0];
  if(end==='damage'){
   g.time=stale.landAt;g.damage(stale,1000,enemy);
  }else g.time=stale.until;
  assert.equal(g.radioTurrets.length,3);
  fire(g,sources[3],enemy,[2,2]);
  assert.equal(g.radioTurrets.length,3);
  assert.deepEqual(g.radioTurrets.slice(0,2),prior.filter(t=>t!==stale));
  assert.equal(g.effects.filter(e=>e.kind==='radioTurretEnd').length,1);
  assert.ok(g.radioTurrets.every(t=>t.hp>0&&t.until>g.time));
 }
});

test('nearby enemy AI attacks landed guns in both health modes without counting a troop loss',()=>{
 for(const stack of [false,true]){
  const {g,radio,enemy}=field(false,stack);
  fire(g,radio,enemy,[1,1]);
  const [turret]=g.radioTurrets;
  assert.equal(g.canTarget(enemy,turret),false);
  assert.ok(!g.combatCandidates().includes(turret));
  g.time=turret.landAt;
  Object.assign(enemy,{x:turret.x+12,y:turret.y,cooldown:0});
  assert.ok(g.combatCandidates().includes(turret));
  const loss=g.losses[0],captainHp=g.commander(0).hp;
  g.updateBattleUnits(.05,g.commander(1));
  assert.ok(turret.hp<75);
  const shooter=g.addUnit(1,'rocket',turret.x+30,turret.y);
  shooter.cooldown=0;
  g.updateBattleUnits(.05,g.commander(1));
  const shot=g.shots.find(s=>s.source===shooter&&s.target===turret);
  assert.ok(shot);
  const before=turret.hp;
  g.impact(shot);
  assert.ok(turret.hp<before);
  assert.equal(g.commander(0).hp,captainHp);
  g.damage(turret,1000,enemy);
  g.updateEvolutionCombat();
  assert.deepEqual(g.radioTurrets,[]);
  assert.equal(g.losses[0],loss);
  assert.equal(g.effects.filter(e=>e.kind==='radioTurretEnd'&&e.destroyed&&!e.radius).length,1);
 }
});

test('co-op squad protection does not make its landed radio turret invulnerable',()=>{
 const {g,radio,enemy}=field(true,true);
 fire(g,radio,enemy,[1,1]);
 const [turret]=g.radioTurrets,captain=g.commander(0);
 g.time=turret.landAt;
 const hp=captain.hp;
 g.coopInvulnerable[0]=g.time+5;
 g.damage(captain,30,enemy);
 g.damage(turret,30,enemy);
 assert.equal(captain.hp,hp);assert.equal(turret.hp,45);
});

test('the evolved twin gun pierces along one line, persists HP and allied projectile identity, then blasts on death or expiry',()=>{
 for(const end of ['damage','expiry']){
  const {g,radio,enemy}=field();
  g.evolved.guntruck=true;
  fire(g,radio,enemy,[2,2]);
  const [turret]=g.radioTurrets;
  assert.equal(turret.hp,75);assert.equal(turret.mountRank,2);
  const far=g.addUnit(2,'ant',turret.x+120,turret.y);
  const side=g.addUnit(2,'ant',turret.x+125,turret.y+35);
  Object.assign(enemy,{x:turret.x+57,y:turret.y});
  g.time=turret.landAt;g.updateEvolutionCombat();
  close(enemy.maxHp-enemy.hp,22*.7*g.defenseFactor(enemy,radio));
  close(far.maxHp-far.hp,22*.7*.55*g.defenseFactor(far,radio));
  assert.equal(side.hp,side.maxHp);
  g.damage(turret,40,enemy);
  g.shots.push({target:turret,source:enemy,team:2});
  const copy=unpack(new FrontGame(),JSON.parse(JSON.stringify(pack(g))));
  copy.lineClear=()=>true;
  const restored=copy.radioTurrets[0],restoredEnemy=copy.units.find(u=>u.id===enemy.id);
  assert.equal(copy.shots[0].target,restored);
  assert.equal(restored.source,copy.units.find(u=>u.id===radio.id));
  assert.equal(restored.hp,35);
  const hp=restoredEnemy.hp;
  if(end==='damage')copy.damage(restored,1000,restoredEnemy);
  else copy.time=restored.until;
  copy.updateEvolutionCombat();
  assert.deepEqual(copy.radioTurrets,[]);
  assert.equal(copy.effects.filter(e=>e.kind==='radioTurretEnd'&&e.radius===88).length,1);
  close(hp-restoredEnemy.hp,135*(1-.4*57/88)*copy.defenseFactor(restoredEnemy,restored.source));
 }
});

test('evolved sixes share the twelve-second launch cooldown and the fallback shaves off one second',()=>{
 const {g,radio,enemy}=field(),partner=g.addUnit(0,'guntruck',940,5900);
 g.evolved.guntruck=true;
 assert.equal(fire(g,radio,enemy,[6,6]).strike,'nuke');
 assert.equal(g.radioNextNukeAt,12);
 g.time=3;
 const aim=g.commandFirePoint(g.commander(0),550,Math.PI);
 const fallback=fire(g,partner,aim,[6,6]);
 assert.equal(fallback.strike,'missile');assert.equal(fallback.rolls[0].missileCount,6);
 assert.equal(g.radioNextNukeAt,11);
 const missiles=g.radioStrikes.filter(s=>s.strike==='missile');
 assert.equal(missiles.length,6);assert.ok(missiles.every(s=>s.source===partner&&!s.guidance&&s.damage===100));
 for(const shell of missiles)close(shell.radius,88);
 assert.equal(fallback.tx,aim.x);

 const state=pack(g),saved=unpack(new FrontGame(),state);
 assert.equal(saved.radioNextNukeAt,11);
 delete state.fields.radioNextNukeAt;
 assert.equal(unpack(saved,state).radioNextNukeAt,0);

 g.time=10.5;
 assert.equal(fire(g,partner,enemy,[6,6]).strike,'missile');
 assert.equal(g.radioNextNukeAt,10.5);
 assert.equal(fire(g,radio,enemy,[6,6]).strike,'nuke');
 assert.equal(g.radioNextNukeAt,22.5);
});

test('the cooldown is shared by both commanders in cooperative play',()=>{
 const {g,radio,enemy}=field(true);
 g.evolved.guntruck=true;
 const partner=g.withOwner(1,()=>{g.evolved.guntruck=true;return g.addUnit(0,'guntruck',940,5900);});
 assert.equal(fire(g,radio,enemy,[6,6]).strike,'nuke');
 const fallback=g.withOwner(1,()=>fire(g,partner,enemy,[6,6]));
 assert.equal(fallback.strike,'missile');
 assert.equal(g.radioNextNukeAt,11);
});

test('pity, evolution correction, the hotline and a non-double auxiliary pair cannot manufacture a triple jackpot',()=>{
 const {g,radio,enemy}=field();
 radio.star=2;g.evolved.guntruck=true;g.radioNextNukeAt=12;
 const ordinary=fire(g,radio,enemy,[6,6,2,2,3,4]);
 assert.equal(ordinary.strike,'missile');assert.equal(ordinary.jackpot,false);assert.equal(ordinary.rolls.length,3);
 assert.equal(ordinary.sync,true);assert.equal(g.radioTurrets.length,1);
 radio.radioMisses=5;
 assert.equal(fire(g,radio,enemy,[6,2,3,3,4,4]).jackpot,false);
 const scripted=[6,2,1,3,4,2];
 g.diceFace=(_unit,_evolved,set)=>{assert.equal(set,Math.floor((6-scripted.length)/2));return scripted.shift();};
 g.random=()=>0;
 g.fireUnitProjectiles(radio,enemy,{damage:100});
 const corrected=g.effects.findLast(e=>e.kind==='radioRoll');
 assert.deepEqual(corrected.rolls[0].dice,[6,6]);assert.equal(corrected.jackpot,false);
 g.linkState().radioHotlineUntil=5;
 const hotline=fire(g,radio,enemy,[1,2,3,4,5,6]);
 assert.equal(hotline.strike,'missile');assert.equal(hotline.jackpot,false);
 assert.deepEqual(hotline.rolls.map(pair=>pair.dice),[[6,6],[3,4],[5,6]]);
});

test('two auxiliary doubles can both launch even when the primary misses, with 30 percent more damage and 10 percent more size',()=>{
 const {g,radio,enemy}=field();
 radio.star=2;radio.radioMisses=2;
 const roll=fire(g,radio,enemy,[1,2,5,5,6,6]);
 assert.deepEqual(roll.rolls.map(pair=>pair.success),[false,true,true]);
 assert.equal(radio.radioMisses,0);
 assert.equal(roll.sync,true);assert.equal(roll.jackpot,false);
 assert.equal(g.radioStrikes.length,7);
 for(const shell of g.radioStrikes){
  close(shell.damage,130*.75);
  close(shell.radius,79.2*1.15*1.1);
 }
 const firstOfEach=g.radioStrikes.filter(shell=>shell.seq===0);
 assert.equal(new Set(firstOfEach.map(shell=>shell.salvoId)).size,2);
 enemy.x-=60;enemy.y+=60;g.time=.1;g.updateEvolutionCombat();
 for(const shell of firstOfEach){
  const marker=g.effects.find(e=>e.kind==='radioIncoming'&&e.salvoId===shell.salvoId&&e.seq===0);
  assert.equal(marker.y,enemy.y);
  assert.equal(shell.y,enemy.y);
 }
});

test('an unevolved natural triple schedules one normal-sized nuke through the shared cooldown',()=>{
 const {g,radio,enemy}=field();
 radio.star=3;g.radioNextNukeAt=10;
 const roll=fire(g,radio,enemy,[1,1,2,2,3,3]);
 assert.equal(roll.jackpot,true);assert.equal(roll.sync,false);
 assert.equal(g.radioStrikes.length,1);
 assert.equal(g.radioNextNukeAt,12);
 assert.equal(g.radioStrikes[0].damage,100);
 close(g.radioStrikes[0].radius,225*1.3);
});

test('natural triple doubles bypass the launch cooldown while whiteout stays rate limited',()=>{
 const {g,radio,enemy}=field(),partner=g.addUnit(0,'guntruck',940,5900);
 radio.star=2;partner.star=3;
 g.evolved.guntruck=true;
 for(const [time,caller,dice,jackpot] of [[0,radio,[6,6,1,2,3,4],false],[.2,partner,[1,1,2,2,4,4],true],[3.5,radio,[5,5,6,6,3,3],true]]){
  g.time=time;
  const roll=fire(g,caller,enemy,dice);
  assert.equal(roll.strike,'nuke');
  assert.equal(roll.jackpot,jackpot);
  assert.deepEqual(roll.rolls.flatMap(pair=>pair.dice),dice);
  assert.equal(g.radioNextNukeAt,time+12);
  close(g.radioStrikes.at(-1).damage,jackpot?150:100);
  close(g.radioStrikes.at(-1).radius,225*g.rankCombat(caller).range*(jackpot?1.5:1));
 }
 assert.equal(g.radioStrikes.length,3);
 const landings=g.radioStrikes.map(s=>s.landAt);
 for(const landAt of landings){
  g.time=landAt;
  const prior=enemy.hp;
  g.updateEvolutionCombat();
  assert.ok(prior-enemy.hp>=700*g.defenseFactor(enemy,radio)-1e-6);
 }
 const blasts=g.effects.filter(e=>e.kind==='radioImpact'&&e.strike==='nuke');
 assert.deepEqual(blasts.map(e=>e.screenFlash),[true,false,true]);
 assert.equal(g.effects.filter(e=>e.kind==='radioCrater').length,3);
});
