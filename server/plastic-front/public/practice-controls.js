/* Shared mouse and roll controls for the two standalone practice arenas. */
(function(root){
 'use strict';
 root.FrontPracticeControls=function(canvas,getGame,worldPoint,movement){
  let enabled=false,pointer=null;
  const state=document.getElementById('practiceAim'),cooldown=document.getElementById('practiceRoll');
  function active(){return getGame()?.phase==='playing';}
  function direction(){
   if(!pointer)return null;
   const game=getGame(),point=worldPoint(pointer);
   if(!point)return null;
   const bounds=game.bounds(),leader=game.commander(0);
   point.x=Math.max(0,Math.min(bounds.width,point.x));
   point.y=Math.max(0,Math.min(bounds.height,point.y));
   return {x:point.x-leader.x,y:point.y-leader.y,point};
  }
  function reset(){
   enabled=false;pointer=null;canvas.style.cursor='';
   state.hidden=true;getGame()?.setManualAim(null);
  }
  canvas.addEventListener('pointermove',e=>{if(e.pointerType!=='touch')pointer={clientX:e.clientX,clientY:e.clientY};});
  canvas.addEventListener('pointerleave',()=>{pointer=null;});
  canvas.addEventListener('click',e=>{
   if(!active()||e.button!==0)return;
   const point=worldPoint(e);if(!point)return;
   if(e.pointerType==='touch'){getGame().setMoveOrder(point.x,point.y,false);return;}
   enabled=!enabled;pointer={clientX:e.clientX,clientY:e.clientY};state.hidden=!enabled;
   canvas.style.cursor=enabled?'crosshair':'';
   canvas.focus({preventScroll:true});
   getGame().setManualAim(enabled?direction():null);
  });
  canvas.addEventListener('contextmenu',e=>{
   e.preventDefault();if(!active())return;
   const point=worldPoint(e);if(point)getGame().setMoveOrder(point.x,point.y,false);
  });
  return {
   reset,
   roll(){
    if(!active())return;
    const move=movement();
    getGame().tacticalRoll(move.x||move.y?move:direction());
   },
   update(){
    const game=getGame();if(!game)return;
    if(enabled&&pointer&&active())game.setManualAim(direction());
    const left=Math.max(0,(game.commander(0).rollReadyAt||0)-game.time);
    const label=left?'구르기 '+left.toFixed(1)+'초':'Space 구르기';
    if(cooldown.textContent!==label)cooldown.textContent=label;
   }
  };
 };
})(window);
