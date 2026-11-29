'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {FrontGame}=require('./public/engine.js');
const {CoopGame}=require('./public/coop-engine.js');
const {pack,unpack}=require('./public/autoplay.js');

function scene(coop=false,stack=false){
 const options={map:'livingroom-assault',captainStackHpMode:stack};
 const g=coop?new CoopGame({},options):new FrontGame({},undefined,options);
 g.units=g.units.filter(u=>u.team===0&&u.type==='leader');
 g.phase='playing';g.time=840;g.obstacles=[];g.buildings=[];g.structures=[];g.defenses=[];
 return g;
}

test('both hostile PvE teams field ordinary crimson tanks through direct spawns, while player and duel tanks keep their chassis',()=>{
 for(const coop of [false,true])for(const stack of [false,true]){
  const g=scene(coop,stack);
  for(const team of [1,2]){
   const tank=g.addUnit(team,'tank',1500,6000,true);
   assert.equal(tank.type,'crimsonAce');assert.equal(tank.team,team);
   assert.ok(!tank.boss&&!tank.miniBoss&&!tank.bossPattern);
  }
  const allied=g.addUnit(0,'tank',1600,6000);assert.equal(allied.type,'tank');
  if(coop)assert.equal(g.withOwner(1,()=>g.addUnit(0,'tank',1600,6100)).type,'tank');
 }
 const duel=new FrontGame();duel.mode='duel';duel.reset();
 assert.equal(duel.addUnit(1,'tank',800,1500).type,'tank');
 const idle=new FrontGame();idle.profile.mode='idle';
 assert.equal(idle.addUnit(1,'tank',800,1500).type,'tank');
});

test('wave tank aliases share the crimson cap and real bosses keep their separate three-round attack',()=>{
 const g=scene(),captain=g.commander(0),entry={x:captain.x-150,y:captain.y,entrySide:0};
 const tanks=['tank','crimsonAce','tank'].map(type=>g.spawnRoomEnemy(type,0,entry));
 assert.ok(tanks.every(u=>u?.type==='crimsonAce'&&u.roomWave&&!u.boss));
 assert.equal(g.roomCanSpawn('tank'),false);assert.equal(g.roomCanSpawn('crimsonAce'),false);
 assert.equal(g.spawnRoomEnemy('tank',0,entry),null);
 const regular=tanks[0];Object.assign(regular,{x:entry.x,y:entry.y,cooldown:0,turretFace:0});
 g.updateBossPattern(regular,.01);assert.equal(regular.bossBarrage.targets.length,1);
 g.spawnRoomAssaultBoss('crimsonAce','test-ace');
 const boss=g.units.find(u=>u.boss&&u.type==='crimsonAce');
 Object.assign(boss,{x:entry.x,y:entry.y,cooldown:0});
 g.updateBossPattern(boss,.01);assert.equal(boss.bossBarrage.targets.length,3);
});

test('restoring a pre-replacement operation converts damaged live hostile tanks in place without changing player or boss units',()=>{
 for(const coop of [false,true]){
  const g=scene(coop),legacy=g.addUnit(2,'crimsonAce',1500,6000,true);
  const playerTank=g.addUnit(0,'tank',1600,6000);
  Object.assign(playerTank,{goldenSummon:true});
  g.spawnRoomAssaultBoss('crimsonAce','test-ace');
  const boss=g.units.find(u=>u.boss&&u.type==='crimsonAce'),bossHp=boss.maxHp;
  Object.assign(legacy,{type:'tank',hp:250,maxHp:1000,roomWave:true,roomTankSlot:1});
  const [x,y]=[legacy.x,legacy.y];
  const restored=unpack(scene(coop),pack(g)),unit=restored.units.find(u=>u.id===legacy.id);
  assert.equal(unit.type,'crimsonAce');assert.ok(!unit.boss);assert.equal(unit.team,2);
  assert.equal(unit.roomTankSlot,1);assert.equal(unit.x,x);assert.equal(unit.y,y);
  assert.equal(unit.maxHp,restored.stats(unit).hp);assert.equal(unit.hp/unit.maxHp,.25);
  const ally=restored.units.find(u=>u.id===playerTank.id),ace=restored.units.find(u=>u.id===boss.id);
  assert.equal(ally.type,'tank');assert.equal(ally.goldenSummon,true);
  assert.equal(ace.bossPattern,'rearBarrage');assert.equal(ace.maxHp,bossHp);
  const again=unpack(scene(coop),pack(restored)).units.find(u=>u.id===legacy.id);
  assert.equal(again.hp,unit.hp);assert.equal(again.maxHp,unit.maxHp);
 }
});
