'use strict';
(()=>{
 const $=id=>document.getElementById(id),game=$('game'),audio=$('audio'),canvas=$('screen'),panel=$('panel'),shade=$('shade');
 let touchPref=false;
 let mode='title',dialog='',ward=null,touch=navigator.maxTouchPoints>0||matchMedia('(pointer:coarse)').matches,muted=false;
 let keys=new Set(),joyId=null,jx=0,jy=0,swingId=null,stickX=0,stickY=0,stickR=1,click=null,tap=false,use=false,heal=false;
 let noteEnd=0,locEnd=0,clicked=0,prevUi='',last=performance.now(),acc=0;
 function setTouch(on){touch=on;game.classList.toggle('mobile',touch);$('switch').textContent=on?'Use keyboard controls':'Use touch controls'}
 setTouch(touch);
 $('switch').onclick=()=>{touchPref=true;setTouch(!touch)};
 const isTitle=()=>mode==='title';
 function imageFit(){
   scene.resize(isTitle());
   if(isTitle())scene.title(performance.now()/1000);else if(ward)scene.world(ward,touch,true)
 }
 window.addEventListener('resize',imageFit);
 if(window.visualViewport)window.visualViewport.addEventListener('resize',imageFit);
 $('cover').addEventListener('load',imageFit);scene.city.addEventListener('load',imageFit);
 const fullscreen=!!document.documentElement.requestFullscreen&&document.fullscreenEnabled;
 $('expand').hidden=!fullscreen;
 async function expand(){
   $('expand').blur();if(!fullscreen)return;
   try{if(document.fullscreenElement)await document.exitFullscreen();else await game.requestFullscreen({navigationUI:'hide'})}
   catch(e){$('expand').hidden=true}
 }
 $('expand').onclick=expand;
 document.addEventListener('fullscreenchange',()=>{let f=!!document.fullscreenElement;Art.set($('expand'),f?'collapse':'expand');$('expand').setAttribute('aria-label',f?'Exit full screen':'Full screen');imageFit()});
 function audioState(){
   Art.set(audio,muted?'mute':'sound');audio.title=muted?'Enable sound':'Mute sound';
   audio.setAttribute('aria-label',audio.title);audio.setAttribute('aria-pressed',String(muted))
 }
 audio.onclick=()=>{muted=!muted;Score.mute(muted);audioState();audio.blur();if(!muted)Score.fx('menu')};
 function say(s,seconds=1.6){
    $('banner').textContent=s;$('banner').hidden=false;noteEnd=ward.t+seconds;
 }
 function hud(){
    let p=ward.p,tag=[p.hp,p.gold,p.cloth,p.kills,p.looted,!!ward.near&&!ward.target].join('/');
    if(prevUi!==tag){
      prevUi=tag;
      Art.hearts(p.hp);$('gold').textContent=p.gold;$('cloth').textContent=$('bandageCount').textContent=p.cloth;
      $('kills').textContent=p.kills+'/9';$('loot').textContent=p.looted+'/5';
      $('kills').parentNode.classList.toggle('done',p.kills===9);$('loot').parentNode.classList.toggle('done',p.looted===5);
      let open=ward.near&&!ward.target;
      Art.set($('strike').firstElementChild,open?'chest':'sword');$('strike').setAttribute('aria-label',open?'Open chest':'Swing sword')
    }
    if(ward.t>noteEnd)$('banner').hidden=true;
    if(ward.t>locEnd||ward.active)$('location').hidden=true;
    else $('location').style.opacity=limit((locEnd-ward.t)*2,0,1);
 }
 function reset(){
   keys.clear();jx=jy=0;joyId=swingId=click=null;tap=use=heal=false;
   $('stick').style.transform='none';$('strike').classList.remove('pressed');acc=0
 }
 function overlay(type){
   dialog=type;reset();shade.hidden=!type;
   $('home').inert=!!type;$('hud').inert=!!type;document.querySelector('nav').inert=!!type;
   if(!type){if(document.activeElement)document.activeElement.blur();return}
   const guide=type==='guide',paused=type==='pause',won=type==='won',end=won||type==='lost',acct=type==='account',board=type==='board';
   $('close').hidden=end;$('guide').hidden=!guide;$('result').hidden=!end;$('accountBlock').hidden=!acct;$('boardBlock').hidden=!board;
   $('mapblock').hidden=!paused;panel.classList.toggle('paused',paused);
   $('secondary').hidden=guide||acct||board;$('how').hidden=!paused;$('endBoardBtn').hidden=!end;
   $('heading').textContent=guide?'Controls':acct?'Account':board?'High Scores':paused?'Hive Ward':won?'Hive survived':'Kaldreth fell';
   $('primary').textContent=(guide||acct||board)?'Back':paused?'Resume':won?'Play again':'Try again';
   if(paused){if(typeof Cloud!=='undefined')Cloud.updatePauseSaveUI(ward);
     scene.chart(ward);
     const a=9-ward.p.kills,b=5-ward.p.looted,goals=[];
     if(a)goals.push('Defeat '+a+(a===1?' enemy':' enemies'));
     if(b)goals.push((a?'open ':'Open ')+b+(b===1?' chest':' chests'));
     document.querySelector('.mission').textContent=goals.join(' and ')+' to reach your companions.'
   }
   if(end){
     $('story').textContent=won?'A familiar voice calls from the alley. Kaldreth sheathes his sword and rejoins his companions, a little richer for the trouble.':'The Hive claims another soul. Try stepping aside when an enemy prepares to strike.';
     const counts=[ward.p.kills+'/9',ward.p.looted+'/5',ward.p.gold];
     document.querySelectorAll('.totals b').forEach((el,i)=>el.textContent=counts[i])
   }
   panel.scrollTop=0;panel.focus({preventScroll:true})
 }
 function pause(){
   if(mode!=='play'||ward.ending)return;
   mode='pause';Score.damp(true);overlay('pause')
 }
 function back(){
   if(dialog==='guide'||dialog==='account'||dialog==='board'){
     if(mode==='pause')overlay('pause');else if(mode==='end'&&ward)overlay(ward.finish);else{overlay('');$('help').focus({preventScroll:true})}
   }else if(dialog==='pause'){
     mode='play';overlay('');last=performance.now();Score.damp(false)
   }
 }
 function home(){
   mode='title';overlay('');ward=null;game.classList.add('title');
   $('home').hidden=$('backdrop').hidden=false;$('pause').hidden=$('hud').hidden=true;
   Score.damp(true);imageFit()
 }
 let waiting=false;
 function start(resumeSnap){
   if(waiting)return;
   Score.unlock();
   if(!scene.city.complete||!scene.city.naturalWidth){
     waiting=true;$('begin').querySelector('span').textContent='Entering...';
     scene.city.onload=()=>{waiting=false;start()};
     scene.city.onerror=()=>{waiting=false;$('begin').querySelector('span').textContent='Retry'};
     if(scene.city.complete)scene.city.src=scene.city.src;return
   }
   $('begin').querySelector('span').textContent='Begin Adventure';
   mode='play';overlay('');game.classList.remove('title');
   $('home').hidden=$('backdrop').hidden=true;$('pause').hidden=$('hud').hidden=false;
   ward=new Ward(Score.fx,say);if(resumeSnap&&typeof resumeSnap==='object'&&resumeSnap.version===1){ward.restore(resumeSnap);locEnd=0}else{locEnd=2.35}prevUi='';noteEnd=0;
   $('banner').hidden=true;$('location').hidden=false;
   imageFit();hud();last=performance.now();Score.start();Score.fx('start')
 }
 $('begin').onclick=()=>start();$('how').onclick=$('help').onclick=()=>{Score.unlock();Score.fx('menu');overlay('guide')};
 $('pause').onclick=$('progress').onclick=pause;
 $('close').onclick=back;$('quit').onclick=home;
 $('primary').onclick=()=>{if(mode==='end'&&dialog!=='board'&&dialog!=='account')start();else back()};
 shade.addEventListener('click',e=>{if(e.target===shade)back()});
 $('healHud').onclick=()=>{$('healHud').blur();if(mode==='play')heal=true};
 document.addEventListener('visibilitychange',()=>{if(document.hidden){pause();Score.suspend()}});
 window.addEventListener('blur',()=>{if(mode==='play')pause();reset()});
 document.addEventListener('pointerdown',e=>{
   if(e.pointerType==='touch'&&!touch&&!touchPref)setTouch(true)
   if(!document.hidden)Score.unlock()
 },{capture:true});
 document.addEventListener('contextmenu',e=>e.preventDefault());
 document.addEventListener('keydown',e=>{
   if(e.ctrlKey||e.metaKey||e.altKey)return;
   let k=e.code;
   if(k==='Tab')return;
   if(k==='KeyF'&&!dialog&&!e.repeat){expand();return}
   if(e.target.closest('a[download]'))return;
   if(e.target.tagName==='BUTTON'&&['Space','Enter'].includes(k)&&e.target.matches(':focus-visible'))return;
   if(!['Escape','Space','Enter','KeyE','KeyH','KeyB','KeyF','KeyW','KeyA','KeyS','KeyD','KeyJ','KeyM','KeyP','ArrowUp','ArrowDown','ArrowRight','ArrowLeft'].includes(k))return;
   e.preventDefault();
   if(e.repeat)return;
   Score.unlock();
   if(dialog){
     if(k==='Escape'||k==='KeyP'||k==='KeyM'||k==='Enter'||k==='Space'&&dialog!=='lost'&&dialog!=='won'){
       if(mode==='end'){if(k==='Enter')start();else if(k==='Escape')home()}else back()
     }return
   }
   if(mode==='title'){
     if(k==='Space'||k==='Enter')start();
     return
   }
   if(mode!=='play')return;
   if(['Escape','KeyP','KeyM'].includes(k)){pause();return}
   keys.add(k);
   if(k==='KeyH'||k==='KeyB')heal=true;
   if(k==='KeyE')use=true;
   if(k==='Space'||k==='KeyJ')tap=true
 });
 window.addEventListener('keyup',e=>keys.delete(e.code));
 const joy=$('joystick'),strike=$('strike');
 function moveStick(e){
   if(e.pointerId!==joyId)return;
   let dx=e.clientX-stickX,dy=e.clientY-stickY,l=Math.hypot(dx,dy);
   let amount=Math.min(l/stickR,1);
   let scale=amount/Math.max(1,l);
   $('stick').style.transform='translate('+roundpx(dx*scale*stickR)+','+roundpx(dy*scale*stickR)+')';
   jx=amount>.14?dx*scale:0;jy=amount>.14?dy*scale:0
 }
 const roundpx=x=>Math.round(x)+'px';
 joy.onpointerdown=e=>{
   if(joyId!==null||mode!=='play')return;
   joyId=e.pointerId;joy.setPointerCapture(joyId);
   let rect=$('base').getBoundingClientRect();stickX=rect.x+rect.width/2;stickY=rect.y+rect.height/2;stickR=rect.width*.35;
   moveStick(e)
 };
 joy.onpointermove=moveStick;
 strike.onpointerdown=e=>{
   if(swingId!==null||mode!=='play')return;
   swingId=e.pointerId;strike.setPointerCapture(swingId);strike.classList.add('pressed');tap=true
 };
 $('bandage').addEventListener('pointerdown',e=>{if(mode==='play'){heal=true;$('bandage').classList.add('pressed');setTimeout(()=>$('bandage').classList.remove('pressed'),150)}});
 canvas.onpointerdown=e=>{
   if(mode!=='play'||e.button!==0||swingId!==null)return;
   swingId=e.pointerId;canvas.setPointerCapture(swingId);click=scene.cursor(e.clientX,e.clientY,ward.p);tap=true
 };
 function release(e){
   if(joyId===e.pointerId){joyId=null;jx=jy=0;$('stick').style.transform='none'}
   if(swingId===e.pointerId){swingId=null;strike.classList.remove('pressed');if(!tap)click=null}
 }
 for(let event of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(event,release);
 const pushed=(a,b)=>+(keys.has(a)||keys.has(b));
 function update(dt){
   let dx=pushed('KeyD','ArrowRight')-pushed('KeyA','ArrowLeft')+jx;
   let dy=pushed('KeyS','ArrowDown')-pushed('KeyW','ArrowUp')+jy;
   ward.update(dt,{dx,dy,tap,use,heal,attack:swingId!==null||pushed('Space','KeyJ'),angle:click});
   tap=use=heal=false;if(swingId===null)click=null;
   if(ward.ready){
     mode='end';Score.damp(true);Score.fx(ward.finish==='won'?'win':'fail');overlay(ward.finish);if(typeof Cloud!=='undefined')Cloud.onRunEnd(ward)
   }
 }
 function frame(now){
    let dt=Math.min(.09,(now-last)/1000);last=now;
    if(mode==='title'){if(now-clicked>32){scene.title(now/1000);clicked=now}}
    else if(mode==='play'){
      acc+=Math.max(0,dt);
      while(acc>=1/90&&mode==='play'){acc-=1/90;update(1/90)}
      hud();scene.world(ward,touch)
    }
    requestAnimationFrame(frame)
 }
 if(typeof Cloud!=='undefined')Cloud.init({onResume:(snap)=>start(snap),onOpenDialog:(t)=>{Score.unlock();Score.fx('menu');overlay(t)}});audioState();imageFit();requestAnimationFrame(frame)
})();
