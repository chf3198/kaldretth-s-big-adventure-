'use strict';
(()=>{
 const $=id=>document.getElementById(id),game=$('game'),audio=$('audio'),canvas=$('screen'),panel=$('panel'),shade=$('shade');
 let touchPref=false;
 let mode='title',dialog='',ward=null,touch=navigator.maxTouchPoints>0||matchMedia('(pointer:coarse)').matches,muted=false;
 let keys=new Set(),joyId=null,jx=0,jy=0,swingId=null,stickX=0,stickY=0,stickR=1,click=null,tap=false,use=false,heal=false;
 let noteEnd=0,locEnd=0,clicked=0,prevUi='',last=performance.now(),acc=0;
 let campaign=Levels.createFreshCampaign();
 let tavernTab='companions';
 let tavernReturnTo='title';
 let tavernStatus='';
 let midTavern=null; // the live map's tavern/camp while visiting it mid-level

 function setTouch(on){touch=on;game.classList.toggle('mobile',touch);$('switch').textContent=on?'Use keyboard controls':'Use touch controls';}
 setTouch(touch);
 $('switch').onclick=()=>{touchPref=true;setTouch(!touch);};
 const isTitle=()=>mode==='title';
 function imageFit(){
   scene.resize(isTitle());
   if(isTitle())scene.title(performance.now()/1000);else if(ward)scene.world(ward,touch,true);
 }
 window.addEventListener('resize',imageFit);
 if(window.visualViewport)window.visualViewport.addEventListener('resize',imageFit);
 $('cover').addEventListener('load',imageFit);scene.city.addEventListener('load',imageFit);
 const fullscreen=!!document.documentElement.requestFullscreen&&document.fullscreenEnabled;
 $('expand').hidden=!fullscreen;
 async function expand(){
   $('expand').blur();if(!fullscreen)return;
   try{if(document.fullscreenElement)await document.exitFullscreen();else await game.requestFullscreen({navigationUI:'hide'});}
   catch(e){$('expand').hidden=true;}
 }
 $('expand').onclick=expand;
 document.addEventListener('fullscreenchange',()=>{let f=!!document.fullscreenElement;Art.set($('expand'),f?'collapse':'expand');$('expand').setAttribute('aria-label',f?'Exit full screen':'Full screen');imageFit();});
 function audioState(){
   Art.set(audio,muted?'mute':'sound');audio.title=muted?'Enable sound':'Mute sound';
   audio.setAttribute('aria-label',audio.title);audio.setAttribute('aria-pressed',String(muted));
 }
 audio.onclick=()=>{muted=!muted;Score.mute(muted);audioState();audio.blur();if(!muted)Score.fx('menu');};
 function say(s,seconds=1.6){
    $('banner').textContent=s;$('banner').hidden=false;noteEnd=ward.t+seconds;
 }

 function syncTitleTavernBtn(){
   const btn=$('tavernTitleBtn');
   if(btn)btn.hidden=!(campaign&&campaign.latestTavern);
 }

 function hud(){
    let p=ward.p;
    const totalE=ward.goalEnemyCount?ward.goalEnemyCount():ward.enemies.length,totalB=ward.boxes.length;
    const compNames=(ward.companions||[]).map(c=>c.def.name).join(' · ');
    const tag=[p.hp,p.maxHp,p.xp,p.partyLevel,p.gold,p.cloth,p.kills,totalE,p.looted,totalB,!!ward.near&&!ward.target,compNames].join('/');
    if(prevUi!==tag){
      prevUi=tag;
      Art.hearts(p.hp,p.maxHp);
      $('xpHud').textContent='Lv'+p.partyLevel+' · '+p.xp;
      $('gold').textContent=p.gold;
      $('cloth').textContent=$('bandageCount').textContent=p.cloth;
      $('kills').textContent=p.kills+'/'+totalE;
      $('loot').textContent=p.looted+'/'+totalB;
      $('kills').parentNode.classList.toggle('done',p.kills===totalE);
      $('loot').parentNode.classList.toggle('done',p.looted===totalB);
      const pHud=$('partyHud');
      if(pHud){
        if(compNames){pHud.textContent='With: '+compNames;pHud.hidden=false;}
        else{pHud.hidden=true;}
      }
      let open=ward.near&&!ward.target;
      Art.set($('strike').firstElementChild,open?'chest':'sword');
      $('strike').setAttribute('aria-label',open?'Open chest':'Swing sword');
    }
    if(ward.t>noteEnd)$('banner').hidden=true;
    if(ward.t>locEnd||ward.active)$('location').hidden=true;
    else $('location').style.opacity=limit((locEnd-ward.t)*2,0,1);
 }

 function reset(){
   keys.clear();jx=jy=0;joyId=swingId=click=null;tap=use=heal=false;
   $('stick').style.transform='none';$('strike').classList.remove('pressed');acc=0;
 }

 function renderTavern(){
   const body=$('tavernBody');
   if(!body)return;
   body.textContent='';
   const m=Levels.getManifest();
   const tavern=midTavern||campaign.latestTavern;
   if(!tavern||!m){
     const p=document.createElement('p');p.className='cloud-note';
     p.textContent='Find the glowing door to The Last Cup on Map 3 (Hive Ward: Lantern Market) to trade and switch companions.';
     body.appendChild(p);return;
   }

   // Header card
   const head=document.createElement('div');head.className='tavern-head';
   const keeper=document.createElement('div');keeper.className='tavern-keeper';
   keeper.textContent='Keeper: '+tavern.keeper+' · Party Lv '+campaign.partyLevel+' ('+campaign.xp+' XP)';
   const flav=document.createElement('p');flav.className='tavern-flavor';flav.textContent=tavern.flavor;
   const purse=document.createElement('div');purse.className='tavern-purse';
   purse.innerHTML='<span>Coins: <b>'+campaign.coins+'</b></span><span>Bandages: <b>'+campaign.cloth+'</b></span><span>Slots: <b>'+campaign.activeCompanions.length+'/'+campaign.maxCompanionSlots+'</b></span>';
   head.append(keeper,flav,purse);
   body.appendChild(head);

   // Tabs
   const tabs=document.createElement('div');tabs.className='tavern-tabs';
   const tabDefs=[['companions','Companions'],['buy','Buy Goods'],['sell','Sell Loot']];
   for(const [id,label] of tabDefs){
     const b=document.createElement('button');b.type='button';
     b.className='tavern-tab'+(tavernTab===id?' active':'');
     b.textContent=label;
     b.onclick=()=>{tavernTab=id;Score.fx('menu');renderTavern();};
     tabs.appendChild(b);
   }
   body.appendChild(tabs);

   const statusMsg=document.createElement('p');statusMsg.className='tavern-msg';statusMsg.setAttribute('aria-live','polite');
   statusMsg.textContent=tavernStatus;
   body.appendChild(statusMsg);

   const list=document.createElement('div');list.className='tavern-list';

   if(tavernTab==='companions'){
     const rec=campaign.recruitedCompanions||[];
     const slotNote=document.createElement('p');slotNote.className='cloud-note tavern-slot-note';
     slotNote.textContent=campaign.maxCompanionSlots>=2
       ? 'Two companion slots: pick up to two companions to fight alongside Kaldreth.'
       : 'One companion fights alongside Kaldreth. A second slot can be earned on Map 17 and beyond, when a planar rift chimes.';
     list.appendChild(slotNote);
     if(!rec.length){
       const empty=document.createElement('p');empty.className='cloud-note';
       empty.textContent='No companions recruited yet.';list.appendChild(empty);
     }else{
       for(const cid of rec){
         const def=Levels.getCompanionDef(cid);
         if(!def)continue;
         const isActive=campaign.activeCompanions.includes(cid);
         const upgRank=(campaign.upgrades&&campaign.upgrades[def.upgradeId])||0;
         const row=document.createElement('div');row.className='tavern-row'+(isActive?' active-comp':'');
         const icon=Art.mk(28,32);
         const spr=Art.pics[def.sprite+'0'];
         if(spr){const g=icon.getContext('2d');g.imageSmoothingEnabled=false;g.drawImage(spr,0,0,28,32);}
         const info=document.createElement('div');info.className='tavern-info';
         const nm=document.createElement('strong');nm.textContent=def.name+' — '+def.title;
         const ab=document.createElement('small');
         ab.textContent=def.abilityName+' (Tier '+(campaign.partyLevel+upgRank)+(upgRank?' · Upgraded':'')+') — '+def.abilityDesc;
         info.append(nm,ab);
         const btn=document.createElement('button');btn.type='button';
         btn.className='cloud-btn tavern-act';
         btn.textContent=isActive?'Active':'Select';
         btn.onclick=()=>{
           const res=Levels.toggleCompanion(cid,campaign);
           if(!res.ok){tavernStatus=res.reason;statusMsg.textContent=res.reason;return;}
           Score.fx('menu');
           tavernStatus=def.name+(res.active?' is now fighting alongside Kaldreth.':' is resting at the tavern.');
           renderTavern();
         };
         row.append(icon,info,btn);
         list.appendChild(row);
       }
     }
   }else if(tavernTab==='buy'){
     const stock=tavern.stock||['bandage','whetstone','planar_ward'];
     for(const itemId of stock){
       const item=m.shopCatalog&&m.shopCatalog[itemId];
       if(!item)continue;
       const check=Levels.canBuyItem(itemId,campaign);
       const price=Levels.getItemPrice(itemId,campaign);
       const rank=(campaign.upgrades&&campaign.upgrades[itemId])||0;
       const row=document.createElement('div');row.className='tavern-row';
       const info=document.createElement('div');info.className='tavern-info';
       const nm=document.createElement('strong');
       nm.textContent=item.name+(item.maxRank&&item.kind!=='slot'?' ('+rank+'/'+item.maxRank+')':'');
       const desc=document.createElement('small');desc.textContent=item.desc;
       info.append(nm,desc);
       const btn=document.createElement('button');btn.type='button';
       btn.className='cloud-btn tavern-act';
       btn.disabled=!check.ok;
       btn.textContent=check.ok?(price+'c Buy'):check.reason;
       btn.onclick=()=>{
         const res=Levels.buyItem(itemId,campaign);
         if(!res.ok){tavernStatus=res.reason;statusMsg.textContent=res.reason;return;}
         Score.fx('chest');
         tavernStatus='Bought '+res.item.name+' for '+res.price+' coins!';
         renderTavern();
         if(typeof Cloud!=='undefined')Cloud.renderAccountBar();
       };
       row.append(info,btn);
       list.appendChild(row);
     }
   }else if(tavernTab==='sell'){
     const trinketEntries=Object.entries(campaign.trinkets||{}).filter(([,q])=>q>0);
     if(!trinketEntries.length){
       const empty=document.createElement('p');empty.className='cloud-note';
       empty.textContent='No relics or trinkets to sell right now. Open chests in Sigil to find sellable loot!';
       list.appendChild(empty);
     }else{
       for(const [tid,qty] of trinketEntries){
         const def=m.trinkets&&m.trinkets[tid];
         if(!def)continue;
         const row=document.createElement('div');row.className='tavern-row';
         const info=document.createElement('div');info.className='tavern-info';
         const nm=document.createElement('strong');nm.textContent=def.name+' ×'+qty;
         const desc=document.createElement('small');desc.textContent=def.desc+' ('+def.value+'c each)';
         info.append(nm,desc);
         const btn=document.createElement('button');btn.type='button';
         btn.className='cloud-btn tavern-act';
         btn.textContent='Sell (+'+def.value+'c)';
         btn.onclick=()=>{
           const res=Levels.sellTrinket(tid,campaign,false);
           if(res.ok){
             Score.fx('chest');
             tavernStatus='Sold '+def.name+' for '+res.earned+' coins!';
             renderTavern();
             if(typeof Cloud!=='undefined')Cloud.renderAccountBar();
           }
         };
         row.append(info,btn);
         list.appendChild(row);
       }
     }
   }
   body.appendChild(list);

   // Level picker when multiple levels are unlocked
   if(m.levels&&campaign.unlockedLevels>1&&tavernReturnTo!=='mid'){
     const picker=document.createElement('div');picker.className='tavern-levels';
     const lbl=document.createElement('small');lbl.textContent='Campaign map: travel to an unlocked area';
     picker.appendChild(lbl);
     const row=document.createElement('div');row.className='tavern-level-btns';
     for(let i=0;i<Math.min(campaign.unlockedLevels,m.levels.length);i++){
       const lv=m.levels[i];
       const b=document.createElement('button');b.type='button';
       b.className='tavern-lv-btn'+(campaign.currentLevelIndex===i?' current':'');
       b.textContent=lv.order+'. '+lv.title;
       b.onclick=()=>{campaign.currentLevelIndex=i;Levels.saveLocalCampaign(campaign);startLevel(i);};
       row.appendChild(b);
     }
     picker.appendChild(row);
     body.appendChild(picker);
   }
 }

 function overlay(type){
   dialog=type;reset();shade.hidden=!type;
   $('home').inert=!!type;$('hud').inert=!!type;document.querySelector('nav').inert=!!type;
   panel.classList.remove('paused','account-dialog','tavern-dialog');
   if(!type){if(document.activeElement)document.activeElement.blur();return;}
   const guide=type==='guide',paused=type==='pause',won=type==='won',end=won||type==='lost',acct=type==='account',board=type==='board',tavern=type==='tavern';
   $('close').hidden=end;
   $('guide').hidden=!guide;$('result').hidden=!end;$('accountBlock').hidden=!acct;$('boardBlock').hidden=!board;$('tavernBlock').hidden=!tavern;
   $('mapblock').hidden=!paused;
   if(paused)panel.classList.add('paused');
   if(acct)panel.classList.add('account-dialog');
   if(tavern)panel.classList.add('tavern-dialog');

   $('secondary').hidden=guide||acct||board||tavern;
   $('how').hidden=!paused;
   $('endBoardBtn').hidden=!end;
   $('endTavernBtn').hidden=!(end&&campaign&&campaign.latestTavern);

   const lvl=ward&&ward.level;
   const m=Levels.getManifest();
   const nextIdx=lvl?Math.min((m&&m.levels?m.levels.length:1)-1,lvl.order):0;
   const hasNext=Boolean(lvl&&m&&m.levels&&lvl.order<m.levels.length);

   $('heading').textContent=
     guide?'Controls':
     acct?'Account':
     board?'High Scores':
     tavern?((midTavern||campaign.latestTavern)?(midTavern||campaign.latestTavern).name:'Tavern'):
     paused?(lvl?lvl.title:'Sigil'):
     won?(lvl&&lvl.winTitle?lvl.winTitle:'Area cleared'):
     (lvl&&lvl.loseTitle?lvl.loseTitle:'Kaldreth fell');

   if(tavern){
     renderTavern();
     $('primary').textContent=tavernReturnTo==='mid'?'Return to '+((lvl&&lvl.title)||'the map'):tavernReturnTo==='end'&&hasNext?('Enter '+m.levels[nextIdx].title):'Back';
   }else if(guide||acct||board){
     $('primary').textContent='Back';
   }else if(paused){
     $('primary').textContent='Resume';
   }else if(won){
     $('primary').textContent=hasNext?('Next: '+m.levels[nextIdx].title):'Play again';
   }else{
     $('primary').textContent='Try again';
   }

   if(paused&&ward){
     if(typeof Cloud!=='undefined')Cloud.updatePauseSaveUI(ward);
     scene.chart(ward);
     const a=ward.enemies.length-ward.p.kills,b=ward.boxes.length-ward.p.looted,goals=[];
     if(a)goals.push('Defeat '+a+(a===1?' enemy':' enemies'));
     if(b)goals.push((a?'open ':'Open ')+b+(b===1?' chest':' chests'));
     document.querySelector('.mission').textContent=goals.length?(goals.join(' and ')+' to clear '+(lvl?lvl.title:'this area')+'.'):'Area cleared!';
   }
   if(end&&ward){
     $('story').textContent=won?(lvl&&lvl.winStory?lvl.winStory:'Area cleared!'):(lvl&&lvl.loseStory?lvl.loseStory:'Try stepping aside when an enemy prepares to strike.');
     const notices=$('unlockNotices');
     notices.textContent='';
     const msgs=[];
     if(won&&ward.newlyRecruited)msgs.push('Companion Joined: '+ward.newlyRecruited.name+' ('+ward.newlyRecruited.title+')');
     if(won&&ward.newlyUnlockedTavern)msgs.push('Tavern Unlocked: '+ward.newlyUnlockedTavern.name+' — trade goods & switch companions!');
     if(msgs.length){
       for(const txt of msgs){
         const d=document.createElement('div');d.className='unlock-pill';d.textContent=txt;notices.appendChild(d);
       }
       notices.hidden=false;
     }else{notices.hidden=true;}
     const counts=[
       ward.p.kills+'/'+ward.enemies.length,
       ward.p.looted+'/'+ward.boxes.length,
       ward.p.xp+' XP',
       ward.p.gold+'c'
     ];
     document.querySelectorAll('.totals b').forEach((el,i)=>{if(counts[i]!==undefined)el.textContent=counts[i];});
   }
   panel.scrollTop=0;panel.focus({preventScroll:true});
 }

 function pause(){
   if(mode!=='play'||ward.ending)return;
   mode='pause';Score.damp(true);overlay('pause');
 }
 function back(){
   if(dialog==='guide'||dialog==='account'||dialog==='board'||dialog==='tavern'){
     if(dialog==='tavern'&&tavernReturnTo==='mid'){leaveMidTavern();return;}
     if(mode==='pause')overlay('pause');
     else if(mode==='end'&&ward)overlay(ward.finish);
     else{overlay('');$('help').focus({preventScroll:true});}
   }else if(dialog==='pause'){
     mode='play';overlay('');last=performance.now();Score.damp(false);
   }
 }
 // Mid-level tavern / camp visit: pause the live map, keep everything intact, resume exactly where you were.
 function openMidTavern(){
   if(mode!=='play'||!ward||!ward.door||!ward.level.tavern)return;
   midTavern=ward.level.tavern;
   tavernReturnTo='mid';tavernStatus='';
   mode='pause';reset();Score.damp(true);Score.fx('door');
   overlay('tavern');
 }
 function leaveMidTavern(){
   midTavern=null;tavernReturnTo='title';
   if(ward){
     ward.syncCompanions();
     ward.p.gold=campaign.coins;ward.p.cloth=campaign.cloth;
     ward.p.inv=Math.max(ward.p.inv,.6);
   }
   mode='play';overlay('');reset();prevUi='';last=performance.now();Score.damp(false);
   syncDoorBtn();
 }
 function syncDoorBtn(){
   const b=$('doorBtn');
   if(!b)return;
   const show=Boolean(touch&&mode==='play'&&ward&&ward.nearDoor);
   b.hidden=!show;
   if(show)b.classList.toggle('blocked',ward.inCombat());
   const rb=$('riftHud');
   if(rb){
     const a=ward&&mode!=='title'&&ward.anomaly;
     rb.hidden=!a;
     if(a)rb.textContent=(a.kind==='opponent'?(a.enemy.name||'Rare foe'):(a.name||'Planar Reliquary'))+' · '+Math.ceil(Math.max(0,a.life))+'s';
   }
 }

 function home(){
   mode='title';overlay('');ward=null;game.classList.add('title');
   $('home').hidden=$('backdrop').hidden=false;$('pause').hidden=$('hud').hidden=true;
   syncTitleTavernBtn();
   if(typeof Cloud!=='undefined')Cloud.renderAccountBar();
   Score.damp(true);imageFit();
 }

 let waiting=false;
 async function startLevel(levelIndex,resumeSnap){
   if(waiting)return;
   waiting=true;
   Score.unlock();
   $('begin').querySelector('span').textContent='Entering...';
   try{
     await Levels.loadManifest();
     const lvl=await Levels.loadLevel(levelIndex);
     scene.setLevel(lvl);
     if(!scene.isReady(lvl)){
       await new Promise((resolve)=>{
         const done=()=>resolve();
         scene.city.addEventListener('load',done,{once:true});
         scene.city.addEventListener('error',done,{once:true});
         setTimeout(done,2500);
       });
     }
     campaign.currentLevelIndex=Math.max(0,(lvl.order||1)-1);
     midTavern=null;
     $('begin').querySelector('span').textContent='Begin Adventure';
     mode='play';overlay('');game.classList.remove('title');
     $('home').hidden=$('backdrop').hidden=true;$('pause').hidden=$('hud').hidden=false;
     const locEl=$('location');
     locEl.querySelector('small').textContent=lvl.region||'SIGIL';
     locEl.querySelector('strong').textContent=lvl.title||'The Hive Ward';
     ward=new Ward(lvl,campaign,Score.fx,say);
     if(resumeSnap&&!resumeSnap.campaignOnly&&(resumeSnap.version===1||resumeSnap.version===2)){
       ward.restore(resumeSnap);locEnd=0;
     }else{
       locEnd=2.5;
     }
     prevUi='';noteEnd=0;
     $('banner').hidden=true;locEl.hidden=false;
     imageFit();hud();last=performance.now();Score.start();Score.fx('start');
   }catch(err){
     console.error(err);
     $('begin').querySelector('span').textContent='Retry';
   }finally{
     waiting=false;
   }
 }

 function startNewCampaign(){
   campaign=Levels.createFreshCampaign();
   Levels.saveLocalCampaign(campaign,null);
   syncTitleTavernBtn();
   startLevel(0,null);
 }

 function Levels_indexOf(snap){
   const m=Levels.getManifest();
   if(m&&snap.levelId){const i=m.levels.findIndex(l=>l.id===snap.levelId);if(i>=0)return i;}
   return snap.levelIndex||campaign.currentLevelIndex||0;
 }
 function resumeFromSnapshot(snap){
   if(snap&&snap.version===2&&snap.campaign){
     campaign=Levels.normalizeCampaign(snap.campaign);
     syncTitleTavernBtn();
     const legacyIdx=Levels.legacyLevelIndex?Levels.legacyLevelIndex(snap):null;
    startLevel(legacyIdx!==null&&legacyIdx!==undefined?legacyIdx:(snap.levelId?Levels_indexOf(snap):(snap.levelIndex||campaign.currentLevelIndex||0)),snap);
   }else if(snap&&snap.version===1){
     campaign=Levels.createFreshCampaign();
     startLevel(0,snap);
   }else{
     startNewCampaign();
   }
 }

 $('begin').onclick=()=>startNewCampaign();
 $('how').onclick=$('help').onclick=()=>{Score.unlock();Score.fx('menu');overlay('guide');};
 $('tavernTitleBtn').onclick=()=>{Score.unlock();Score.fx('menu');tavernReturnTo='title';overlay('tavern');};
 $('endTavernBtn').onclick=()=>{Score.unlock();Score.fx('menu');tavernReturnTo='end';overlay('tavern');};
 $('pause').onclick=$('progress').onclick=pause;
 $('close').onclick=back;$('quit').onclick=home;
 $('primary').onclick=()=>{
   if(dialog==='tavern'){
     if(tavernReturnTo==='mid'){leaveMidTavern();return;}
     const m=Levels.getManifest();
     const lvl=ward&&ward.level;
     const hasNext=Boolean(tavernReturnTo==='end'&&lvl&&m&&m.levels&&lvl.order<m.levels.length);
     if(hasNext)startLevel(lvl.order,null);
     else back();
     return;
   }
   if(mode==='end'&&dialog!=='board'&&dialog!=='account'){
     const m=Levels.getManifest();
     const lvl=ward&&ward.level;
     if(ward&&ward.finish==='won'&&lvl&&m&&m.levels&&lvl.order<m.levels.length){
       startLevel(lvl.order,null);
     }else if(ward&&ward.finish==='lost'&&lvl){
       startLevel(Math.max(0,(lvl.order||1)-1),null);
     }else{
       startNewCampaign();
     }
   }else{
     back();
   }
 };
 shade.addEventListener('click',e=>{if(e.target===shade)back();});
 $('healHud').onclick=()=>{$('healHud').blur();if(mode==='play')heal=true;};
 if($('doorBtn'))$('doorBtn').addEventListener('pointerdown',e=>{
   e.preventDefault();e.stopPropagation();
   if(mode!=='play'||!ward||!ward.nearDoor)return;
   if(ward.tryEnterDoor()==='entered')openMidTavern();
 });
 document.addEventListener('visibilitychange',()=>{if(document.hidden){pause();Score.suspend();}});
 window.addEventListener('blur',()=>{if(mode==='play')pause();reset();});
 document.addEventListener('pointerdown',e=>{
   if(e.pointerType==='touch'&&!touch&&!touchPref)setTouch(true);
   if(!document.hidden)Score.unlock();
 },{capture:true});
 document.addEventListener('contextmenu',e=>e.preventDefault());
 document.addEventListener('keydown',e=>{
   if(e.ctrlKey||e.metaKey||e.altKey)return;
   if(e.target&&(e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA'))return;
   let k=e.code;
   if(k==='Tab')return;
   if(k==='KeyF'&&!dialog&&!e.repeat){expand();return;}
   if(e.target.closest&&e.target.closest('a[download]'))return;
   if(e.target.tagName==='BUTTON'&&['Space','Enter'].includes(k)&&e.target.matches(':focus-visible'))return;
   if(!['Escape','Space','Enter','KeyE','KeyH','KeyB','KeyF','KeyW','KeyA','KeyS','KeyD','KeyJ','KeyM','KeyP','ArrowUp','ArrowDown','ArrowRight','ArrowLeft'].includes(k))return;
   e.preventDefault();
   if(e.repeat)return;
   Score.unlock();
   if(dialog){
     if(k==='Escape'||k==='KeyP'||k==='KeyM'||k==='Enter'||k==='Space'&&dialog!=='lost'&&dialog!=='won'&&dialog!=='account'&&dialog!=='tavern'){
       if(mode==='end'&&dialog!=='account'&&dialog!=='board'&&dialog!=='tavern'){
         if(k==='Enter')$('primary').click();else if(k==='Escape')home();
       }else back();
     }return;
   }
   if(mode==='title'){
     if(k==='Space'||k==='Enter')startNewCampaign();
     return;
   }
   if(mode!=='play')return;
   if(['Escape','KeyP','KeyM'].includes(k)){pause();return;}
   if(k==='KeyE')use=true;
   if(k==='KeyH'||k==='KeyB')heal=true;
   if(k==='Space'||k==='KeyJ')tap=true;
   keys.add(k);
 });
 document.addEventListener('keyup',e=>keys.delete(e.code));
 const joy=$('joystick'),base=$('base'),strike=$('strike');
 function moveStick(e){
   if(e.pointerId!==joyId)return;
   let dx=e.clientX-stickX,dy=e.clientY-stickY,d=Math.hypot(dx,dy);
   if(d>stickR){dx*=stickR/d;dy*=stickR/d;}
   $('stick').style.transform='translate('+dx+'px,'+dy+'px)';
   jx=dx/stickR;jy=dy/stickR;
 }
 joy.onpointerdown=e=>{
   if(joyId!==null||mode!=='play')return;
   joyId=e.pointerId;joy.setPointerCapture(joyId);
   let r=base.getBoundingClientRect();stickX=r.left+r.width/2;stickY=r.top+r.height/2;stickR=r.width*.44;
   moveStick(e);
 };
 joy.onpointermove=moveStick;
 strike.onpointerdown=e=>{
   if(swingId!==null||mode!=='play')return;
   swingId=e.pointerId;strike.setPointerCapture(swingId);strike.classList.add('pressed');tap=true;
 };
 $('bandage').addEventListener('pointerdown',e=>{if(mode==='play'){heal=true;$('bandage').classList.add('pressed');setTimeout(()=>$('bandage').classList.remove('pressed'),150);}});
 canvas.onpointerdown=e=>{
   if(mode!=='play'||e.button!==0||swingId!==null)return;
   swingId=e.pointerId;canvas.setPointerCapture(swingId);click=scene.cursor(e.clientX,e.clientY,ward.p);tap=true;
 };
 function release(e){
   if(joyId===e.pointerId){joyId=null;jx=jy=0;$('stick').style.transform='none';}
   if(swingId===e.pointerId){swingId=null;strike.classList.remove('pressed');if(!tap)click=null;}
 }
 for(let event of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(event,release);
 const pushed=(a,b)=>+(keys.has(a)||keys.has(b));
 function update(dt){
   let dx=pushed('KeyD','ArrowRight')-pushed('KeyA','ArrowLeft')+jx;
   let dy=pushed('KeyS','ArrowDown')-pushed('KeyW','ArrowUp')+jy;
   ward.update(dt,{dx,dy,tap,use,heal,attack:swingId!==null||pushed('Space','KeyJ'),angle:click});
   tap=use=heal=false;if(swingId===null)click=null;
   if(ward.doorRequest){
     const req=ward.doorRequest;ward.doorRequest=null;
     if(req==='entered'){openMidTavern();return;}
   }
   if(ward.ready){
     mode='end';Score.damp(true);Score.fx(ward.finish==='won'?'win':'fail');
     syncTitleTavernBtn();
     overlay(ward.finish);
     if(typeof Cloud!=='undefined')Cloud.onRunEnd(ward);
   }
 }
 function frame(now){
    let dt=Math.min(.09,(now-last)/1000);last=now;
    if(mode==='title'){if(now-clicked>32){scene.title(now/1000);clicked=now;}}
    else if(mode==='play'){
      acc+=Math.max(0,dt);
      while(acc>=1/90&&mode==='play'){acc-=1/90;update(1/90);}
      hud();scene.world(ward,touch);syncDoorBtn();
    }
    requestAnimationFrame(frame);
 }

 // Preload manifest & any saved local campaign
 Levels.loadManifest().then(()=>{
   const local=Levels.loadLocalCampaign();
   if(local&&local.campaign){
     campaign=local.campaign;
     syncTitleTavernBtn();
   }
   if(typeof Cloud!=='undefined')Cloud.renderAccountBar();
 }).catch(console.error);

 if(typeof Cloud!=='undefined'){
   Cloud.init({
     onResume:(snap)=>resumeFromSnapshot(snap),
     onOpenDialog:(t)=>{Score.unlock();Score.fx('menu');overlay(t);},
     onSaveLoaded:(save)=>{
       if(save&&save.snapshot&&save.snapshot.version===2&&save.snapshot.campaign){
         campaign=Levels.normalizeCampaign(save.snapshot.campaign);
         syncTitleTavernBtn();
       }
     }
   });
 }
 audioState();imageFit();requestAnimationFrame(frame);
})();
