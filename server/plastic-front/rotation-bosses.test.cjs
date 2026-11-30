'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {FrontGame}=require('./public/engine.js'),{config,drawRotation}=require('./public/room-campaign.js');
require('./public/sword-boss.js');require('./public/two-star.js');
const {pack,unpack}=require('./public/autoplay.js');
function arena(stack=false){
 const game=new FrontGame({},undefined,{map:'livingroom-assault',captainStackHpMode:stack});
 const captain=game.commander(0);game.units=[captain];game.obstacles=[];game.structures=[];game.defenses=[];
 Object.assign(captain,{x:1500,y:3100});game.phase='playing';return game;
}
function spawn(g,type,preview=false){
 g.time=preview?420:480;g.spawnRoomAssaultBoss(type,null,2,preview);return g.activeBoss();
}
function prepareVeteran(g){
 g.level=40;Object.assign(g.abilities,{health:5,defense:5});
 for(const type of ['rifle','mortar','medic','sniper','tank','drone'])g.tech[0][type]=5;
 g.refreshCommanderHealth();
}
const copy=g=>unpack(new FrontGame(),JSON.parse(JSON.stringify(pack(g))));
const countClones=(g,b)=>g.units.filter(u=>u.ninjaOwner===b.id&&u.assassinClone&&u.hp>0).length;
test('assassination throws one smoke canister, locks its warning, and cuts at the warned point',()=>{
 const g=arena(),b=spawn(g,'ninjaAssassin'),c=g.commander(0),start=g.time;
 Object.assign(b,{ninjaTurn:2,ninjaNext:start});c.moveFace=0;
 const step=(age)=>{g.time=start+age;g.updateNinjaBoss(b,.05,g.stats(b));};
 const hp=c.hp;
 step(0);assert.equal(b.assassinAction.phase,'hide');assert.equal(g.visible(b),false);
 assert.equal(g.effects.filter(e=>e.kind==='ninjaSmokeBomb').length,1);
 step(.799);assert.equal(b.assassinAction.phase,'hide');assert.equal(c.hp,hp);
 step(.8);assert.equal(b.assassinAction.phase,'cross');
 const mark={...b.assassinAction.point},angle=Math.atan2(c.y-mark.y,c.x-mark.x);
 assert.equal(b.assassinAction.angle,angle);
 c.y+=200;
 step(1.349);assert.equal(g.effects.some(e=>e.kind==='ninjaCut'),false);
 step(1.351);const slash=g.effects.find(e=>e.kind==='ninjaCut');
 assert.equal(slash.x,mark.x);assert.equal(slash.y,mark.y);assert.equal(slash.angle,angle);
 assert.equal(b.face,angle);assert.equal(c.hp,hp);assert.equal(g.visible(b),true);
});
test('restored encounters retain their original damage while later solo boss slots use current power',()=>{
 const g=arena(),old=spawn(g,'kraken');
 old.slotDamage=80; // A checkpoint created before the late-game balance change.
 const restored=copy(g),active=restored.units.find(u=>u.id===old.id);
 restored.updateKraken(active,.05,restored.stats(active));
 assert.equal(restored.stats(active).damage,80);
 restored.time=600-1e-9; // The scheduled spawn tolerates simulation-clock roundoff.
 restored.spawnRoomAssaultBoss('ninjaAssassin',null,3);
 const ninja=restored.units.find(u=>u.rotationSlot===3&&!u.assassinClone);
 assert.equal(ninja.slotDamage,190*1.1*1.95);
 assert.ok(restored.units.filter(u=>u.assassinClone).every(u=>u.slotDamage===0));
});
test('test switch, relocatable slots, full rotation and saved draws',()=>{
 let state=12345;const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/2**32);
 const pools=config.rotation.pools,seen=new Set(),orders=new Set();
 for(let i=0;i<120;i++){
  const order=drawRotation(random);assert.equal(new Set(order).size,4);orders.add(order.slice(2).join('/'));
  assert.deepEqual(order.slice(2).sort(),['kraken','ninjaAssassin']);
  const early=drawRotation(random,true,[0,1]);assert.deepEqual(early.slice(0,2).sort(),['kraken','ninjaAssassin']);
  const full=drawRotation(random,false);assert.equal(new Set(full).size,4);
  full.forEach((type,j)=>assert.ok(pools[j>>1].includes(type)));seen.add(full.slice(2).join('/'));
 }
 assert.equal(seen.size,12);assert.equal(orders.size,2);
 const g=arena();assert.deepEqual(copy(g).roomCampaign.rotation.order,g.roomCampaign.rotation.order);
 assert.equal(g.bossState.nextAt,240);
});
for(const stack of [false,true]){
 test('the scheduled 10-minute boss and finale wait for earlier formal defeats only in normal solo, stack='+stack,()=>{
  const g=arena(stack),plan=g.roomCampaign.rotation,player=g.commander(0);
  plan.cursor=2;
  plan.order[2]='kraken';
  plan.order[3]='ninjaAssassin';
  const living=()=>g.units.filter(u=>u.hp>0&&g.isFormalRoomBoss(u)).map(u=>u.type);
  g.time=480;g.updateRoomBosses();
  assert.deepEqual(living(),['kraken']);assert.equal(plan.cursor,3);
  const kraken=g.activeBoss();
  g.time=600;g.updateRoomBosses();
  assert.deepEqual(living(),stack?['kraken','ninjaAssassin']:['kraken']);assert.equal(plan.cursor,stack?4:3);
  g.time=720;g.updateRoomBosses();
  assert.deepEqual(living(),stack?['kraken','ninjaAssassin','swordEmpress']:['kraken']);
  assert.equal(g.finalBattle.spawned,stack);
  if(stack)return;

  g.damage(kraken,1e8,player);
  g.updateRoomBosses();
  assert.deepEqual(living(),['ninjaAssassin']);assert.equal(plan.cursor,4);
  g.updateRoomBosses();assert.equal(g.finalBattle.spawned,false);
  const ninja=g.activeBoss();
  while(ninja.hp>0){g.damage(ninja,1e8,player);g.time+=.36;}
  g.updateRoomBosses();
  assert.deepEqual(living(),['swordEmpress']);assert.equal(g.finalBattle.spawned,true);
  for(const blade of g.trialBoss.swords.blades)blade.mode='attack';
  g.damage(g.trialBoss,1e8,player);
  assert.equal(g.result,'win');
 });
}
for(const stack of [false,true]){
 test('four previews, four formal slots, one star and one 12-minute finale, stack='+stack,()=>{
  const g=arena(stack),plan=g.roomCampaign.rotation,player=g.commander(0);
  const slotHP=[4400,9360,18240,29760],hpScale=[1.2,1.2,1.3,1.3];
  const formalPower=stack?[48,64,80,100]:[48,64,160,190];
  const previewPower=stack?[48,64,80,100]:[48,64,80,190];
  for(const [i,slot] of config.rotation.slots.entries()){
   for(const mini of [true,false]){
    g.time=slot.at-(mini?60:0);g.updateRoomMission(0);g.updateRoomBosses();
    const b=g.activeBoss();assert.equal(b.type,plan.order[i]);assert.equal(!!b.miniBoss,mini);
    const scale=mini?.3:1,trait=config.rotation.traits[b.type];
    const [hp,damage]=stack||g.time<480?[1,1]:g.time<600?[1.75,1.60]:[2.30,1.95];
    assert.equal(b.maxHp*(b.ninjaLives||1),Math.round(slotHP[i]*trait[0]*(mini?.3:hpScale[i])*hp));
    assert.equal(g.stats(b).damage,(mini?previewPower:formalPower)[i]*trait[1]*scale*damage);
    while(b.hp>0){g.damage(b,1e8,player);g.time+=.36;}
   }
  }
  assert.equal(g.pickups.filter(p=>p.destinyStar).length,1);
  g.time=719.99;g.updateRoomBosses();assert.equal(g.finalBattle.spawned,false);
  g.time=720;g.updateRoomBosses();g.updateRoomBosses();assert.equal(g.trialBoss.maxHp,stack?375000:500000);
  assert.equal(g.units.filter(u=>u.finalBoss).length,1);
  for(const blade of g.trialBoss.swords.blades)blade.mode='attack';
  g.damage(g.trialBoss,1e8,player);assert.equal(g.result,'win');
 });
 test('all four clone hit paths are smoke-only even with a shield, stack='+stack,()=>{
  const g=arena(stack),b=spawn(g,'ninjaAssassin'),clone=g.units.find(u=>u.assassinClone),c=g.commander(0);
  c.droneShield={hp:65,maxHp:65,until:g.time+20};
  const hp=c.hp,cash=g.cash[0],effects=()=>g.effects.filter(e=>e.kind==='assassinPuff').length;
  for(const kind of ['star','windmill','dash','cross']){
   Object.assign(clone,{x:c.x-8,y:c.y,assassinHiddenUntil:0});
   const before=effects();
   if(kind==='star'||kind==='windmill'){
    g.roomCampaign.rotation.hazards=[{kind,source:clone,angle:0,x:clone.x,y:c.y,left:420,stage:'out',hit:[]}];
    g.updateRotationHazards(.05);
   }else{
    clone.assassinAction={phase:kind,until:g.time,angle:0,left:30,length:30,hit:[],point:{x:c.x,y:c.y}};
    g.updateNinjaBoss(clone,.05,g.stats(clone));
   }
   assert.ok(effects()>before);assert.equal(c.hp,hp);assert.equal(c.droneShield.hp,65);
   assert.equal(c.stackGuardUntil,undefined);assert.equal(c.hitReaction,undefined);assert.equal(g.impactPulse,undefined);
  }
  g.damage(clone,1e8,c);assert.equal(countClones(g,b),2);assert.equal(g.cash[0],cash);
  assert.equal(g.kills,0);assert.equal(g.experienceDrops.length,0);
  const when=b.ninjaRespawn[clone.ninjaIndex];assert.ok(when-g.time>=2.5&&when-g.time<=3);
  g.time=when+.001;g.updateNinjaBoss(b,.05,g.stats(b));assert.equal(countClones(g,b),3);
 });
 test('wet lanes, dry gaps, knockback and airborne immunity rules, stack='+stack,()=>{
  const g=arena(stack),c=g.commander(0),b=spawn(g,'kraken'),troop=g.addUnit(0,'tank',c.x,c.y);
  prepareVeteran(g);
  const h={kind:'tide',source:b,horizontal:true,direction:0,sign:1,length:3000,start:g.time,front:c.x-10,hit:[],offset:c.y-230};
  g.roomCampaign.rotation.hazards=[h];const before=troop.hp;
  g.time+=.05;g.updateRotationHazards(.05);assert.equal(troop.hp,before);assert.ok(!c.toyKnockback);
  h.offset=c.y-85;h.front=c.x-10;g.updateRotationHazards(.05);assert.ok(c.toyKnockback.dx>0);
  if(stack){assert.equal(troop.toyKnockback,undefined);assert.ok(troop.hp<before);}else assert.ok(troop.toyKnockback.dx>0);
  g.time+=2;g.roomCampaign.rotation.hazards=[{kind:'geyser',source:b,points:[{x:c.x,y:c.y}],start:g.time,at:g.time+1}];
  delete c.toyKnockback;g.time+=.99;g.updateRotationHazards(.05);assert.ok(!c.toyKnockback);
  g.time+=.02;g.updateRotationHazards(.05);assert.ok(Math.abs(c.toyKnockback.until-g.time-1.2)<1e-8);
  const x=c.x;g.move(c,100,0,.1,175);assert.equal(c.x,x);
 });
}
test('Kraken recovers one percent once per water cast that hits, including after restoring an active tide',()=>{
 for(const kind of ['tide','foam','geyser']){
  let g=arena(),b=spawn(g,'kraken');const c=g.commander(0),troop=g.addUnit(0,'tank',c.x,c.y);
  assert.equal(b.maxHp,159760);
  b.hp=b.maxHp*.5;const before=b.hp,heal=Math.round(b.maxHp*.01);
  const tide={kind,source:b,horizontal:true,direction:0,sign:1,length:3000,front:c.x-10,start:g.time,hit:[],offset:c.y-60};
  const point={kind,source:b,x:c.x,y:c.y,points:[{x:c.x,y:c.y},{x:c.x+2,y:c.y}],at:g.time};
  const h=kind==='tide'?tide:point;
  const cast=()=>{g.roomCampaign.rotation.hazards=[h];g.updateRotationHazards(.01);};
  Object.assign(c,{y:c.y+495});troop.y=c.y;cast();assert.equal(b.hp,before);
  c.y-=495;troop.y=c.y;cast();assert.equal(b.hp,before+heal);
  assert.equal(g.effects.filter(e=>e.kind==='heal'&&e.target===b).length,1);
  if(kind==='tide'){
   g=copy(g);b=g.activeBoss();const restored=g.roomCampaign.rotation.hazards[0];
   assert.equal(restored.recovered,true);restored.hit=[];
   g.updateRotationHazards(.01);assert.equal(b.hp,before+heal);
  }
 }
});
test('new Kraken and ninja health is set by spawn time, with no refill on restore',()=>{
 for(const [type,health,previewHealth] of [['kraken',[159760,342582],[21067,60152]],['ninjaAssassin',[59132,126800],[7798,22264]]]){
  for(const [i,total] of health.entries())for(const preview of [false,true]){
   const g=arena();g.time=config.rotation.slots[i+2].at-(preview?60:0);
   g.spawnRoomAssaultBoss(type,null,i+2,preview);
   const boss=g.activeBoss(),lives=boss.ninjaLives||1;
   assert.equal(lives,type==='kraken'?1:4);
   assert.equal(boss.maxHp*lives,preview?previewHealth[i]:total);
   const oldTotal=config.rotation.slots[i+2].hp*(type==='kraken'?2.75:.95);
   boss.slotHp=boss.maxHp=Math.round(oldTotal*(preview?.3:1))/lives;boss.hp=boss.maxHp*.4;
   if(type==='ninjaAssassin')boss.ninjaLives=2;
   const restored=copy(g),active=restored.activeBoss();
   if(type==='kraken')restored.updateKraken(active,0,restored.stats(active));else restored.updateNinjaBoss(active,0,restored.stats(active));
   assert.equal(active.hp,boss.hp);assert.equal(active.maxHp,boss.maxHp);assert.equal(active.ninjaLives,boss.ninjaLives);
  }
 }
});
test('ninja drops a log per phase, keeps stagger across checkpoint and retires illusions without rewards',()=>{
 let g=arena(),b=spawn(g,'ninjaAssassin'),clones=g.units.filter(u=>u.assassinClone);
 assert.equal(clones.length,3);let prev=b.ninjaNext;
 for(const v of clones){assert.ok(v.ninjaNext-prev>=.9&&v.ninjaNext-prev<=1.2);prev=v.ninjaNext;}
 for(let life=3;life>=1;life--){
  g.damage(b,1e8,g.commander(0));assert.equal(b.ninjaLives,life);assert.equal(b.hp,b.maxHp);
  assert.equal(countClones(g,b),life-1);assert.equal(g.kills,0);
  g.damage(b,1e8,g.commander(0));assert.equal(b.ninjaLives,life);
  assert.ok(g.effects.some(e=>e.kind==='substitutionLog'&&e.max===2));
  g=copy(g);b=g.activeBoss();g.time+=.36;g.updateNinjaBoss(b,.05,g.stats(b));
 }
 g.damage(b,1e8,g.commander(0));assert.equal(g.kills,1);assert.equal(g.bossState.killed,1);
});
test('six-way shuriken have a separate half-second tell after each dash',()=>{
 for(const lives of [4,1]){
  let g=arena(),b=spawn(g,'ninjaAssassin');b.ninjaLives=lives;
  b.assassinAction={phase:'dash',until:g.time,length:1,left:1,angle:0,hit:[]};
  g.updateNinjaBoss(b,.05,g.stats(b));
  assert.equal(b.assassinAction.phase,'burst');assert.equal(b.assassinAction.until-g.time,.5);
  g=copy(g);b=g.activeBoss();const until=b.assassinAction.until,position=[b.x,b.y];
  g.time=until-.001;g.updateNinjaBoss(b,.05,g.stats(b));
  assert.equal(g.roomCampaign.rotation.hazards?.length??0,0);assert.deepEqual([b.x,b.y],position);
  g.time=until;g.updateNinjaBoss(b,.05,g.stats(b));
  const blades=g.roomCampaign.rotation.hazards.filter(h=>h.kind==='star');
  assert.equal(blades.length,6);assert.equal(b.assassinAction,null);
  for(let i=0;i<6;i++)assert.ok(Math.abs(blades[i].angle-i*Math.PI/3)<1e-8);
 }
});
test('7 minute preview can time out and the third formal slot still awards exactly one star',()=>{
 const g=arena(),plan=g.roomCampaign.rotation;plan.cursor=2;plan.order[2]='kraken';
 g.time=420;g.updateRoomBosses();const mini=g.activeBoss();
 g.time=480;g.updateRoomBosses();assert.equal(mini.hp,0);assert.equal(g.kills,0);assert.equal(g.pickups.filter(p=>p.destinyStar).length,0);
 g.damage(g.activeBoss(),1e8,g.commander(0));assert.equal(g.pickups.filter(p=>p.destinyStar).length,1);
});
test('Kraken opens from the north, then covers all four edges across a checkpoint',()=>{
 let g=arena(),b=spawn(g,'kraken');
 prepareVeteran(g);
 const directions=[];
 for(let cast=0;cast<5;cast++){
  if(cast===2){g=copy(g);b=g.activeBoss();}
  g.commander(0).hp=g.commander(0).maxHp;
  g.updateKraken(b,.05,g.stats(b));
  g.time=b.krakenClock.water;g.updateKraken(b,.05,g.stats(b)); // water bombs
  g.time=b.krakenClock.water;g.updateKraken(b,.05,g.stats(b));
  const wave=g.roomCampaign.rotation.hazards.find(h=>h.kind==='tide');
  assert.ok(wave,'expected a tide on cast '+cast);
  directions.push(wave.direction);
  const view=g.viewport??{width:1200,height:860},captain=g.commander(0);
  const span=wave.horizontal?view.width:view.height,center=wave.horizontal?captain.x:captain.y-.16*span;
  const viewCenter=Math.max(span/2,Math.min(wave.length-span/2,center));
  const viewEdge=viewCenter-wave.sign*span/2,crestAt=wave.breakAt-wave.sign*(wave.profile[3].distance-wave.profile[2].distance);
  assert.ok(Math.abs((crestAt-viewEdge)*wave.sign/span-.15)<1e-8);
  if(cast===0){assert.equal(wave.horizontal,false);assert.equal(wave.sign,1);}
  assert.equal(wave.front,viewEdge);assert.equal(wave.origin,viewEdge);
  assert.ok(Math.abs(wave.end-(viewEdge+wave.sign*span))<1e-8);assert.equal(wave.start-wave.warnAt,1.5);
  const along=wave.horizontal?'x':'y',across=wave.horizontal?'y':'x';
  captain[along]=wave.origin;captain[across]=wave.offset+2*310+75;
  const gap=g.addUnit(0,'tank',captain.x,captain.y);gap[across]=wave.offset+2*310+250;
  g.roomCampaign.rotation.hazards=[wave];const hp=captain.hp;
  g.time=wave.start-.001;g.updateRotationHazards(.05);assert.equal(captain.hp,hp);assert.equal(wave.front,wave.origin);
  g.time=wave.start;g.updateRotationHazards(.001);assert.ok(captain.hp<hp);assert.equal(gap.hp,gap.maxHp);
  assert.ok((wave.horizontal?captain.toyKnockback.dx:captain.toyKnockback.dy)*wave.sign>0);
  g.time+=.025;g.updateRotationHazards(.025);assert.ok((wave.front-wave.origin)*wave.sign>0);
  wave.front=wave.end;g.time+=.1;g.updateRotationHazards(.1);
 }
 assert.equal(directions[0],1);assert.equal(directions[2],3);assert.equal(directions[4],1);
 assert.deepEqual(directions.slice(0,4).sort(),[0,1,2,3]);
});
test('kraken rage chains from a different edge, casts five bombs and accelerates shield and foam',()=>{
 const g=arena(),b=spawn(g,'kraken'),c=g.commander(0);Object.assign(b,{x:c.x+60,y:c.y});
 b.hp=b.maxHp/2;g.updateKraken(b,.05,g.stats(b));g.time+=2.5;g.updateKraken(b,.05,g.stats(b));
 assert.ok(b.bubbleShield.hp>0);assert.equal(b.krakenClock.shield-g.time,8);assert.equal(b.krakenClock.foam-g.time,4);
 assert.equal(g.roomCampaign.rotation.hazards.find(h=>h.kind==='geyser').points.length,5);
 g.time=b.krakenClock.water;g.updateKraken(b,.05,g.stats(b));
 const wave=g.roomCampaign.rotation.hazards.find(h=>h.kind==='tide');assert.ok(wave.again);
 wave.front=wave.end;g.time=wave.start+.1;g.updateRotationHazards(.1);
 const next=g.roomCampaign.rotation.hazards.find(h=>h.kind==='tide');assert.notEqual(next.horizontal,wave.horizontal);assert.equal(next.again,false);assert.equal(next.warnAt,g.time);assert.equal(next.start-g.time,1.5);
});
test('the swell crests 15% into the locked view, then a low wash sweeps across the captain once',()=>{
 const g=arena(),b=spawn(g,'kraken'),c=g.commander(0),water=globalThis.FrontTideRules;
 prepareVeteran(g);
 c.y=520;g.viewport={width:1200,height:800};g.camera={x:c.x,y:500};g.updateKraken(b,.05,g.stats(b));
 for(let i=0;i<2;i++){g.time=b.krakenClock.water;g.updateKraken(b,.05,g.stats(b));}
 const plan=g.roomCampaign.rotation,h=plan.hazards.find(v=>v.kind==='tide');
 plan.hazards=[h];const station=c.y;
 assert.equal(h.start-g.time,1.5);
 const lockedBreak=h.breakAt,crest=h.breakAt-(h.profile[3].distance-h.profile[2].distance);
 assert.ok(Math.abs(crest-220)<1e-8);
 c.y+=90;g.camera.y+=90;g.updateKraken(b,.02,g.stats(b));
 assert.equal(h.breakAt,lockedBreak);
 c.y=station;h.offset=c.x-50;
 const saved=copy(g),savedTide=saved.roomCampaign.rotation.hazards.find(v=>v.kind==='tide');
 const tick=(game,end,step)=>{
  while(game.time<end-1e-9){const dt=Math.min(step,end-game.time);game.time+=dt;game.updateRotationHazards(dt);}
 };
 const start=h.start;tick(g,start,.073);assert.equal(h.front,100);
 // Track all phases at native speed and capture the first instant of contact.
 const hp=c.hp;let riseAt,crestAt,breakAt,hitAt,hitHp;
 for(let i=1;i<=440;i++){
  tick(g,start+i/180,1/180);
  const pose=water.motion(h);
  if(riseAt===undefined&&pose.rise>0)riseAt=g.time;
  if(crestAt===undefined&&pose.fall>0){crestAt=g.time;assert.ok(pose.height>.998);assert.ok(Math.abs(h.front-crest)<2);}
  if(breakAt===undefined&&pose.fall>=1){breakAt=g.time;assert.ok(h.front+water.width<station);}
  if(hitAt===undefined&&c.hp<hp){
   hitAt=g.time;hitHp=c.hp;
   assert.ok(pose.fall===1&&pose.impact<.001&&pose.height===0);
   assert.ok(Math.abs(h.front+water.width-station)<4);
   assert.ok(c.toyKnockback.dy>0);
  }
 }
 assert.ok(Math.abs((crestAt-riseAt)-.58)<.012);
 assert.ok(Math.abs((breakAt-crestAt)-.24)<.012);
 assert.equal(c.hp,hitHp);assert.deepEqual(h.hit,[c.id]);
 assert.equal(water.motion(h).wash,1);
 tick(saved,g.time,.173);
 assert.equal(savedTide.breakAt,h.breakAt);
 assert.ok(Math.abs(savedTide.front-h.front)<1e-6);
 assert.deepEqual(savedTide.hit,h.hit);
});
test('boomerang pauses for 1.3 seconds, turns to its moving owner and can hit again on return',()=>{
 const g=arena(),b=spawn(g,'ninjaAssassin'),c=g.commander(0);Object.assign(b,{x:c.x-120,y:c.y});
 c.hp=c.maxHp=2000;
 const h={kind:'windmill',source:b,x:c.x-8,y:c.y,angle:0,stage:'out',left:50,hit:[]};
 g.roomCampaign.rotation.hazards=[h];g.updateRotationHazards(.15);assert.equal(h.stage,'hold');assert.ok(h.hit.includes(c.id));
 const hp=c.hp,end=h.x;g.time+=1.29;g.updateRotationHazards(.05);assert.equal(h.x,end);
 b.x-=35;g.time+=.02;g.updateRotationHazards(.12);assert.equal(h.stage,'back');assert.ok(h.x<end&&c.hp<hp);
});

function measurePatternHit(type,kind,{slot=3,preview=false,stack=false,coop=false,shield=false,dry=false}={}){
 const g=arena(stack),c=g.commander(0);
 g.time=config.rotation.slots[slot].at-(preview?60:0);
 prepareVeteran(g);
 if(coop){g.coop=true;c.coopOwner=0;}
 g.spawnRoomAssaultBoss(type,null,slot,preview);
 const b=g.activeBoss();
 if(shield){
  const drone=g.addUnit(0,'drone',c.x+40,c.y);
  g.updateSupportDrone(drone,c,.016,g.stats(drone),[]);
  assert.ok(Math.abs(c.droneShield.hp-340.2432)<1e-8);
 }
 const hp=c.hp,shieldHp=c.droneShield?.hp??0,defenseFactor=g.defenseFactor(c,b);
 Object.assign(b,{x:c.x-18,y:c.y});
 if(kind==='dash'||kind==='cross'){
  b.assassinAction={phase:kind,until:g.time,angle:0,left:30,hit:[],point:{x:c.x,y:c.y}};
  g.updateNinjaBoss(b,.05,g.stats(b));
 }else{
  const h={kind,source:b,x:b.x,y:b.y,stage:'out',angle:0,left:90,hit:[],at:g.time,
   points:[{x:c.x,y:c.y}],horizontal:true,sign:1,direction:0,length:3000,
   front:c.x-10,start:g.time-.05,offset:c.y-(dry?250:85)};
  g.roomCampaign.rotation.hazards=[h];g.updateRotationHazards(.05);
 }
 return {loss:hp-c.hp,shieldHp,damage:b.slotDamage*defenseFactor,maxHp:c.maxHp,defenseFactor,knockback:c.toyKnockback};
}

test('late solo bosses use the stronger pattern damage against the captain',()=>{
 for(const [type,kind,scale] of [
  ['ninjaAssassin','windmill',2.2],['ninjaAssassin','star',1.05],['ninjaAssassin','dash',3],
  ['kraken','foam',.9],['kraken','geyser',2.8]
 ])for(const slot of [2,3]){
  const {loss,damage}=measurePatternHit(type,kind,{slot});
  assert.ok(Math.abs(loss-damage*scale)<1e-8,`${type} ${kind} at slot ${slot+1}: ${loss}`);
 }
});

test('ambush and the first tide deal their solo captain health share before shield absorption',()=>{
 for(const [type,kind] of [['ninjaAssassin','cross'],['kraken','tide']]){
  for(const [slot,base] of [[2,.35],[3,.45]])for(const shield of [false,true]){
   const {loss,maxHp,shieldHp,defenseFactor}=measurePatternHit(type,kind,{slot,shield});
   assert.equal(defenseFactor,100/149);
   const expected=maxHp*(base+.05*defenseFactor)-shieldHp;
   assert.ok(Math.abs(loss-expected)<1e-8,`${type} at slot ${slot+1}: ${loss} != ${expected}`);
  }
 }
 const gap=measurePatternHit('kraken','tide',{dry:true,shield:true});
 assert.equal(gap.loss,0);assert.equal(gap.knockback,undefined);
});

test('an actual enraged follow-up keeps the smaller hit across a checkpoint, and an ordinary tide hits like an opener',()=>{
 const checkTide=(game,wave,base)=>{
  const captain=game.commander(0),hp=captain.hp;
  const expected=captain.maxHp*(base+.05*game.defenseFactor(captain,wave.source));
  captain[wave.horizontal?'x':'y']=wave.origin;
  captain[wave.horizontal?'y':'x']=wave.offset+2*310+75;
  game.time=wave.start+.01;
  game.updateRotationHazards(.01);
  assert.deepEqual(wave.hit,[captain.id]);
  assert.ok(Math.abs(hp-captain.hp-expected)<1e-8);
 };
 for(const [slot,base] of [[2,.35],[3,.45]])for(const enraged of [false,true]){
  const g=arena();g.time=config.rotation.slots[slot].at;
  g.spawnRoomAssaultBoss('kraken',null,slot);
  const b=g.activeBoss();prepareVeteran(g);
  if(enraged)b.hp=b.maxHp/2;
  b.krakenClock={shield:g.time+20,foam:g.time+20,water:g.time,move:1};
  g.updateKraken(b,.05,g.stats(b));
  const first=g.roomCampaign.rotation.hazards.find(h=>h.kind==='tide');
  checkTide(g,first,base);
  first.front=first.end;g.time+=.1;g.updateRotationHazards(.1);
  const restored=copy(g),plan=restored.roomCampaign.rotation;
  const next=plan.hazards.find(h=>h.kind==='tide');
  if(enraged){
   assert.ok(next);
   checkTide(restored,next,.25);
  }else{
   assert.equal(next,undefined);
   const boss=restored.activeBoss();
   restored.time=boss.krakenClock.water;restored.updateKraken(boss,.05,restored.stats(boss));
   plan.hazards=[];
   restored.time=boss.krakenClock.water;restored.updateKraken(boss,.05,restored.stats(boss));
   checkTide(restored,plan.hazards.find(h=>h.kind==='tide'),base);
  }
 }
});

test('preview, early and co-op encounters and stacked commanders retain previous pattern damage',()=>{
 for(const [type,kind,scale] of [['ninjaAssassin','cross',1.65],['kraken','tide',1.5]]){
  for(const options of [{preview:true},{slot:0},{coop:true},{stack:true}]){
   const {loss,damage}=measurePatternHit(type,kind,options);
   const expected=damage*scale*(options.stack?2.6:1);
   assert.ok(Math.abs(loss-expected)<1e-8,`${type} ${JSON.stringify(options)}: ${loss}`);
  }
 }
});

test('each heavy pattern carries through one extra stack line and spares the third',()=>{
 for(const kind of ['tide','geyser','cross']){
  const g=arena(true),c=g.commander(0),b=spawn(g,kind==='cross'?'ninjaAssassin':'kraken');
  const troops=['rifle','machinegun','sniper'].map(type=>g.addUnit(0,type,c.x+64,c.y));
  for(const t of troops)t.hp=1;
  if(kind==='cross'){
   b.assassinAction={phase:'cross',point:{x:c.x,y:c.y},angle:0,until:g.time};
   g.updateNinjaBoss(b,.05,g.stats(b));
  }else{
   g.roomCampaign.rotation.hazards=kind==='geyser'?[{kind,source:b,points:[{x:c.x,y:c.y}],at:g.time}]:
    [{kind,source:b,horizontal:true,sign:1,length:3000,direction:0,offset:c.y-60,front:c.x-3,start:g.time-.1,hit:[]}];
   g.updateRotationHazards(.05);
  }
  assert.equal(troops.filter(t=>t.hp===0).length,2);
  assert.ok(c.stackGuardUntil>g.time);assert.equal(c.hp,c.maxHp);
 }
});
