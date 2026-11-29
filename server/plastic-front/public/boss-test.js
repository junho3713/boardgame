/* Trial UI uses the existing engine's squad orders and combat. No normal storage writes. */
(()=>{'use strict';const $=id=>document.getElementById(id),SB=FrontSwordBoss,canvas=$('battle'),ctx=canvas.getContext('2d'),models=new FrontModels(),view=new FrontSwordBossView(),fx=new FrontEffects({weaponPoint:e=>models.weaponPoint(e)}),roster=FrontRoster,keys={};let game,lastSettings=null,scale=1,camera={x:1500,y:1210},width=1,height=1,last=0,acc=0,joy={x:0,y:0},bannerUntil=0,renderAt=0,terrain=null;
// Trial display preferences are independent of normal profiles and run saves.
const display=FrontDisplay,displayKey='plastic-front-boss-display-v1';
let displayPrefs=(()=>{try{return display.clean(JSON.parse(localStorage.getItem(displayKey)));}catch{return{...display.defaults};}})(),displayResume=false,displayFocus=null;
// Identical projection to the normal living-room game, including its 100% baseline.
function manualScale(){return display.metrics(width,height,devicePixelRatio,displayPrefs,false).scale;}
function renderDisplay(){
 $('screenZoom').value=displayPrefs.zoom;$('screenZoomValue').textContent=displayPrefs.zoom+'%';$('screenResolution').value=displayPrefs.resolution;
 $('screenZoomOut').disabled=displayPrefs.zoom<=75;$('screenZoomIn').disabled=displayPrefs.zoom>=200;
 $('screenPixels').textContent=`전투 해상도 ${canvas.width} × ${canvas.height} · 화면 ${Math.round(width)} × ${Math.round(height)}`;
}
function changeDisplay(value){
 displayPrefs=display.clean({...displayPrefs,...value});
 try{localStorage.setItem(displayKey,JSON.stringify(displayPrefs));}catch{}resize();
}
function openScreen(){displayFocus=document.activeElement;displayResume=game?.phase==='playing';if(displayResume)pause();renderDisplay();$('screen').showModal();}
$('screenSettings').onclick=openScreen;$('setupScreen').onclick=openScreen;
$('closeScreen').onclick=$('screenDone').onclick=()=>$('screen').close();
$('screen').addEventListener('close',()=>{if(displayResume&&game?.phase==='paused'&&!$('setup').open&&!$('guide').open)pause();displayResume=false;displayFocus?.focus?.({preventScroll:true});});
$('screenZoom').oninput=e=>changeDisplay({zoom:e.target.value});
$('screenZoomOut').onclick=()=>changeDisplay({zoom:displayPrefs.zoom-5});$('screenZoomIn').onclick=()=>changeDisplay({zoom:displayPrefs.zoom+5});
$('screenResolution').onchange=e=>changeDisplay({resolution:e.target.value});
$('screenFit').onclick=()=>changeDisplay({zoom:100});
const balance={rifle:3,machinegun:2,rocket:1,tank:1,medic:2,sniper:2,mortar:1},siege={rifle:2,machinegun:2,rocket:2,medic:2,sniper:3,mortar:2};$('roster').innerHTML=roster.map(t=>`<label>${FrontTypes[t].name}<input type="number" data-unit="${t}" min="0" max="8" value="${balance[t]||0}"></label>`).join('');
function preset(p){document.querySelectorAll('[data-unit]').forEach(e=>e.value=p[e.dataset.unit]||0);}$('balanced').onclick=()=>preset(balance);$('siege').onclick=()=>preset(siege);
function notify(msg){$('banner').textContent=msg;$('banner').classList.add('show');bannerUntil=performance.now()+3300;}
function settings(){const val=(id,min,max,fallback)=>{const n=Number($(id).value);return Number.isFinite(n)?Math.max(min,Math.min(max,n)):fallback;};return{medicSkin:(()=>{try{return localStorage.getItem('plastic-front-medic-skin')==='rina'?'rina':'classic';}catch{return 'classic';}})(),commander:$('commander').value,rank:val('rank',1,5,3),evolved:$('evolved').value==='1',pattern:$('patternChoice').value,hp:val('bossHp',1000,1e6,64000),shieldHalfAngle:val('shieldAngle',30,90,90)*Math.PI/360,warnScale:val('warnScale',.5,3,1),gapScale:val('gapScale',.5,3,1),modes:$('modes').value,counts:Object.fromEntries([...document.querySelectorAll('[data-unit]')].map(e=>[e.dataset.unit,Math.max(0,Math.min(8,Math.floor(Number(e.value)||0)))]))};}
function eventHandlers(){return{toast:notify,end:({result})=>{notify(result==='win'?'보스 격파 · 연습 종료! 같은 편성으로 다시 도전할 수 있습니다.':'부대 지휘 종료 · 편성을 바꾸거나 재도전하세요.');updateHUD();}};}
async function start(s=settings()){lastSettings=JSON.parse(JSON.stringify(s));game=SB.create(s,eventHandlers());game.reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;for(const p of SB.PATTERNS)game.trialConfig[p].warn*=s.warnScale||1;game.trialConfig.modeWarning*=s.warnScale||1;game.trialConfig.interval*=s.gapScale||1;game.trialConfig.phase2Interval*=s.gapScale||1;for(const key of game.trialConfig.dodge.patterns){game.trialConfig[key].rest*=s.gapScale||1;game.trialConfig[key].phase2Rest*=s.gapScale||1;}const b=game.trialBoss;if(s.modes==='2'){b.swords.blades.forEach((p,i)=>p.mode=i%2?'attack':'defend');}if(s.modes==='phase2'){b.hp=b.maxHp*.5;game.checkSwordPhase(b);}fx.reset();buildTerrain();await models.prepare(game);game.start();practice.reset();camera={x:1500,y:1210};acc=0;joy={x:0,y:0};for(const k in keys)delete keys[k];$('setup').close();$('pause').textContent='일시정지';updateHUD();notify('보스전 시작 · 파란 실드가 없는 방향으로 우회하세요.');}
let trialStarting=false;async function startTrial(s){if(trialStarting)return;trialStarting=true;$('start').disabled=$('retry').disabled=true;try{await start(s);}finally{trialStarting=false;$('start').disabled=$('retry').disabled=false;}}
$('start').disabled=true;models.waitFor([models.ready,view.ready,FrontLivingRoom.ready,FrontPortal.ready]).then(()=>{$('start').disabled=false;fx.prepareCommanderMaterials();}).catch(()=>notify('이미지 로드 실패 · 새로고침해주세요.'));$('start').onclick=()=>startTrial();$('retry').onclick=()=>startTrial(lastSettings||settings());$('settings').onclick=()=>{if(game?.phase==='playing')pause();$('setup').showModal();};$('setup').addEventListener('close',()=>{if(game?.phase==='paused')notify('편성창을 닫았습니다. 계속하려면 재개를 누르세요.');});$('setup').showModal();
function pause(){if(!game)return;if(game.phase==='playing'){game.phase='paused';$('pause').textContent='재개';}else if(game.phase==='paused'){game.phase='playing';$('pause').textContent='일시정지';}game.input={x:0,y:0};joy={x:0,y:0};for(const k in keys)delete keys[k];}$('pause').onclick=pause;$('legend').onclick=()=>{if(game?.phase==='playing')pause();$('guide').showModal();};$('full').onclick=()=>{const p=$('battle').parentElement;if(!document.fullscreenElement)p.requestFullscreen?.().catch(()=>notify('이 브라우저에서 전체화면을 지원하지 않습니다.'));else document.exitFullscreen?.();};
$('phase2').onclick=()=>{if(!game||game.phase==='ended')return;const b=game.trialBoss;if(b.swords.phase===2){notify('이미2페이즈입니다.');return;}b.hp=b.maxHp*.5;game.checkSwordPhase(b);updateHUD();};$('ult').onclick=()=>{game?.useUltimate();updateHUD();};
$('save').onclick=()=>{if(!game||!['playing','paused'].includes(game.phase)){notify('진행 중인 연습만 저장할 수 있습니다.');return;}try{localStorage.setItem('plastic-front-sword-trial-v1',JSON.stringify({engine:FrontGameState.pack(game),settings:lastSettings}));notify('보스 연습만 저장했습니다.');}catch{notify('연습 저장 실패');}};$('load').onclick=()=>{try{const v=JSON.parse(localStorage.getItem('plastic-front-sword-trial-v1'));if(!v?.engine)throw Error();const g=FrontGameState.unpack(new FrontGame(),v.engine);if(g.mode!=='bosslab'||g.trialBoss?.swords?.blades?.length!==4)throw Error();Object.setPrototypeOf(g,SB.Trial.prototype);g.events=eventHandlers();g.upgradeTrialArena();for(const key of SB.PATTERNS)g.trialConfig[key].warn=SB.CONFIG[key].warn*(v.settings?.warnScale||1);for(const key of g.trialConfig.dodge.patterns){g.trialConfig[key].rest*=v.settings?.gapScale||1;g.trialConfig[key].phase2Rest*=v.settings?.gapScale||1;}game=g;game.phase='paused';lastSettings=v.settings;$('pause').textContent='재개';fx.reset();buildTerrain();updateHUD();notify('연습 복원 · 재개를 누르세요.');}catch{notify('유효한 보스 연습 저장이 없습니다.');}};
function updateHUD(){if(!game)return;const b=game.trialBoss,s=b.swords,stat=game.trialStats,t=Math.floor(game.time);$('bossbar').max=b.maxHp;$('bossbar').value=b.hp;$('hp').textContent=Math.ceil(b.hp).toLocaleString()+' / '+b.maxHp.toLocaleString();$('phase').textContent=s.phase===1?'1페이즈 · 눈을 감은 지배자':'2페이즈 · 사검 각성';const blue=s.blades.filter(p=>p.mode==='defend').length;$('pattern').textContent=(s.pending?'공수 전환 예고':SB.LABELS[s.currentPattern]||'공격 준비')+` · 방어${blue} / 공격${4-blue} · `+(game.phase==='ended'?(game.result==='win'?'보스 격파':'연습 종료'):game.phase==='paused'?'일시정지':s.phase===1?'개방: '+s.blades.filter(p=>p.mode==='attack').map(p=>['위','오른쪽','아래','왼쪽'][p.id]).join(' · '):'모든 방향 공격 가능');$('time').textContent=String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0');$('troops').textContent='생존 '+game.alive(0).length+' · 대장 후퇴 '+game.retreated+'/3';$('dealt').textContent=Math.round(stat.dealt).toLocaleString();$('received').textContent=Math.round(stat.received).toLocaleString();$('blocked').textContent=stat.blocked;$('lost').textContent=game.losses[0];$('damageRows').innerHTML=SB.PATTERNS.map(p=>`<p><span>${SB.LABELS[p]}</span><b>${Math.round(stat.byPattern[p]||0)}</b></p>`).join('');const u=game.ultimateStatus();$('ult').disabled=!u.ready;$('ult').querySelector('b').textContent=u.active?'발동':u.cooldown?Math.ceil(u.cooldown)+'s':'R';$('ult').querySelector('small').textContent=u.active?'사용 중':'궁극기';}
function resize(){const rect=canvas.getBoundingClientRect();width=Math.max(1,rect.width);height=Math.max(1,rect.height);const m=display.metrics(width,height,devicePixelRatio,displayPrefs);if(canvas.width!==m.width)canvas.width=m.width;if(canvas.height!==m.height)canvas.height=m.height;canvas.dataset.dpr=m.ratio;scale=m.scale;renderDisplay();}new ResizeObserver(resize).observe(canvas);
function worldPoint(e){const r=canvas.getBoundingClientRect();return{x:(e.clientX-r.left-width/2)/scale+camera.x,y:(e.clientY-r.top-height/2)/scale+camera.y};}
const practice=FrontPracticeControls(canvas,()=>game,worldPoint,()=>({
 x:Number(!!keys.d||!!keys.arrowright)-Number(!!keys.a||!!keys.arrowleft)+joy.x,
 y:Number(!!keys.s||!!keys.arrowdown)-Number(!!keys.w||!!keys.arrowup)+joy.y
}));
window.addEventListener('keydown',e=>{if(/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)||$('setup').open||$('guide').open||$('screen').open)return;if(e.code==='Space'){if(e.target.closest('button'))return;e.preventDefault();if(!e.repeat)practice.roll();return;}if(e.key.toLowerCase()==='r'&&!e.repeat){e.preventDefault();game?.useUltimate();}if(e.key==='Escape'){pause();return;}keys[e.key.toLowerCase()]=true;if(e.key.startsWith('Arrow'))e.preventDefault();});window.addEventListener('keyup',e=>delete keys[e.key.toLowerCase()]);window.addEventListener('blur',()=>{if(game?.phase==='playing')pause();});document.addEventListener('visibilitychange',()=>{if(document.hidden&&game?.phase==='playing')pause();});
let joyId=null;const pad=$('joy');function moveJoy(e){const r=pad.getBoundingClientRect(),dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2,n=Math.max(28,Math.hypot(dx,dy));joy={x:dx/n,y:dy/n};pad.querySelector('i').style.transform=`translate(${joy.x*25}px,${joy.y*25}px)`;}
pad.onpointerdown=e=>{joyId=e.pointerId;pad.setPointerCapture(joyId);moveJoy(e);};pad.onpointermove=e=>{if(e.pointerId===joyId)moveJoy(e);};pad.onpointerup=pad.onpointercancel=()=>{joyId=null;joy={x:0,y:0};pad.querySelector('i').style.transform='';};
function buildTerrain(){
 terrain=document.createElement('canvas');const bounds=game.bounds(),k=.7;terrain.width=Math.ceil(bounds.width*k);terrain.height=Math.ceil(bounds.height*k);const c=terrain.getContext('2d');c.scale(k,k);
 FrontLivingRoom.terrain(c,{bounds:()=>game.trialScene?.sourceWorld||bounds,obstacles:game.obstacles});
}
function draw(){
 const dpr=Number(canvas.dataset.dpr)||1;ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,width,height);if(!game)return;
 const c=game.commander(0),b=game.trialBoss,alive=game.units.filter(u=>u.team===0&&u.hp>0);
 const laneLocked=b.swords.blades.some(s=>s.action&&['vertical','horizontal'].includes(s.action.pattern)&&['withdraw','warn','active'].includes(s.action.stage));
 scale=manualScale();
 const halfW=width/scale/2,halfH=height/scale/2,target={x:c.x,y:c.y-height/scale*.16};
 if(!laneLocked){const w=game.bounds().width,h=game.bounds().height;camera.x=Math.max(Math.min(w/2,halfW),Math.min(Math.max(w/2,w-halfW),target.x));camera.y=Math.max(Math.min(h/2,halfH),Math.min(Math.max(h/2,h-halfH),target.y));}
 game.trialViewport={left:camera.x-halfW,right:camera.x+halfW,top:camera.y-halfH,bottom:camera.y+halfH};
 ctx.translate(width/2,height/2);ctx.scale(scale,scale);ctx.translate(-camera.x,-camera.y);const shake=FrontHitFeedback.nuclearShake(game);ctx.translate(shake.x,shake.y);
 if(terrain)ctx.drawImage(terrain,0,0,game.bounds().width,game.bounds().height);view.scene(ctx,game);view.warnings(ctx,game,'shadows');window.FrontBlockFlashView?.grounded(ctx,game);window.FrontPirateCannonView?.ground(ctx,game);window.FrontRadioArt?.ground(ctx,game,undefined,fx);
 if(game.moveOrder){ctx.strokeStyle='#d9ffd4';ctx.lineWidth=2;ctx.beginPath();ctx.arc(game.moveOrder.x,game.moveOrder.y,22,0,Math.PI*2);ctx.stroke();}
 const allies=game.units.filter(u=>u.team===0&&u.hp>0),parts=[{kind:'portal',depth:game.bases[1].y+29},...view.parts(game),...game.units.filter(u=>u.team===0&&(u.hp>0||u.type==='medic'&&u.appearance==='rina'&&Number.isFinite(u.diedAt)&&game.time-u.diedAt<1.2)).map(u=>({kind:'unit',u,depth:u.y})),...game.obstacles.map(o=>({kind:'prop',o,depth:FrontLivingRoom.depth(o)}))];
 for(const p of parts.sort((a,b)=>a.depth-b.depth)){
  if(p.kind==='portal'){FrontPortal.body(ctx,game.bases[1],game.time);continue;}
  if(p.kind==='prop'){FrontLivingRoom.furniture(ctx,p.o,FrontLivingRoom.furnitureOpacity(p.o,allies));continue;}
  if(p.kind!=='unit'){view.drawPart(ctx,p,game);continue;}
  const u=p.u;ctx.save();ctx.translate(u.x,u.y);FrontHitFeedback.transform(ctx,u,game.time);
  const drawModel=()=>models.draw(ctx,u,game.time,!!game.evolved[u.type]);
  FrontTacticalRollView.trail(ctx,u,game.time,drawModel,game.reducedMotion);
  ctx.save();FrontTacticalRollView.pose(ctx,u,game.time,game.reducedMotion);drawModel();ctx.restore();if(u.hp<=0){ctx.restore();continue;}
  FrontBubbleOctopusView.shieldCast(ctx,u,game.time);
  if(u.type==='leader'){ctx.strokeStyle='#edffd3aa';ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(0,0,24,14,0,0,Math.PI*2);ctx.stroke();}
  const bar=u.type==='medic'&&u.appearance==='rina'?-78:-69;ctx.fillStyle='#213b2b';ctx.fillRect(-17,bar,34,4);ctx.fillStyle='#b9e7a5';ctx.fillRect(-17,bar,34*u.hp/u.maxHp,4);
  if(u===c)FrontTacticalRollView.cooldownBar(ctx,u,game.time,{x:-17,y:bar+5,width:34,blocked:game.rollBlocked(u)});
  ctx.restore();
 }
 window.FrontRosterArt?.field(ctx,game);
 for(const shot of game.shots)fx.drawShot(ctx,shot,game.evolved[shot.source.type]);for(const shell of game.mortarShells)fx.drawMortar(ctx,shell,game.time);for(const e of game.effects)fx.drawEvent(ctx,e);window.FrontRadioArt?.turrets(ctx,game);fx.drawParticles(ctx);window.FrontRosterArt?.results(ctx,game);fx.drawStunStatuses(ctx,game);view.health(ctx,game);FrontHitFeedback.screenFlash(ctx,game);view.warnings(ctx,game,'warnings');
}
function frame(now){practice.update();const elapsed=Math.min(.1,(now-last)/1000||0);last=now;if(game?.phase==='playing'){acc+=elapsed;let n=0;while(acc>=.025&&n++<4){const x=joy.x+(keys.d||keys.arrowright?1:0)-(keys.a||keys.arrowleft?1:0),y=joy.y+(keys.s||keys.arrowdown?1:0)-(keys.w||keys.arrowup?1:0),len=Math.max(1,Math.hypot(x,y));game.input={x:x/len,y:y/len};game.update(.025);acc-=.025;}fx.update(game);}else if(game)fx.time=game.time;if(now-renderAt>100){updateHUD();renderAt=now;}if(now>bannerUntil)$('banner').classList.remove('show');draw();requestAnimationFrame(frame);}requestAnimationFrame(frame);
})();
