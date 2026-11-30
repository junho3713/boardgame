'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {FrontGame,TYPES,multiplier}=require('./public/engine.js');
const {CoopGame}=require('./public/coop-engine.js');
const {pack,unpack}=require('./public/autoplay.js');

function scene({coop=false,stack=false}={}){
 const options={map:'livingroom-assault',captainStackHpMode:stack,realtimeSummons:true};
 const game=coop?new CoopGame({},options):new FrontGame({},undefined,options);
 game.phase='playing';game.time=480;
 game.units=game.units.filter(u=>u.team===0&&u.type==='leader');
 game.obstacles=[];game.defenses=[];game.structures=[];game.buildings=[];
 for(const u of game.units)Object.assign(u,{x:1500+200*(u.coopOwner||0),y:3100,cooldown:100});
 return game;
}
const ant={team:2,type:'ant',x:1500,y:3000};
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-6,`${actual} != ${expected}`);
function soldier(game,type='rifle',star=1){
 const captain=game.commander(0),unit=game.addUnit(0,type,captain.x+80,captain.y);
 unit.star=star;unit.hp=unit.maxHp=game.stats(unit).hp;unit.cooldown=100;
 return unit;
}

test('late assault boss hits halve captain healing for six simulation seconds and evolved medic cleanse restores it',()=>{
 for(const source of [
  {team:2,type:'kraken',boss:true,rotationSlot:2},
  {team:2,type:'ninjaAssassin',boss:true,rotationSlot:3},
  {team:2,type:'swordEmpress',boss:true,finalBoss:true}
 ]){
  const g=scene(),c=g.commander(0),medic=soldier(g,'medic');c.hp=c.maxHp*.5;
  g.damage(c,20,source,'pattern');
  near(c.healingReductionUntil,g.time+6);near(g.heal(c,20,medic),10);
  g.time+=5.99;near(g.heal(c,20,medic),10);
  g.time=c.healingReductionUntil;near(g.heal(c,20,medic),20);
  g.damage(c,20,source,'pattern');g.time+=1;
  g.evolved.medic=true;medic.nextCleanseAt=g.time+.5;
  g.updateMedicCleanses();assert.equal(g.hasCleansableStatus(c),true);
  g.time=medic.nextCleanseAt;g.updateMedicCleanses();assert.equal(g.hasCleansableStatus(c),false);
  near(g.heal(c,20,medic),20);
 }
});

test('fully shielded hits, i-frames, and a ninja clone projectile do not wound the captain',()=>{
 const g=scene(),c=g.commander(0);
 g.spawnRoomAssaultBoss('ninjaAssassin',undefined,3);
 const boss=g.activeBoss(),clone=g.units.find(u=>u.ninjaOwner===boss.id&&u.assassinClone);
 assert.ok(clone);
 const putStar=u=>{g.roomCampaign.rotation.hazards=[{kind:'star',source:u,x:c.x-35,y:c.y,angle:0,stage:'out',left:345,hit:[]}];g.updateRotationHazards(.18);};
 const hp=c.hp;c.droneShield={hp:30,maxHp:30,until:g.time+10};
 putStar(clone);assert.equal(c.hp,hp);assert.equal(c.droneShield.hp,30);near(g.healingMultiplier(c),1);
 c.reviveProtectionUntil=g.time+1;
 putStar(boss);assert.equal(c.hp,hp);assert.equal(c.droneShield.hp,30);near(g.healingMultiplier(c),1);
 g.time+=1.1;
 g.damage(c,5,boss,'pattern');assert.equal(c.hp,hp);assert.ok(c.droneShield.hp<30);near(g.healingMultiplier(c),1);
 g.time+=.26;putStar(boss);assert.ok(c.hp<hp);near(g.healingMultiplier(c),.5);
});

test('a fully absorbed rifle bullet cannot cancel an overlapping boss slash; an HP wound or revival still can',()=>{
 for(const [shield,reviving,bulletLoss,slashLoss] of [[30,false,0,90],[20,false,0,100],[5,false,15,0],[0,false,20,0],[30,true,0,0]]){
  const g=scene(),c=g.commander(0);g.time=240;
  g.spawnRoomAssaultBoss('bladeGuard',null,0);
  const boss=g.units.find(u=>u.rotationSlot===0);
  Object.assign(boss,{x:c.x-150,y:c.y,cooldown:0});
  const rifle=g.addUnit(2,'rifle',c.x-30,c.y,true);
  Object.assign(rifle,{x:c.x-30,y:c.y});
  g.updateBossPattern(boss,.05);
  assert.equal(boss.bayonetAttack.target,c);
  const hitAt=boss.bossAction.hitAt;
  g.time=hitAt-.05;
  if(shield)c.droneShield={hp:shield,maxHp:shield,until:g.time+6};
  if(reviving)c.reviveProtectionUntil=hitAt+1;
  const before=c.hp;
  g.fireUnitProjectiles(rifle,c,{damage:20,critical:false});
  g.updateBattleProjectiles(.05,g.combatCandidates());
  near(before-c.hp,bulletLoss);
  assert.equal(g.time<(c.basicHitUntil??0),bulletLoss>0);
  const beforeSlash=c.hp;g.time=hitAt;g.updateBossPattern(boss,.05);
  near(beforeSlash-c.hp,slashLoss);
  near(c.droneShield?.hp??0,reviving?shield:0);
 }
});

test('squad shields and commander stack shields do not grant the normal captain hit window',()=>{
 for(const stack of [false,true]){
  const g=scene({stack}),c=g.commander(0),troop=soldier(g);
  troop.droneShield={hp:1,maxHp:1,until:g.time+6};
  const target=stack?c:troop,start=troop.hp;
  g.damage(target,10,ant);
  const after=troop.hp;
  assert.ok(after<start);assert.equal(c.basicHitUntil,undefined);assert.equal(troop.basicHitUntil,undefined);
  g.damage(target,10,ant);
  assert.ok(troop.hp<after);assert.equal(c.hp,c.maxHp);
 }
});

test('boss recovery penalty is limited to the captain in regular solo rotation assault',()=>{
 const source={team:2,type:'kraken',boss:true,rotationSlot:2};
 const g=scene(),c=g.commander(0),ally=soldier(g);
 g.damage(ally,40,source,'pattern');assert.ok(ally.hp<ally.maxHp);near(g.healingMultiplier(ally),1);
 for(const changes of [{miniBoss:true},{rotationSlot:1},{boss:false}]){
  g.time+=1;g.damage(c,20,{...source,...changes},'pattern');near(g.healingMultiplier(c),1);
 }
 for(const mode of [scene({stack:true}),scene({coop:true}),scene()]){
  if(!mode.captainStackHpMode&&!mode.coop)mode.roomCampaign.endless=true;
  const captain=mode.commander(0);mode.damage(captain,20,source,'pattern');near(mode.healingMultiplier(captain),1);
 }
});

test('separate health bars receive full melee, 50 percent ranged and 40 percent pattern damage with normal armor',()=>{
 const game=scene(),captain=game.commander(0),unit=soldier(game,'tank');
 for(const [source,fraction] of [[ant,1],[{team:2,type:'rifle'},.5],[{team:2,type:'sniper'},.5],
  [{team:2,type:'acidBeetle'},.5],[{team:2,type:'blizzardMage'},.5],[{team:2,type:'bombBug'},.4],[{team:2,type:'kraken',boss:true},.4]]){
  unit.hp=unit.maxHp;
  game.damage(unit,60,source);
  near(unit.maxHp-unit.hp,60*game.defenseFactor(unit,source)*fraction);
 }
 game.damage(captain,24,ant);
 const damaged=captain.hp;
 near(captain.maxHp-damaged,24*game.defenseFactor(captain,ant));
 game.time+=.249;game.damage(captain,24,ant);assert.equal(captain.hp,damaged);
 game.time+=.001;game.damage(captain,24,ant);assert.ok(captain.hp<damaged);
 assert.equal(captain.stackGuardUntil,undefined);
});

test('melee targets a nearer soldier while ranged fire and locked sniper aim track the captain',()=>{
 const game=scene(),captain=game.commander(0),unit=soldier(game),melee=game.addUnit(2,'ant',unit.x+18,unit.y,true);
 const rifle=game.addUnit(2,'rifle',unit.x+80,unit.y,true),sniper=game.addUnit(2,'sniper',unit.x+170,unit.y,true);
 Object.assign(captain,{x:1500,y:6000});Object.assign(unit,{x:1580,y:6000});
 for(const [i,enemy] of [melee,rifle,sniper].entries())Object.assign(enemy,{x:1594+i*55,y:6000});
 for(const enemy of [melee,rifle,sniper])enemy.cooldown=0;
 const before=unit.hp;game.updateBattleUnits(.05,game.bases[1]);
 assert.ok(unit.hp<before);
 const shot=game.shots.find(shot=>shot.source===rifle);
 assert.equal(shot.target,captain);
 assert.equal(sniper.sniperAim.target,captain);
 near(sniper.sniperAim.lockAt-game.time,.3);
 near(sniper.sniperAim.fireAt-sniper.sniperAim.lockAt,1);
 const captainHp=captain.hp;
 game.updateBattleProjectiles(.25,game.combatCandidates());
 assert.ok(captain.hp<captainHp);
});

test('normal-mode sniper damage resolves at the fixed mark at firing time',()=>{
 for(const move of ['stay','along the line','troop at mark','cover']){
  const g=scene(),c=g.commander(0),tank=soldier(g,'tank'),sniper=g.addUnit(2,'sniper',1200,6000,true);
  g.lineClear=()=>true;
  Object.assign(c,{x:1500,y:6000});Object.assign(tank,{x:1375,y:6000});
  sniper.cooldown=0;const s=g.stats(sniper);
  const raw=80;g.attackRoll=()=>({damage:raw,critical:false});
  assert.ok(g.updateStackSniperAim(sniper,c,s));
  g.time=sniper.sniperAim.lockAt;g.updateStackSniperAim(sniper,c,s);
  const mark=sniper.sniperAim.sight,fireAt=sniper.sniperAim.fireAt;
  if(move==='along the line'||move==='troop at mark')c.x+=70;
  if(move==='troop at mark')Object.assign(tank,mark);
  if(move==='cover')g.lineClear=()=>false;
  g.time=fireAt-.01;g.updateStackSniperAim(sniper,c,s);assert.equal(c.hp,c.maxHp);
  g.time=fireAt;g.updateStackSniperAim(sniper,c,s);
  assert.equal(g.shots.length,0);
  if(move==='stay')near(c.maxHp-c.hp,raw*multiplier('sniper','leader')*g.defenseFactor(c,sniper));
  else assert.equal(c.hp,c.maxHp);
  if(move==='troop at mark')near(tank.maxHp-tank.hp,raw*multiplier('sniper','tank')*g.defenseFactor(tank,sniper)*.5);
  else assert.equal(tank.hp,tank.maxHp);
  const tracer=g.effects.find(e=>e.kind==='tracer'&&e.lockedMark);
  if(move==='cover')assert.equal(tracer,undefined);
  else assert.deepEqual({x:tracer.tx,y:tracer.ty},mark);
 }
});

test('octopus foam can shove a troop without bursting early, and splashes each troop at most once',()=>{
 const g=scene(),c=g.commander(0),tank=soldier(g,'tank'),octopus=g.addUnit(2,'bubbleOctopus',1200,6000,true);
 g.lineClear=()=>true;
 Object.assign(c,{x:1500,y:6000});Object.assign(tank,{x:1450,y:6000});
 const damage=60,shot={x:1220,y:6000,angle:0,source:octopus,team:2,damage,remaining:445,startedAt:g.time};
 g.foamShots=[shot];
 for(let i=0;i<30&&g.foamShots.length;i++){g.time+=.05;g.updateFoamShots(.05);}
 near(tank.maxHp-tank.hp,damage*g.defenseFactor(tank,octopus)*.5);
 near(c.maxHp-c.hp,damage*g.defenseFactor(c,octopus));
 assert.ok(tank.toyKnockback&&c.toyKnockback);
 assert.equal(g.effects.filter(e=>e.kind==='bubbleFoamImpact').length,1);
});

test('a troop processed first cannot lower the captain’s damage from the same Kraken or mortar impact',()=>{
 for(const kind of ['geyser','mortar']){
  const g=scene(),c=g.commander(0),tank=soldier(g,'tank');
  const mark={x:1500,y:3200};Object.assign(c,mark);Object.assign(tank,mark);
  c.hp=c.maxHp=1000;g.units=[tank,c];g.lineClear=()=>true;
  let source,raw,force;
  if(kind==='geyser'){
   g.spawnRoomAssaultBoss('kraken',null,2);source=g.activeBoss();
   raw=source.slotDamage*1.3;
   g.roomCampaign.rotation.hazards=[{kind,source,points:[mark],at:g.time}];
   force=()=>g.updateRotationHazards(.05);
  }else{
   source=g.addUnit(2,'mortar',c.x+350,c.y,true);raw=60;
   g.launchMortar(source,c,{damage:raw});g.time=g.mortarShells[0].landAt;
   force=()=>g.updateMortars();
  }
  const full=u=>{
   const damage=kind==='mortar'?raw*multiplier('mortar',u.type):u===c?source.slotDamage*2.8:raw;
   return damage*g.defenseFactor(u,source);
  };
  force();
  near(c.maxHp-c.hp,full(c));
  near(tank.maxHp-tank.hp,full(tank)*(kind==='mortar'?.5:.4));
 }
});

test('a thrown shuriken passes the front troop and reaches the captain, with harmless clones',()=>{
 for(const clone of [false,true]){
  const g=scene(),c=g.commander(0),troop=soldier(g),ninja=g.addUnit(2,'assassin',1200,6000,true);
  g.lineClear=()=>true;
  Object.assign(c,{x:1500,y:6000});Object.assign(troop,{x:1375,y:6000});ninja.assassinClone=clone;
  const star={source:ninja,x:1200,y:6000,angle:0,left:405,damage:60,launchAt:g.time};
  g.roomCampaign.assassinStars=[star];
  for(let i=0;i<30&&g.roomCampaign.assassinStars.length;i++){g.time+=.05;g.updateAssassinStars(.05);}
  near(troop.maxHp-troop.hp,clone?0:60*g.defenseFactor(troop,ninja)*.4);
  near(c.maxHp-c.hp,clone?0:60*g.defenseFactor(c,ninja));
  assert.equal(star.grazedIds.filter(id=>id===troop.id).length,1);
  if(clone)assert.equal(c.basicHitUntil,undefined);
 }
});

test('a proxy is selected at random, refunds gear, and guards the recovered captain for 0.8 seconds',()=>{
 const game=scene(),captain=game.commander(0),one=soldier(game),two=soldier(game,'tank');
 const enemy=game.addUnit(2,'ant',captain.x+35,captain.y,true),cash=game.cash[0];
 game.random=()=>.9;
 game.damage(captain,1e6,enemy);
 assert.equal(one.hp,one.maxHp);assert.equal(two.hp,0);near(captain.hp,captain.maxHp*.35);
 assert.equal(game.cash[0]-cash,Math.floor(TYPES.tank.cost*.25));
 assert.equal(game.retreated,0);assert.equal(game.losses[0],1);
 assert.ok(enemy.toyKnockback);assert.ok(game.effects.some(e=>e.kind==='squadSacrifice'));
 const copy=unpack(scene(),JSON.parse(JSON.stringify(pack(game)))),leader=copy.commander(0);
 near(leader.reviveProtectionUntil-copy.time,.8);
 copy.time=leader.reviveProtectionUntil-.001;copy.damage(leader,1e6,ant);near(leader.hp,leader.maxHp*.35);
 copy.time=leader.reviveProtectionUntil;copy.damage(leader,1e6,ant);assert.equal(copy.losses[0],2);
 copy.time=leader.reviveProtectionUntil;copy.damage(leader,1e6,ant);assert.equal(copy.result,'lose');
 assert.equal(leader.deadUntil,0);
});

test('a captain keeps sacrificing without a limit until the last troop is lost',()=>{
 const game=scene(),captain=game.commander(0);
 for(let i=0;i<5;i++)soldier(game);
 for(let i=1;i<=5;i++){
  game.damage(captain,1e6,ant);
  near(captain.hp,captain.maxHp*.35);
  assert.equal(game.losses[0],i);
  assert.equal(game.phase,'playing');
  game.time+=.81;
 }
 game.damage(captain,1e6,ant);
 assert.equal(game.result,'lose');
});

test('other normal campaigns keep their original damage reductions and sacrifice recovery',()=>{
 const game=new FrontGame({},undefined,{map:'livingroom-star'}),captain=game.commander(0);
 const rifle=soldier(game),tank=soldier(game,'tank'),source={team:2,type:'kraken',boss:true};
 game.phase='playing';
 game.damage(rifle,40,source);
 near(rifle.maxHp-rifle.hp,40*game.defenseFactor(rifle,source)*.1);
 game.damage(tank,40,{team:2,type:'rifle'});
 near(tank.maxHp-tank.hp,40*game.defenseFactor(tank,{team:2,type:'rifle'})*.2);
 game.damage(captain,1e6,ant);
 near(captain.hp,captain.maxHp*.55);
 near(captain.reviveProtectionUntil-game.time,1.5);
});

test('both sacrifice and direct death demote ranked squads one step; golden troops are lost',()=>{
 const game=scene(),captain=game.commander(0),three=soldier(game,'guntruck',3);
 game.damage(captain,1e6,ant);
 const two=game.units.find(u=>u.id===three.recoveredAs);
 assert.equal(two.star,2);assert.equal(two.type,three.type);assert.equal(two.hp,two.maxHp);
 game.damage(two,1e6,ant);
 const one=game.units.find(u=>u.id===two.recoveredAs);
 assert.equal(one.star,1);assert.equal(one.type,three.type);
 const golden=soldier(game,'tank',3);golden.goldenSummon=true;game.damage(golden,1e6,ant);
 assert.equal(golden.hp,0);assert.equal(golden.recoveredAs,undefined);
 const direct=soldier(game,'sniper',3);game.damage(direct,1e6,ant);
 assert.equal(game.units.find(u=>u.id===direct.recoveredAs).star,2);
});

test('co-op sacrifice stays with the target owner and a captain without a proxy uses co-op revival',()=>{
 const game=scene({coop:true}),green=game.commander(0),greenTank=soldier(game,'tank');
 const [blue,blueRifle]=game.withOwner(1,()=>[game.commander(0),soldier(game)]);
 game.damage(blue,1e6,ant);
 assert.equal(blueRifle.hp,0);assert.equal(greenTank.hp,greenTank.maxHp);
 near(blue.hp,blue.maxHp*.55);assert.equal(green.hp,green.maxHp);assert.equal(game.losses[0],0);
 game.time+=1.51;game.damage(blue,1e6,ant);
 assert.equal(blue.hp,0);assert.equal(blue.deadUntil,game.time+5);assert.equal(game.phase,'playing');
 assert.equal(game.withOwner(1,()=>game.retreated),1);
});

test('Kraken still launches a normal-mode troop in the air and knockback stops at the map edge',()=>{
 const game=scene(),unit=soldier(game,'tank'),captain=game.commander(0);
 game.spawnRoomAssaultBoss('kraken',null,2);const boss=game.activeBoss();
 Object.assign(unit,{x:game.bounds().width-46,y:3200});
 const hp=unit.hp;
 game.roomCampaign.rotation.hazards=[{kind:'geyser',source:boss,points:[{x:unit.x,y:unit.y}],at:game.time}];
 game.updateRotationHazards(.05);
 near(hp-unit.hp,boss.slotDamage*1.3*game.defenseFactor(unit,boss)*.4);
 near(unit.toyKnockback.until-game.time,1.2);
 assert.ok(unit.toyKnockback.popHeight>0);assert.equal(captain.toyKnockback,undefined);
 game.pushWithFoam(unit,0,130,.25);
 game.time+=.3;game.updateSupportKnockback(unit);
 assert.equal(unit.x,game.bounds().width-45);
 assert.ok(game.squadFollowSpeed(unit,captain,20)>=game.commanderMoveSpeed()*1.45);
});
