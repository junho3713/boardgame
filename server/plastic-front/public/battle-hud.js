/* Put the existing controls inside one game surface; keep their IDs and handlers. */
(function(root){'use strict';
 const doc=root.document,$=id=>doc.getElementById(id),frame=$('battleFrame');if(!frame)return;
 doc.documentElement.classList.add('game-hud');
 function panel(id,title){
  const overlay=doc.createElement('div');overlay.id=id;overlay.className='overlay hud-overlay';overlay.hidden=true;
  const modal=doc.createElement('section');modal.className='modal hud-info-modal';
  modal.innerHTML='<div class="hud-panel-head"><h2>'+title+'</h2><button type="button" data-hud-close="'+id+'" aria-label="'+title+' 닫기">닫기</button></div><div class="hud-panel-body"></div>';
  overlay.append(modal);doc.body.append(overlay);
  return modal.querySelector('.hud-panel-body');
 }
 const squad=panel('battleSquadOverlay','분대 · 강화'),menu=panel('battleMenuOverlay','게임 메뉴');
 const sidebar=doc.querySelector('.sidebar'),abilities=doc.querySelector('.run-build-bar');
 if(sidebar)squad.append(sidebar);if(abilities)squad.append(abilities);
 const actions=doc.querySelector('.top-actions');if(actions)menu.append(actions);
 const footer=doc.querySelector('.battle-footer');if(footer)menu.append(footer);
 const map=doc.querySelector('.map-label');if(map)menu.prepend(map);
 const hud=doc.querySelector('.battle-hud');if(hud)frame.prepend(hud);
 const tools=doc.createElement('nav');tools.className='hud-quick-actions';tools.setAttribute('aria-label','전장 정보와 메뉴');
 tools.innerHTML='<button id="battleSquadBtn" type="button" aria-haspopup="dialog" aria-controls="battleSquadOverlay">분대<span class="hud-squad-detail"> · 강화 <span id="hudUnitCount"></span></span></button><button id="battleMenuBtn" type="button" aria-haspopup="dialog" aria-controls="battleMenuOverlay">메뉴</button>';
 for(const id of ['displayBtn','pauseBtn'])if($(id))tools.append($(id));frame.append(tools);
 for(const [button,id]of [['battleSquadBtn','battleSquadOverlay'],['battleMenuBtn','battleMenuOverlay']])$(button).addEventListener('click',()=>root.dispatchEvent(new root.CustomEvent('front-hud-open',{detail:id})));
 let lastBuild;
 function renderUpgrades(troops,stats){
  const button=$('hudBuildBtn'), groups=[[$('hudUnitRanks'),troops],[$('hudAbilityRanks'),stats]];
  const buildKey=JSON.stringify(groups.map(([,items])=>items.map(({name,level,evolved})=>[name,level,evolved])));
  if(buildKey===lastBuild)return;
  lastBuild=buildKey;button.hidden=!troops.length&&!stats.length;
  for(const [row,items] of groups){
   row.hidden=!items.length;
   row.lastElementChild.innerHTML=items.map(({name,level,evolved,icon})=>
    '<span class="hud-rank'+(evolved?' evolved':'')+'" title="'+name+' · Lv.'+level+'">'+
    '<span class="hud-rank-icon" aria-hidden="true">'+icon+'</span><span aria-hidden="true">'+level+'</span></span>'
   ).join('');
  }
  const names=items=>items.map(({name,level})=>name+' '+level+'단계').join(', ');
  button.setAttribute('aria-label',[troops.length?'병과 '+names(troops):'',stats.length?'스탯 '+names(stats):'','분대 강화 상세 열기'].filter(Boolean).join('. '));
 }
 let lastSynergies;
 function renderMiniSynergies(synergies){
  const list=$('miniSynergyHud'),key=synergies.map(s=>s.id).join(',');
  if(key===lastSynergies)return;
  lastSynergies=key;
  list.hidden=!synergies.length;
  list.replaceChildren(...synergies.map(({name,icon,description})=>{
   const chip=doc.createElement('li'),mark=doc.createElement('span'),tip=doc.createElement('span');
   chip.tabIndex=0;
   chip.setAttribute('aria-label',name+' · '+description);
   mark.className='mini-synergy-icon';mark.setAttribute('aria-hidden','true');mark.textContent=icon;
   tip.className='mini-synergy-tip';tip.textContent=description;
   chip.append(mark,name,tip);
   return chip;
  }));
 }
 root.FrontBattleHud={renderUpgrades,renderMiniSynergies};
 $('hudBuildBtn').addEventListener('click',()=>root.dispatchEvent(new root.CustomEvent('front-hud-open',{detail:'battleSquadOverlay'})));
 const count=$('unitCount');if(count){const sync=()=>{$('hudUnitCount').textContent=count.textContent.replace(/\s*UNITS/i,'');};new root.MutationObserver(sync).observe(count,{childList:true,characterData:true,subtree:true});sync();}
 const fieldFullscreen=$('fullscreenBtn');if(fieldFullscreen){fieldFullscreen.classList.remove('field-fullscreen');fieldFullscreen.classList.add('hud-menu-fullscreen');menu.append(fieldFullscreen);}
 const test=$('waveTestStrip');if(test)frame.append(test);
 const auto=$('autoState');if(auto)frame.append(auto);
 // Register before game.js attaches the existing action handlers.
 const wired=new WeakSet();
 for(const id of ['battleSquadOverlay','battleMenuOverlay']){
  const overlay=$(id),wire=()=>{for(const button of overlay.querySelectorAll('button')){if(wired.has(button))continue;wired.add(button);button.addEventListener('click',()=>root.dispatchEvent(new root.CustomEvent('front-hud-close',{detail:id})));}};
  overlay.addEventListener('click',e=>{if(e.target.closest('button'))root.dispatchEvent(new root.CustomEvent('front-hud-close',{detail:id}));},true);
  wire();new root.MutationObserver(wire).observe(overlay,{childList:true,subtree:true});
 }
})(window);
