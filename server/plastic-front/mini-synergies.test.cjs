'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {FrontGame}=require('./public/engine.js');
const {CoopGame}=require('./public/coop-engine.js');
const {pack,unpack}=require('./public/autoplay.js');

const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-7,`${actual} vs ${expected}`);
function game(stack=false){
 const g=new FrontGame({},undefined,{map:'livingroom-star',realtimeSummons:true,captainStackHpMode:stack});
 g.phase='playing';g.obstacles=[];g.structures=[];g.defenses=[];g.units=g.units.filter(u=>u.type==='leader');
 g.visible=g.lineClear=()=>true;return g;
}
function unlock(g,type){
 g.tech[0][type]=1;g.registerSummon(type);
}
function giveCard(g,type){
 g.phase='choice';g.choiceKind='level';g.turnChoice=null;g.currentOptions=[type];
 assert.equal(g.chooseUpgradeCard(type),true);
}

test('second registered infantry card discounts real orders and grows already wounded units exactly once',()=>{
 const g=game();unlock(g,'rifle');
 const unit=g.addUnit(0,'rifle',1000,6000);unit.hp=unit.maxHp-30;
 assert.equal(g.miniSynergyRecruitCost('machinegun',true),90);
 assert.deepEqual(g.cardMiniSynergies('machinegun').map(x=>x.name),['보병 제대']);
 assert.equal(g.summonStatus(1).cost,60);
 giveCard(g,'machinegun');
 assert.deepEqual(g.cardMiniSynergies('machinegun'),[]);
 assert.deepEqual(g.activeMiniSynergies().map(x=>x.id),['infantry']);
 assert.equal(g.summonStatus(1).cost,55);assert.equal(g.summonStatus(2).cost,90);
 near(unit.maxHp,184);near(unit.hp,154);
 g.phase='playing';g.cash[0]=90;assert.equal(g.summonOrder(2),true);near(g.cash[0],0);
 g.refreshMiniSynergyHealth();near(unit.hp,154);
 const enemy=g.addUnit(2,'machinegun',1200,6000);near(g.stats(enemy).hp,160*g.enemyHealthScale(enemy));
});
test('older save acquires infantry health once, preserving missing HP',()=>{
 const g=game();unlock(g,'rifle');unlock(g,'machinegun');
 const unit=g.addUnit(0,'rifle',1000,6000);unit.maxHp=160;unit.hp=125;
 const save=pack(g);delete save.miniSynergyVersion;
 const restored=unpack(game(),save),get=state=>state.units.find(u=>u.id===unit.id);
 near(get(restored).maxHp,184);near(get(restored).hp,149);
 const again=unpack(game(),pack(restored));near(get(again).hp,149);
});
test('owner-local artillery scales mortar and all three radio explosions once, including burn zone',()=>{
 const g=game();unlock(g,'mortar');
 const mortar=g.addUnit(0,'mortar',1000,6000),radio=g.addUnit(0,'guntruck',1000,6000);
 const victim=g.addUnit(2,'ant',1140,6000),initial=g.stats(mortar);
 const fire=(face)=>{
  g.diceFace=()=>face;g.fireUnitProjectiles(radio,victim,{damage:100},g.stats(radio));
  return g.radioStrikes.at(-1);
 };
 fire(3);const oldShell=g.radioStrikes.pop();unlock(g,'guntruck');
 const improved=g.stats(mortar);
 near(improved.damage,initial.damage*1.15);near(improved.splash,initial.splash*1.15);
 g.launchMortar(mortar,victim,{damage:improved.damage});near(g.mortarShells[0].radius,improved.splash);
 const fireShell=fire(3);near(fireShell.radius,oldShell.radius*1.15);near(fireShell.damage,115);
 g.time=fireShell.landAt;g.updateEvolutionCombat();
 near(g.radioFireZones[0].radius,80*1.15);near(g.radioFireZones[0].damage,115*.32);
 victim.hp=victim.maxHp=1e5;
 const missile=fire(5);near(missile.radius,79.2*1.15);near(missile.damage,115*.75);
 g.evolved.guntruck=true;const nuke=fire(6);near(nuke.radius,225*1.15);near(nuke.damage,115);
 fire(1);near(g.radioTurrets.at(-1).damage,100*.22*.7);near(g.radioTurrets.at(-1).splash,18*1.15);
});
test('sniper guarantees each actually illuminated hit, including an evolved follow-through through a dark target',()=>{
 const g=game();unlock(g,'sniper');unlock(g,'drone');unlock(g,'combatDrone');
 assert.deepEqual(g.summonSlots,['sniper','multiDrone']);
 assert.equal(g.hasMiniSynergy('precision'),true);
 const sniper=g.addUnit(0,'sniper',1000,6000),drone=g.addUnit(0,'multiDrone',1000,6120);
 const dark=g.addUnit(2,'ant',1110,6000),lit=g.addUnit(2,'ant',1230,6000);
 drone.droneScan={targetId:lit.id,x:lit.x,y:lit.y,radius:30,vulnerability:.25,until:g.time+3};
 g.evolved.sniper=true;
 const raw=100;
 const bullet=g.fireUnitProjectiles(sniper,dark,{damage:raw,critical:false},g.stats(sniper))[0];
 const damage=new Map();g.damage=(target,amount)=>damage.set(target,amount);g.impact(bullet);
 const expected=damage.get(dark)*.5*g.stats(sniper).critDamage*1.2;
 near(damage.get(lit),expected);assert.ok(g.effects.some(e=>e.kind==='critical'&&e.x===lit.x));
 const aimed=g.fireUnitProjectiles(sniper,g.commandFirePoint(sniper,360,0),{damage:raw,critical:false},g.stats(sniper))[0];
 g.advanceCommandShot(aimed,.2,[lit]);near(damage.get(lit),2*expected);
});
test('armored company applies to a living tank and its stack line including medic scaling',()=>{
 for(const stack of [false,true]){
  const g=game(stack);unlock(g,'tank');const tank=g.addUnit(0,'tank',1000,6000);
  const medic=g.addUnit(0,'medic',1020,6000),attacker=g.addUnit(2,'ant',1050,6000);
  const leader=g.commander(0),target=stack?leader:tank;
  const armor=g.defenseFactor(tank,attacker);unlock(g,'medic');
  const before=tank.hp;g.damage(target,100,attacker);
  near(before-tank.hp,100*armor*.85*(stack?1.5:1));
  near(g.heal(tank,20,medic),20*1.5*(stack?.6:1));
  near(g.heal(tank,10),10);
 }
});
test('teammate unlocks and illumination cannot complete another squad’s mini synergy',()=>{
 const g=new CoopGame({},{realtimeSummons:true});g.phase='playing';
 unlock(g,'rifle');unlock(g,'sniper');
 g.withOwner(1,()=>{unlock(g,'machinegun');unlock(g,'drone');});
 assert.deepEqual(g.activeMiniSynergies(0),[]);assert.deepEqual(g.activeMiniSynergies(1),[]);
 g.withOwner(1,()=>unlock(g,'rifle'));assert.equal(g.activeMiniSynergies(1)[0].id,'infantry');
 assert.equal(g.miniSynergyRecruitCost('rifle'),60);
 unlock(g,'drone');
 const shooter=g.addUnit(0,'sniper',1000,6000),victim=g.addUnit(2,'ant',1150,6000);
 const blueDrone=g.withOwner(1,()=>g.addUnit(0,'drone',1030,6000));
 blueDrone.droneScan={targetId:victim.id,x:victim.x,y:victim.y,radius:80,until:g.time+3,vulnerability:.25};
 let actual;g.damage=(target,n)=>{actual=n;};
 g.damageBulletTarget({source:shooter,critical:false},victim,100);
 near(actual,100);
});
