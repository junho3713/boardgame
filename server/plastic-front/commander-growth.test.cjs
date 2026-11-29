'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
const {FrontGame}=require('./public/engine.js'),{CoopGame}=require('./public/coop-engine.js'),{pack,unpack}=require('./public/autoplay.js');
const near=(x,y)=>a.ok(Math.abs(x-y)<1e-7,`${x} != ${y}`);
test('run levels 10/20/30 add commander HP and armor without altering ordinary troops or attack power',()=>{
 for(const appearance of ['sarge','shino','blaze','shion']){
  const g=new FrontGame();g.setCommander(appearance);g.start();const c=g.commander(0),base=g.stats(c),rifle=g.stats({type:'rifle',team:0});
  for(const level of [9,10,19,20,30]){g.level=level;const s=g.stats(c),steps=Math.floor(level/10);near(s.hp,base.hp*(1+.2*steps));near(s.defense,base.defense+6*steps);near(s.damage,base.damage);a.deepEqual(g.stats({type:'rifle',team:0}),rifle);}
 }
});
test('crossing the milestone updates real HP immediately and preserves existing missing health',()=>{
 const g=new FrontGame();g.start();const c=g.commander(0),before=c.maxHp;c.hp-=73;g.level=9;g.xp=g.neededXP();g.levelCheck();a.equal(g.level,10);near(c.maxHp,before*1.2);near(c.maxHp-c.hp,73);
});
test('loading an old high-level save applies growth exactly once and never revives a fallen commander',()=>{
 for(const dead of [false,true]){const g=new FrontGame();g.start();g.level=20;const c=g.commander(0),oldMax=c.maxHp;c.hp=dead?0:oldMax-57;let restored=unpack(new FrontGame(),JSON.parse(JSON.stringify(pack(g)))),r=restored.commander(0);near(r.maxHp,oldMax*1.4);near(r.hp,dead?0:r.maxHp-57);const hp=r.hp;restored=unpack(new FrontGame(),JSON.parse(JSON.stringify(pack(restored))));near(restored.commander(0).hp,hp);}
});
test('cooperative level growth and save migration remain independent for both owners',()=>{
 const g=new CoopGame();g.start();for(const owner of [0,1])g.withOwner(owner,()=>{g.level=owner?20:9;});
 const restored=unpack(new CoopGame(),JSON.parse(JSON.stringify(pack(g))));
 for(const owner of [0,1])restored.withOwner(owner,()=>{const c=restored.commander(0),s=restored.stats(c);near(c.maxHp,s.hp);near(s.hp,400*(owner?1.4:1));near(s.defense,owner?12:0);});
});
test('basic captains inherit ten percent troop HP growth while combat keeps its thirty percent share',()=>{
 for(const appearance of ['sarge','shino','shion']){
  const g=new FrontGame();g.setCommander(appearance);
  const c=g.commander(0),base=g.stats(c);
  g.level=56;g.abilities.health=5;
  for(const t of g.upgradeRoster().slice(0,7))g.tech[0][t]=5;
  const stats=g.stats(c);near(stats.hp,1804.8);near(stats.defense,30);
  near(stats.damage,base.damage*(1+.18*28*.3));near(stats.rate,base.rate/(1+.09*28*.3));
  const troop=g.stats({team:0,type:'rifle'});
  g.captainStackHpMode=true;const stack=g.stats(c);near(stack.hp,3014.4);
  near(stack.damage,stats.damage);near(stack.rate,stats.rate);near(troop.damage,g.stats({team:0,type:'rifle'}).damage);
  g.captainStackHpMode=false;g.profile.mode='idle';near(g.stats(c).hp,3014.4);
  g.profile.mode='manual';g.mode='duel';near(g.stats(c).hp,3014.4);
 }
 const flame=new FrontGame();flame.setCommander('blaze');
 const captain=flame.commander(0),start=flame.stats(captain);
 flame.tech[0].rocket=5;flame.tech[0].machinegun=5;flame.tech[0].medic=5;
 near(flame.stats(captain).hp,start.hp*(1+.18*8*.5));
});
test('older saves rescale wounded or fallen captains with their active shields only once',()=>{
 for(const version of [71,72])for(const fraction of [0,.42]){
  const g=new FrontGame();g.start();
  g.level=56;g.abilities.health=5;
  for(const t of g.upgradeRoster().slice(0,7))g.tech[0][t]=5;
  const c=g.commander(0);
  c.maxHp=3014.4;c.hp=c.maxHp*fraction;c.droneShield={hp:c.maxHp*.03,maxHp:c.maxHp*.1,until:150};
  g.balanceVersion=version;
  let restored=unpack(new FrontGame(),JSON.parse(JSON.stringify(pack(g))));
  for(let pass=0;pass<2;pass++){
   const leader=restored.commander(0);near(leader.maxHp,1804.8);near(leader.hp,1804.8*fraction);
   near(leader.droneShield.hp,1804.8*.03);near(leader.droneShield.maxHp,1804.8*.1);near(leader.droneShield.until,150);
   restored=unpack(new FrontGame(),JSON.parse(JSON.stringify(pack(restored))));
  }
 }
});
test('normal co-op captains retain their own ranks, injuries and shield ratios when resuming',()=>{
 const g=new CoopGame();g.start();g.balanceVersion=72;
 for(const owner of [0,1])g.withOwner(owner,()=>{
  const c=g.commander(0),ranks=owner?4:1;g.tech[0].rifle=1+ranks;
  c.maxHp=400*(1+.18*ranks*.3);c.hp=c.maxHp*.7;
  c.droneShield={hp:c.maxHp*.04,maxHp:c.maxHp*.08,until:140};
 });
 const restored=unpack(new CoopGame(),JSON.parse(JSON.stringify(pack(g))));
 for(const owner of [0,1])restored.withOwner(owner,()=>{
  const c=restored.commander(0),hp=400*(1+.18*(owner?4:1)*.1);
  near(c.maxHp,hp);near(c.hp,hp*.7);near(c.droneShield.hp,hp*.04);near(c.droneShield.maxHp,hp*.08);
 });
});
