'use strict';
(()=>{
 const $=id=>document.getElementById(id),game=$('game'),audio=$('audio'),canvas=$('screen'),panel=$('panel'),shade=$('shade');
 let touchPref=false;
 let mode='title',dialog='',ward=null,touch=navigator.maxTouchPoints>0||matchMedia('(pointer:coarse)').matches,muted=false;
 let keys=new Set(),joyId=null,jx=0,jy=0,swingId=null,stickX=0,stickY=0,stickR=1,click=null,tap=false,use=false,heal=false,item=null,special=null;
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
    const totalE=ward.goalEnemyCount?ward.goalEnemyCount():ward.enemies.length,totalB=ward.requiredChestCount?ward.requiredChestCount():ward.boxes.length;
    const compNames=(ward.companions||[]).map(c=>c.def.name).join(' · ');
    const kills=ward.goalKills?ward.goalKills():p.kills;
    const reqLooted=ward.requiredLooted?ward.requiredLooted():p.looted;
    const tag=[p.hp,p.maxHp,p.xp,p.partyLevel,p.gold,p.cloth,kills,totalE,reqLooted,totalB,!!ward.near&&!ward.target,compNames].join('/');
    if(prevUi!==tag){
      prevUi=tag;
      Art.hearts(p.hp,p.maxHp);
      $('xpHud').textContent='Lv'+p.partyLevel+' · '+p.xp;
      $('gold').textContent=p.gold;
      $('cloth').textContent=p.cloth;
      $('kills').textContent=kills+'/'+totalE;
      $('loot').textContent=reqLooted+'/'+totalB;
      $('kills').parentNode.classList.toggle('done',kills===totalE);
      $('loot').parentNode.classList.toggle('done',reqLooted>=totalB);
      const pHud=$('partyHud');
      if(pHud){
        if(compNames){pHud.textContent='With: '+compNames;pHud.hidden=false;}
        else{pHud.hidden=true;}
      }
      let open=ward.near&&!ward.target;
      Art.set($('strike').firstElementChild,open?'chest':'sword');
      $('strike').setAttribute('aria-label',open?'Open chest':'Swing sword');
    }
    quickHud();bossHud();compHud();playerDownHud();
    if(typeof RPGUI!=='undefined'){RPGUI.updateHud5e(ward);if(mode==='play'&&!dialog)RPGUI.renderSpecialBar(ward,(id)=>{special=id;});else if($('specBar'))$('specBar').hidden=true;}
    if(ward.t>noteEnd)$('banner').hidden=true;
    if(ward.t>locEnd||ward.active)$('location').hidden=true;
    else $('location').style.opacity=limit((locEnd-ward.t)*2,0,1);
 }

 /* ---------- mod19: Kaldreth downed status banner ---------- */
 let playerDownSig='';
 function playerDownHud(){
   const el=$('playerDownBanner');if(!el||!ward)return;
   const p=ward.p;
   if(!p.downed||ward.ending){if(playerDownSig!==''){playerDownSig='';el.hidden=true;}return;}
   const plan=ward.playerRescue;
   const txt='Kaldreth is DOWN! '+(plan&&ward.rescueText?ward.rescueText(plan):'')+'  ·  Death saves '+(p.dsS||0)+'✓ '+(p.dsF||0)+'✗';
   if(txt!==playerDownSig){playerDownSig=txt;el.textContent=txt;}
   el.hidden=false;
 }

 /* ---------- mod17: companion HP chips + contextual Revive pill ---------- */
 let compChipSig='';
 const compShortName=(u)=>u.isSec?'SecUnit':(u.def.name==='Thorne Thunderhoof'?'Thorne':u.def.name==='One of Many'?'Many':u.def.name==='Cog & SecUnit'?'Cog':u.def.name);
 function compUnits(){
   if(!ward||!ward.compName)return [];
   const list=(ward.companions||[]).map(c=>({u:c,id:c.id,isSec:false}));
   if(ward.secUnit)list.push({u:ward.secUnit,id:'secunit',isSec:true});
   return list;
 }
 function compHud(){
   const box=$('compChips');if(!box)return;
   const units=compUnits();
   if(!units.length){
     if(compChipSig!==''){compChipSig='';box.hidden=true;box.textContent='';}
   }else{
   const sig=units.map(({u,id})=>[id,u.hp,u.maxHp,u.downed?1:0,u.offline?1:0,u.critical?1:0,u.stabilized?1:0,u.temp||0].join(':')).join('|');
   if(sig!==compChipSig){
     compChipSig=sig;
     box.hidden=false;box.textContent='';
     for(const {u,id,isSec} of units){
       const down=Boolean(u.downed||u.offline);
       const b=document.createElement('button');b.type='button';
       b.className='comp-chip'+(down?' down':'')+(u.critical?' crit':'');
       b.dataset.id=id;
       b.style.setProperty('--c',isSec?'#5ce1e6':(u.def.color||'#b48cff'));
       const nm=document.createElement('span');nm.className='cc-n';nm.textContent=compShortName({...u,isSec});
       const bar=document.createElement('i');bar.className='cc-bar';
       const fill=document.createElement('s');fill.style.width=Math.round(100*Math.max(0,u.hp)/Math.max(1,u.maxHp))+'%';bar.appendChild(fill);
       const hp=document.createElement('em');hp.className='cc-hp';
       hp.textContent=down?(isSec?'OFF':u.critical?'CRIT':'DOWN'):(u.hp+'/'+u.maxHp);
       b.append(nm,bar,hp);
       const injured=down||u.hp<u.maxHp;
       b.title=down?'Tap to revive '+nm.textContent+' with a bandage (or stand close and press E)':'Tap to share a bandage with '+nm.textContent;
       b.setAttribute('aria-label',nm.textContent+' '+u.hp+' of '+u.maxHp+' HP'+(down?' downed':''));
       b.classList.toggle('injured',injured);
       box.appendChild(b);
     }
   }
   }
   const rp=$('revivePill');
   if(rp){
     const dn=ward.downedNear&&ward.p.hp>0&&!ward.ending?ward.downedNear():null;
     const sd=!dn&&ward.nearSightDoor&&ward.p.hp>0&&!ward.ending?ward.nearSightDoor:null;
     if(!dn&&!sd){rp.hidden=true;rp.dataset.mode='';}
     else if(dn){
       rp.hidden=false;rp.dataset.mode='revive';
       const rc=ward.reviveChannel;
       const txt=rc&&rc.target===dn?'Reviving '+ward.compName(dn)+'…':(ward.p.cloth>0?'✚ Revive '+ward.compName(dn)+' · Bandage [E]':'✚ Field Revive '+ward.compName(dn)+' [E]');
       if(rp.textContent!==txt)rp.textContent=txt;
     }else{
       rp.hidden=false;rp.dataset.mode='door';
       const dn2=sd.name||'Heavy Door';
       const txt=touch?('Tap: Open '+dn2):('Open '+dn2+' [E]');
       if(rp.textContent!==txt)rp.textContent=txt;
     }
   }
 }
 $('compChips')&&$('compChips').addEventListener('pointerdown',e=>{
   const b=e.target.closest('.comp-chip');if(!b||mode!=='play'||!ward)return;
   e.preventDefault();e.stopPropagation();
   ward.chipHeal(b.dataset.id);compChipSig='';
 });
 $('revivePill')&&$('revivePill').addEventListener('pointerdown',e=>{
   e.preventDefault();e.stopPropagation();
   if(mode!=='play'||!ward)return;
   if($('revivePill').dataset.mode==='door')ward.tryInteract5e();
   else ward.tryReviveInteract();
 });

 /* ---------- quick-action bar (buff consumables never auto-consume), buff chips, boss bar ---------- */
 let quickBuilt='',quickState={};
 function consumables(){return (Levels.getConsumables&&Levels.getConsumables())||[];}
 function buildQuick(){
   const list=consumables(),sig=list.map(d=>d.id).join(',');
   if(sig===quickBuilt)return;
   quickBuilt=sig;quickState={};
   const bar=$('quick');bar.textContent='';
   list.forEach((d,i)=>{
     const b=document.createElement('button');b.type='button';b.className='qslot';b.dataset.id=d.id;
     b.style.setProperty('--c',d.color||'#ffe0a0');
     b.setAttribute('aria-label',d.name+' (key '+(i+1)+')');b.title=d.name+' ['+(i+1)+']: '+(d.desc||'');
     const ic=document.createElement('i');
     const src=Art.pics[d.icon]||Art.pics.wrap;const cv=Art.mk(src.width,src.height);cv.getContext('2d').drawImage(src,0,0);ic.appendChild(cv);
     const k=document.createElement('span');k.className='qk';k.textContent=String(d.slot||i+1);
     const n=document.createElement('b');n.className='qn';n.textContent='0';
     const sec=document.createElement('em');sec.className='qs';
     const bar2=document.createElement('u');bar2.className='qbar';bar2.appendChild(document.createElement('s'));
     b.append(ic,k,n,sec,bar2);
     b.addEventListener('pointerdown',e=>{
       e.preventDefault();e.stopPropagation();
       if(mode!=='play')return;
       item=d.id;b.classList.add('pressed');setTimeout(()=>b.classList.remove('pressed'),150);
     });
     bar.appendChild(b);
   });
 }
 function quickHud(){
   if(!ward)return;
   buildQuick();
   const list=consumables(),chips=[];
   for(const d of list){
     const b=$('quick').querySelector('[data-id="'+d.id+'"]');if(!b)continue;
     const n=d.id==='bandage'?ward.p.cloth:Levels.getItemCount(campaign,d.id);
     const left=d.kind==='buff'?(ward.buffs[d.id]||0):0,pct=left>0?Math.round(100*left/d.duration):0;
     const key=n+'/'+Math.ceil(left)+'/'+pct;
     if(quickState[d.id]!==key){
       quickState[d.id]=key;
       b.querySelector('.qn').textContent=n;
       b.classList.toggle('empty',n<=0&&left<=0);b.classList.toggle('active',left>0);
       b.querySelector('.qs').textContent=left>0?Math.ceil(left)+'s':'';
       b.querySelector('.qbar s').style.width=pct+'%';
       b.setAttribute('aria-disabled',String(n<=0));
     }
     if(left>0)chips.push([d,left]);
   }
   const ck=chips.map(([d,l])=>d.id+Math.ceil(l)).join('|');
   if(ck!==quickState._chips){
     quickState._chips=ck;
     const box=$('buffChips');box.textContent='';
     for(const [d,l] of chips){
       const c=document.createElement('span');c.className='chip';c.style.setProperty('--c',d.color||'#fff');
       c.textContent=(d.short||d.name)+' '+Math.ceil(l)+'s';box.appendChild(c);
     }
     box.hidden=!chips.length;
   }
 }
 let bossWonUntil=0;
 function bossHud(){
   const bar=$('bossBar'),b=ward&&ward.boss;
   if(!b||mode==='cutscene'){bar.hidden=true;return;}
   if(ward.bossDown){
     if(!bossWonUntil)bossWonUntil=performance.now()+5200;
     if(performance.now()>bossWonUntil){bar.hidden=true;return;}
     bar.hidden=false;bar.classList.add('won');
     $('bossName').textContent='VICTORY';$('bossTitle').textContent=ward.bossDown.name+' defeated · '+ward.bossDown.coins+' coins · '+ward.bossDown.xp+' XP';
     $('bossPhase').textContent='';$('bossFill').style.width='0%';if($('bossIntent')){$('bossIntent').textContent='';$('bossIntent').hidden=true;}return;
   }
   bossWonUntil=0;
   if(b.kind!=='rat_king'&&!b.wake&&!b.act){bar.hidden=true;return;}
   bar.hidden=false;bar.classList.remove('won');
   $('bossName').textContent=b.name;$('bossTitle').textContent=b.title||'';
   $('bossPhase').textContent=b.kind==='rat_king'?(b.rkPhase===2?'Phase II · Exposed':'Phase I · Armored'):('Phase '+(b.phaseIdx+1)+'/'+b.phases.length);
   $('bossFill').style.width=Math.max(0,Math.round(100*b.hp/b.max))+'%';
   const intentEl=$('bossIntent');
   if(intentEl){const it=ward.bossIntent?ward.bossIntent():'';intentEl.textContent=it;intentEl.hidden=!it;}
   bar.classList.toggle('shield',b.inv>0);
 }

 /* ---------- boss cut-scene overlay ---------- */
 let cs=null;
 function portraitFor(line,lvl){
   if(line.portrait){
     const img=document.createElement('img');
     img.src=line.portrait;img.alt=line.speaker||'';img.className='cs-custom-art';
     return img;
   }
   const spr=line.who==='boss'?(lvl.boss.sprite||('boss_'+lvl.boss.id)):null;
   let name=spr;
   if(line.who==='party'){
     const comps=(ward&&ward.companions||[]).map(c=>c.def);
     const hit=comps.find(d=>line.speaker&&d.name&&line.speaker.indexOf(d.name.split(' ')[0])===0)||Levels.getCompanionDef&&Object.values(Levels.getManifest().companions||{}).find(d=>line.speaker&&line.speaker.indexOf(d.name.split(' ')[0])===0);
     name=hit?hit.sprite:'herofront00';
   }
   if(!name||line.who==='narrator')name=lvl.boss.sprite||('boss_'+lvl.boss.id);
   return Art.portrait(name,96,104);
 }
 const CS_SEEN_KEY='kaldreth_cutscenes_seen_v1';
 function cutsceneSeen(id){try{return (JSON.parse(localStorage.getItem(CS_SEEN_KEY)||'[]')||[]).includes(id);}catch{return false;}}
 function markCutsceneSeen(id){try{const a=JSON.parse(localStorage.getItem(CS_SEEN_KEY)||'[]')||[];if(!a.includes(id)){a.push(id);localStorage.setItem(CS_SEEN_KEY,JSON.stringify(a));}}catch{}}
 function startCutscene(lvl){
   const c=lvl.cutscene,bd=c.backdrop||{};
   const lines=c.lines.slice();
   cs={lvl,i:0,chars:0,full:false,done:false,lines};
   if(typeof AI!=='undefined'&&lvl.boss){
     // Companion-aware AI taunt: instant offline line now, swapped for the live one if it lands before it is read.
     const t=AI.taunt(lvl),line={speaker:lvl.boss.name,who:'boss',portrait:lvl.boss.kind==='rat_king'?'/assets/img/jj-rat-king.webp':undefined,text:t.first.text};
     const at=lines.length&&lines[lines.length-1].who==='party'?lines.length-1:lines.length;
     lines.splice(at,0,line);
     t.live.then(d=>{if(d&&d.text&&cs&&cs.lines===lines&&cs.i<lines.indexOf(line))line.text=d.text;}).catch(()=>{});
   }
   const el=$('cutscene');
   el.style.setProperty('--bgt',bd.top||'#1a1a2e');el.style.setProperty('--bgb',bd.bottom||'#05060d');el.style.setProperty('--acc',bd.accent||'#ffc164');
   $('csTitle').textContent=c.title||lvl.boss.name;$('csSub').textContent=c.subtitle||lvl.title;
   $('csSource').textContent=c.source?('Source: '+c.source):'';
   mode='cutscene';reset();el.hidden=false;$('hud').hidden=true;Score.damp(true);Score.fx('sting');
   showLine();
 }
 function showLine(){
   const l=cs.lines[cs.i];cs.chars=0;cs.full=false;
   $('csSpeaker').textContent=l.speaker||'';$('csBox').dataset.who=l.who||'narrator';
   const pt=$('csPortrait');pt.textContent='';pt.appendChild(portraitFor(l,cs.lvl));
   $('csText').textContent='';
   $('csNext').textContent=cs.i>=cs.lines.length-1?'Fight!':'Next';
 }
 function csTick(dt){
   if(!cs||cs.full)return;
   const l=cs.lines[cs.i];cs.chars+=dt*62;
   const n=Math.min(l.text.length,Math.floor(cs.chars));
   $('csText').textContent=l.text.slice(0,n);
   if(n>=l.text.length)cs.full=true;
 }
 function advanceCutscene(){
   if(!cs||mode!=='cutscene')return;
   const lines=cs.lines,l=lines[cs.i];
   if(!cs.full){cs.chars=l.text.length;cs.full=true;$('csText').textContent=l.text;return;}
   Score.fx('menu');
   if(cs.i>=lines.length-1){endCutscene();return;}
   cs.i++;showLine();
 }
 function endCutscene(){
   if(!cs)return;
   const lvl=cs.lvl;cs=null;markCutsceneSeen(lvl.id);
   $('cutscene').hidden=true;$('hud').hidden=false;
   mode='play';reset();prevUi='';last=performance.now();Score.damp(false);Score.fx('start');
   if(ward){say('Defeat '+lvl.boss.name+'! Watch the red warnings.',3.4);if(typeof AI!=='undefined')AI.onBossFightStart();}
 }
 $('csSkip').addEventListener('pointerdown',e=>e.stopPropagation());
 $('csSkip').onclick=e=>{e.stopPropagation();if(mode==='cutscene')endCutscene();};
 $('cutscene').addEventListener('pointerdown',e=>{if(e.target.id==='csSkip')return;e.preventDefault();});
 $('cutscene').addEventListener('click',e=>{if(e.target.id==='csSkip')return;advanceCutscene();});

 function reset(){
   keys.clear();jx=jy=0;joyId=swingId=click=null;tap=use=heal=false;item=null;special=null;
   if(ward)ward.doorRequest=null;
   $('stick').style.transform='none';$('strike').classList.remove('pressed');acc=0;
 }

 function purseHtml(){
   return '<span>Coins: <b>'+campaign.coins+'</b></span><span>Bandages: <b>'+campaign.cloth+'</b></span><span>Tonics: <b>'+(campaign.items.haste||0)+'</b></span><span>Elixirs: <b>'+(campaign.items.might||0)+'</b></span><span>Salves: <b>'+(campaign.items.ward||0)+'</b></span><span>Slots: <b>'+campaign.activeCompanions.length+'/'+campaign.maxCompanionSlots+'</b></span>';
 }
 let bountyTxt='';
 function bountyHud(){
   const t=AI.bountyChip(),b=$('bountyHud');
   if(!b||t===bountyTxt)return;
   bountyTxt=t;b.textContent=t;b.hidden=!t;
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
   purse.innerHTML=purseHtml();
   head.append(keeper,flav,purse);
   body.appendChild(head);

   // Tabs
   const tabs=document.createElement('div');tabs.className='tavern-tabs';
   const tabDefs=[['companions','Companions'],['buy','Buy Goods'],['sell','Sell Loot']];
   if(typeof AI!=='undefined')tabDefs.push(['talk','Talk / Rumors'],['riddle','Planar Riddle'],['bounty','Bounty Board']);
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
         const vit=(campaign.compHp&&campaign.compHp[cid])||null;
         const hpTag=document.createElement('small');hpTag.className='tavern-hp';
         hpTag.textContent=!vit?'HP: full (rested)':(vit[1]>0||vit[0]<=0)?'HP: 0 · DOWNED'+(vit[1]===3?' (critical)':'')+' · revived by rest':'HP: '+vit[0]+(isActive?'':' · resting');
         hpTag.classList.toggle('down',Boolean(vit&&(vit[1]>0||vit[0]<=0)));
         const row=document.createElement('div');row.className='tavern-row'+(isActive?' active-comp':'');
         const icon=Art.portrait(def.sprite,48,44);icon.className='tavern-portrait';
         const info=document.createElement('div');info.className='tavern-info';
         const nm=document.createElement('strong');nm.textContent=def.name+' — '+def.title;
         const ab=document.createElement('small');
         ab.textContent=def.abilityName+' (Tier '+(campaign.partyLevel+upgRank)+(upgRank?' · Upgraded':'')+') — '+def.abilityDesc;
         info.append(nm,ab,hpTag);
         if(cid==='cog'){
           const sv=(campaign.compHp&&campaign.compHp.secunit)||null;
           const sec=document.createElement('small');sec.className='tavern-hp';
           sec.textContent=!sv?'SecUnit HP: full':(sv[1]>0||sv[0]<=0)?'SecUnit: OFFLINE · 0 HP · repaired by rest':'SecUnit HP: '+sv[0];
           info.appendChild(sec);
         }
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
       nm.textContent=item.name+(item.maxRank&&item.kind!=='slot'?' ('+rank+'/'+item.maxRank+')':'')+(item.consumable?' · you have '+Levels.getItemCount(campaign,item.consumable):'');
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
         if(typeof RPGUI!=='undefined')RPGUI.renderTitleDifficulty(campaign,(id)=>switchDifficulty(id,false));
   if(typeof Cloud!=='undefined')Cloud.renderAccountBar();
       };
       row.append(info,btn);
       list.appendChild(row);
     }
   }else if(tavernTab==='talk'||tavernTab==='riddle'||tavernTab==='bounty'){
     AI.renderTab(tavernTab,list,{
       campaign,tavern,fx:Score.fx,
       status:(msg)=>{tavernStatus=msg;statusMsg.textContent=msg;},
       rerender:()=>renderTavern(),
       refreshHead:()=>{
         const pe=document.querySelector('.tavern-purse'),ke=document.querySelector('.tavern-keeper');
         if(pe)pe.innerHTML=purseHtml();
         if(ke)ke.textContent='Keeper: '+tavern.keeper+' · Party Lv '+campaign.partyLevel+' ('+campaign.xp+' XP)';
         if(typeof Cloud!=='undefined')Cloud.renderAccountBar();
       }
     });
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
         if(typeof AI!=='undefined')AI.attachLore(info,tid,def.name);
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
   dialog=type;
   if(typeof Telemetry!=='undefined'&&type)Telemetry.crumb('overlay','open '+type,{mode});reset();shade.hidden=!type;
   game.classList.toggle('modal-open',Boolean(type));
   if(type&&typeof AI!=='undefined')AI.hideStrip();
   if(type){
     if($('rollPill'))$('rollPill').hidden=true;
     if($('specBar'))$('specBar').hidden=true;
     if($('revivePill'))$('revivePill').hidden=true;
     if($('doorBtn'))$('doorBtn').hidden=true;
   }
   $('home').inert=!!type;$('hud').inert=!!type;document.querySelector('nav').inert=!!type;
   panel.classList.remove('paused','account-dialog','tavern-dialog');
   if(!type){if(document.activeElement)document.activeElement.blur();return;}
   const guide=type==='guide',paused=type==='pause',won=type==='won',end=won||type==='lost',acct=type==='account',board=type==='board',tavern=type==='tavern',rpg=type==='rpg';
   $('close').hidden=end;
   $('guide').hidden=!guide;$('result').hidden=!end;$('accountBlock').hidden=!acct;$('boardBlock').hidden=!board;$('tavernBlock').hidden=!tavern;if($('rpgBlock'))$('rpgBlock').hidden=!rpg;
   $('mapblock').hidden=!paused;
   if(paused)panel.classList.add('paused');
   if(acct)panel.classList.add('account-dialog');
   if(tavern||rpg)panel.classList.add('tavern-dialog');

   $('secondary').hidden=guide||acct||board||tavern||rpg;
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
     rpg?'Kaldreth · 5e Sheet':
     paused?(lvl?lvl.title:'Sigil'):
     won?(lvl&&lvl.winTitle?lvl.winTitle:'Area cleared'):
     (lvl&&lvl.loseTitle?lvl.loseTitle:'Kaldreth fell');

   if(tavern){
     renderTavern();
     $('primary').textContent=tavernReturnTo==='mid'?'Return to '+((lvl&&lvl.title)||'the map'):tavernReturnTo==='end'&&hasNext?('Enter '+m.levels[nextIdx].title):'Back';
   }else if(rpg){
     if(typeof RPGUI!=='undefined')RPGUI.renderSheetModal(campaign,ward,switchDifficulty,()=>{prevUi='';if(ward)hud();});
     $('primary').textContent=mode==='title'?'Back':'Resume';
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
     const a=Math.max(0,(ward.goalEnemyCount?ward.goalEnemyCount():ward.enemies.length)-(ward.goalKills?ward.goalKills():ward.p.kills)),b=(ward.requiredChestCount?ward.requiredChestCount():ward.boxes.length)-(ward.requiredLooted?ward.requiredLooted():ward.p.looted),goals=[];
     if(a)goals.push('Defeat '+a+(a===1?' enemy':' enemies'));
     if(b)goals.push((a?'open ':'Open ')+b+(b===1?' chest':' chests'));
     document.querySelector('.mission').textContent=goals.length?(goals.join(' and ')+' to clear '+(lvl?lvl.title:'this area')+'.'):'Area cleared!';
   }
   if(end&&ward){
     const rkSp=$('ratKingSpoils');
     if(rkSp){
       rkSp.hidden=!(won&&ward.ratKingSpoils);
       if(!rkSp.hidden&&typeof Art!=='undefined'&&Art.pics){
         if($('crownSpoilIcon')&&Art.pics.circlet)Art.set($('crownSpoilIcon'),'circlet');
         if($('keyArt')&&Art.pics.portal)Art.set($('keyArt'),'portal');
       }
     }
     $('story').textContent=won?(lvl&&lvl.winStory?lvl.winStory:'Area cleared!'):(lvl&&lvl.loseStory?lvl.loseStory:'Try stepping aside when an enemy prepares to strike.');
     const notices=$('unlockNotices');
     notices.textContent='';
     const msgs=[];
     if(won&&ward.newlyRecruited)msgs.push('Companion Joined: '+ward.newlyRecruited.name+' ('+ward.newlyRecruited.title+')');
     if(won&&ward.newlyUnlockedTavern)msgs.push('Tavern Unlocked: '+ward.newlyUnlockedTavern.name+' — trade goods & switch companions!');
     if(won&&ward.bossDown)msgs.push('Boss defeated: '+ward.bossDown.name+(ward.bossDown.cache.length?' · Cache: '+ward.bossDown.cache.join(', '):''));
     if(msgs.length){
       for(const txt of msgs){
         const d=document.createElement('div');d.className='unlock-pill';d.textContent=txt;notices.appendChild(d);
       }
       notices.hidden=false;
     }else{notices.hidden=true;}
     const counts=[
       (ward.goalKills?ward.goalKills():ward.p.kills)+'/'+(ward.goalEnemyCount?ward.goalEnemyCount():ward.enemies.length),
       (ward.requiredLooted?ward.requiredLooted():ward.p.looted)+'/'+(ward.requiredChestCount?ward.requiredChestCount():ward.boxes.length),
       ward.p.xp+' XP',
       ward.p.gold+'c'
     ];
     document.querySelectorAll('.totals b').forEach((el,i)=>{if(counts[i]!==undefined)el.textContent=counts[i];});
   }
   for(const bid of ['guide','mapblock','result','tavernBlock','accountBlock','rpgBlock','boardBlock']){const el=$(bid);if(el)el.scrollTop=0;}
   panel.scrollTop=0;panel.focus({preventScroll:true});
 }

 function pause(){
   if(mode!=='play'||ward.ending)return;
   mode='pause';Score.damp(true);overlay('pause');
 }
 function back(){
   if(dialog==='rpg'){
     if(mode==='pause'&&ward){mode='play';overlay('');reset();prevUi='';last=performance.now();Score.damp(false);syncDoorBtn();}
     else if(mode==='end'&&ward)overlay(ward.finish);
     else overlay('');
     return;
   }
   if(dialog==='guide'||dialog==='account'||dialog==='board'||dialog==='tavern'){
     if(dialog==='tavern'&&(tavernReturnTo==='mid'||midTavern)){leaveMidTavern();return;}
     if(mode==='pause')overlay('pause');
     else if(mode==='end'&&ward)overlay(ward.finish);
     else{overlay('');$('help').focus({preventScroll:true});}
   }else if(dialog==='pause'){
     mode='play';overlay('');last=performance.now();Score.damp(false);
   }
 }
 // Mid-level tavern / camp visit: pause the live map, keep everything intact, resume cleanly clear of the door.
 function openMidTavern(){
   if(mode!=='play'||!ward||!ward.door||!ward.level.tavern||ward.doorCooldown>0)return;
   ward.doorRequest=null;
   midTavern=ward.level.tavern;
   if(ward.restParty)ward.restParty();
   tavernReturnTo='mid';tavernStatus=(ward.level.tavern.kind==='camp'?'Camp':'Tavern')+' rest: Kaldreth\'s companions and SecUnit are fully healed.';
   mode='pause';reset();Score.damp(true);Score.fx('door');
   overlay('tavern');
 }
 function leaveMidTavern(){
   midTavern=null;tavernReturnTo='title';
   if(typeof Autosave!=='undefined')setTimeout(()=>Autosave.saveNow('tavern-exit'),0);
   if(ward){
     ward.p.gold=campaign.coins;ward.p.cloth=campaign.cloth;
     ward.p.xp=campaign.xp;ward.p.partyLevel=campaign.partyLevel;
     if(ward.exitDoorSafely)ward.exitDoorSafely();
     else{ward.syncCompanions();ward.p.inv=Math.max(ward.p.inv,.6);}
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
   // mod27: keep the latest run state when leaving to the title screen.
   if(typeof Autosave!=='undefined'&&ward&&mode!=='title')Autosave.saveNow('quit');
   mode='title';overlay('');ward=null;cs=null;$('cutscene').hidden=true;$('bossBar').hidden=true;game.classList.add('title');
   $('home').hidden=$('backdrop').hidden=false;$('pause').hidden=$('hud').hidden=true;
   syncTitleTavernBtn();
   if(typeof RPGUI!=='undefined')RPGUI.renderTitleDifficulty(campaign,(id)=>switchDifficulty(id,false));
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
     midTavern=null;cs=null;$('cutscene').hidden=true;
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
       locEnd=2.0;   // mod7: ward title fades swiftly
     }
     prevUi='';noteEnd=0;
     $('banner').hidden=true;locEl.hidden=false;
     imageFit();hud();last=performance.now();Score.start();Score.fx('start');
     const fresh=!(resumeSnap&&!resumeSnap.campaignOnly&&resumeSnap.t>1);
     // mod7: a boss cut-scene plays once per boss map; after it was watched or skipped, repeat visits go straight to the fight.
     const cutsceneMap=Boolean(lvl.isBossMap&&lvl.cutscene&&lvl.boss&&fresh&&!cutsceneSeen(lvl.id));
     if(cutsceneMap)startCutscene(lvl);
     if(typeof Telemetry!=='undefined')Telemetry.crumb('map_load',lvl.id||'map',{order:lvl.order||1,diff:campaign.difficulty||'standard',resumed:Boolean(resumeSnap)});
     if(typeof AI!=='undefined')AI.onMapStart(lvl,cutsceneMap);
   }catch(err){
     console.error(err);
     if(typeof Telemetry!=='undefined')Telemetry.captureError(err,'js_error',{phase:'startLevel',levelIndex});
     $('begin').querySelector('span').textContent='Retry';
   }finally{
     waiting=false;
   }
 }

 function startNewCampaign(diffOverride){
   const diff=diffOverride||(campaign&&campaign.difficulty)||'standard';
   campaign=Levels.createFreshCampaign();
   campaign.difficulty=diff;
   Levels.saveLocalCampaign(campaign,null);
   if(typeof Autosave!=='undefined')Autosave.clear();   // mod27: a new game abandons the old autosave
   syncTitleTavernBtn();
   if(typeof RPGUI!=='undefined')RPGUI.renderTitleDifficulty(campaign,(id)=>switchDifficulty(id,false));
   startLevel(0,null);
 }

 function switchDifficulty(newDiff,fromInGame){
   if(!newDiff||(campaign&&campaign.difficulty===newDiff&&!fromInGame))return;
   const hasProgress=fromInGame||(campaign&&(campaign.xp>0||campaign.completedLevels.length>0||campaign.coins>0));
   if(hasProgress){
     const label=typeof RPG5E!=='undefined'?RPG5E.getDifficulty(newDiff).label:newDiff;
     if(!window.confirm('Switching difficulty to '+label+' starts a fresh new game. Continue?'))return;
     startNewCampaign(newDiff);
     return;
   }
   campaign.difficulty=newDiff;
   Levels.saveLocalCampaign(campaign,null);
   if(typeof RPGUI!=='undefined')RPGUI.renderTitleDifficulty(campaign,(id)=>switchDifficulty(id,false));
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
 $('tavernTitleBtn').onclick=()=>{Score.unlock();Score.fx('menu');tavernReturnTo='title';campaign.compHp={};Levels.saveLocalCampaign(campaign);overlay('tavern');};
 $('endTavernBtn').onclick=()=>{Score.unlock();Score.fx('menu');tavernReturnTo='end';campaign.compHp={};if(ward&&ward.restParty)ward.restParty();Levels.saveLocalCampaign(campaign);overlay('tavern');};
 $('pause').onclick=$('progress').onclick=pause;
 $('close').onclick=back;$('quit').onclick=home;
 $('primary').onclick=()=>{
   if(dialog==='tavern'){
     if(tavernReturnTo==='mid'||midTavern){leaveMidTavern();return;}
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
 if($('charBtn'))$('charBtn').onclick=()=>{if(mode==='play'){mode='pause';reset();Score.damp(true);overlay('rpg');}};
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
   const dm=/^(Digit|Numpad)([1-4])$/.exec(k);
   if(!['Escape','Space','Enter','KeyE','KeyH','KeyB','KeyF','KeyW','KeyA','KeyS','KeyD','KeyJ','KeyM','KeyP','KeyC','KeyQ','KeyR','KeyV','ArrowUp','ArrowDown','ArrowRight','ArrowLeft'].includes(k)&&!dm)return;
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
   if(mode==='cutscene'){
     if(k==='Space'||k==='Enter')advanceCutscene();else if(k==='Escape')endCutscene();
     return;
   }
   if(mode!=='play')return;
   if(dm){const d=consumables()[Number(dm[2])-1];if(d)item=d.id;return;}
   if(['Escape','KeyP','KeyM'].includes(k)){pause();return;}
   if(k==='KeyC'){mode='pause';reset();Score.damp(true);overlay('rpg');return;}
   if(k==='KeyQ'||k==='KeyR'||k==='KeyV'){
     const idx=k==='KeyQ'?0:(k==='KeyR'?1:2);
     const eq=typeof RPG5E!=='undefined'?RPG5E.ensureRpg(campaign).equippedAttacks:[];
     if(eq[idx])special=eq[idx];
     return;
   }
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
   ward.update(dt,{dx,dy,tap,use,heal,item,attack:swingId!==null||pushed('Space','KeyJ'),angle:click});
   tap=use=heal=false;item=null;if(swingId===null)click=null;
   if(ward.doorRequest){
     const req=ward.doorRequest;ward.doorRequest=null;
     if(req==='entered'){openMidTavern();return;}
   }
   if(ward.ready){
     mode='end';Score.damp(true);Score.fx(ward.finish==='won'?'win':'fail');
     if(typeof Telemetry!=='undefined')Telemetry.crumb('mode_change','end:'+ward.finish,{kills:ward.p.kills,looted:ward.p.looted});
     syncTitleTavernBtn();
     overlay(ward.finish);
     if(typeof Cloud!=='undefined')Cloud.onRunEnd(ward);
   }
 }
 function frame(now){
    requestAnimationFrame(frame);
    const rawDtMs=last?now-last:0;
    let dt=Math.min(.09,Math.max(0,rawDtMs)/1000);last=now;
    if(typeof Telemetry!=='undefined')Telemetry.heartbeat(mode,rawDtMs);
    try{
      if(mode==='title'){if(now-clicked>32){scene.title(now/1000);clicked=now;}}
      else if(mode==='cutscene'){csTick(dt);scene.world(ward,touch);}
      else if(mode==='play'){
        acc+=Math.max(0,dt);
        while(acc>=1/90&&mode==='play'){acc-=1/90;update(1/90);}
        hud();scene.world(ward,touch);syncDoorBtn();
        if(typeof AI!=='undefined'){AI.tick();bountyHud();}
      }
    }catch(err){
      console.error('Game loop error:',err);
      if(typeof Telemetry!=='undefined')Telemetry.captureError(err,'raf_tick');
    }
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
 if(typeof AI!=='undefined')AI.init({
   campaign:()=>campaign,ward:()=>ward,manifest:()=>Levels.getManifest(),mode:()=>mode,
   say:(s,sec)=>{if(ward)say(s,sec);},fx:(n)=>Score.fx(n),compDef:(id)=>Levels.getCompanionDef(id),
   levelTitleById:(id)=>{const m=Levels.getManifest();const l=m&&m.levels&&m.levels.find(x=>x.id===id);return l?l.title:'';}
 });
 if(/[?&]qa=1/.test(location.search))window.__qa={AI:typeof AI!=='undefined'?AI:null,RPG5E:typeof RPG5E!=='undefined'?RPG5E:null,RPGUI:typeof RPGUI!=='undefined'?RPGUI:null,overlay,switchDifficulty,start:(i,s)=>startLevel(i,s),get ward(){return ward},get campaign(){return campaign},get mode(){return mode},advance:advanceCutscene,skip:endCutscene,pause,Levels};
 if(typeof Telemetry!=='undefined')Telemetry.setContextProvider(()=>({
   map_index:ward&&ward.level?((ward.level.order||1)-1):(campaign?campaign.currentLevelIndex:null),
   difficulty:(campaign&&campaign.difficulty)||'standard',
   mode,
   dialog,
   player:ward&&ward.p?{lv:(campaign&&campaign.partyLevel)||1,xp:campaign?campaign.xp||0:0,hp:ward.p.hp,maxHp:ward.p.maxHp,down:Boolean(ward.playerDown),x:Math.round(ward.p.x),y:Math.round(ward.p.y),gold:ward.p.gold,cloth:ward.p.cloth,kills:ward.p.kills,looted:ward.p.looted}:null,
   companions:ward&&ward.companions?ward.companions.map(c=>c.id+':'+(c.downed?'DOWN':c.hp+'/'+c.maxHp)):[],
   secUnit:ward&&ward.secUnit?(ward.secUnit.offline?'SCRAP':ward.secUnit.hp+'/'+ward.secUnit.maxHp):null,
   enemiesAlive:ward&&ward.enemies?ward.enemies.filter(e=>e.hp>0).length:0,
 }));
 if(typeof Autosave!=='undefined')Autosave.init({getWard:()=>ward,getMode:()=>mode,getCampaign:()=>campaign});
 if(typeof RPGUI!=='undefined')RPGUI.renderTitleDifficulty(campaign,(id)=>switchDifficulty(id,false));audioState();imageFit();requestAnimationFrame(frame);
})();
