'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {FrontGame,TYPES}=require('./public/engine.js');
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

test('separate health bars receive full melee, 20 percent ranged and 10 percent pattern damage with normal armor',()=>{
 const game=scene(),captain=game.commander(0),unit=soldier(game,'tank');
 for(const [source,fraction] of [[ant,1],[{team:2,type:'rifle'},.2],[{team:2,type:'sniper'},.2],
  [{team:2,type:'acidBeetle'},.2],[{team:2,type:'blizzardMage'},.2],[{team:2,type:'bombBug'},.1],[{team:2,type:'kraken',boss:true},.1]]){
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
 assert.ok(unit.hp<before);assert.ok(game.shots.some(shot=>shot.source===rifle&&shot.target===captain));
 assert.equal(sniper.sniperAim.target,captain);
 near(sniper.sniperAim.lockAt-game.time,.3);
 near(sniper.sniperAim.fireAt-sniper.sniperAim.lockAt,1);
});

test('a proxy is selected at random, refunds gear, and guards the recovered captain for 1.5 seconds',()=>{
 const game=scene(),captain=game.commander(0),one=soldier(game),two=soldier(game,'tank');
 const enemy=game.addUnit(2,'ant',captain.x+35,captain.y,true),cash=game.cash[0];
 game.random=()=>.9;
 game.damage(captain,1e6,enemy);
 assert.equal(one.hp,one.maxHp);assert.equal(two.hp,0);near(captain.hp,captain.maxHp*.55);
 assert.equal(game.cash[0]-cash,Math.floor(TYPES.tank.cost*.25));
 assert.equal(game.retreated,0);assert.equal(game.losses[0],1);
 assert.ok(enemy.toyKnockback);assert.ok(game.effects.some(e=>e.kind==='squadSacrifice'));
 const copy=unpack(scene(),JSON.parse(JSON.stringify(pack(game)))),leader=copy.commander(0);
 copy.time+=1.49;copy.damage(leader,1e6,ant);near(leader.hp,leader.maxHp*.55);
 copy.time+=.02;copy.damage(leader,1e6,ant);assert.equal(copy.losses[0],2);
 copy.time+=1.51;copy.damage(leader,1e6,ant);assert.equal(copy.result,'lose');
 assert.equal(leader.deadUntil,0);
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
 assert.ok(unit.hp<hp&&unit.hp>hp*.8);
 near(unit.toyKnockback.until-game.time,1.2);
 assert.ok(unit.toyKnockback.popHeight>0);assert.equal(captain.toyKnockback,undefined);
 game.pushWithFoam(unit,0,130,.25);
 game.time+=.3;game.updateSupportKnockback(unit);
 assert.equal(unit.x,game.bounds().width-45);
 assert.ok(game.squadFollowSpeed(unit,captain,20)>=game.commanderMoveSpeed()*1.45);
});
