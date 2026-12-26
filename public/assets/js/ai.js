'use strict';
/* In-game AI (retro): companion barks, boss taunts, tavern talk/rumors, planar riddles, bounty board, relic lore.
   Everything goes through POST /api/ai (free multi-provider failover on the server). If the network, the API or every
   provider is down, AIOffline answers instantly from the bundled Planescape deck: gameplay never waits or errors. */
const AI=(()=>{
  const ENDPOINT='/api/ai';
  const REQUEST_TIMEOUT_MS=7000;      // client patience; the server has its own 9s budget and always answers
  const BARK_GAP_MS=28000;            // max one companion bark per ~28s (keeps free quota + feels natural)
  const BOSS_BARK_GAP_MS=12000;
  const STRIP_MS=3500;            // mod7: quick auto-fade so the strip never lingers over play
  const SEED_KEY='kaldreth_ai_seed',LORE_KEY='kaldreth_ai_lore_v1';
  const BUFF_NAME={haste:'Quicksilver Tonic',might:"Giant's Might Elixir",ward:'Stoneskin Salve'};
  let api=null,strikes=0,mutedUntil=0,lastBark=-1e9,stripTimer=0,fadeTimer=0,lastWard=null,seen={};
  const memo=new Map();

  /* ---------- helpers ---------- */
  const $=id=>document.getElementById(id);
  const rand=n=>Math.floor(Math.random()*n);
  function seed(){
    try{let s=localStorage.getItem(SEED_KEY);if(!s){s=String(rand(1e9));localStorage.setItem(SEED_KEY,s);}return s;}catch{return '1';}
  }
  const variantFor=(salt,mod)=>AIOffline.hash32(seed()+'|'+salt)%mod;
  function loreStore(){try{return JSON.parse(localStorage.getItem(LORE_KEY)||'{}')||{};}catch{return {};}}
  function loreSave(o){try{localStorage.setItem(LORE_KEY,JSON.stringify(o));}catch{}}
  function init(a){api=a;}
  function aiState(c){
    if(!c.ai||typeof c.ai!=='object')c.ai={};
    if(!c.ai.riddles||typeof c.ai.riddles!=='object')c.ai.riddles={};
    if(!c.ai.bountiesDone||typeof c.ai.bountiesDone!=='object')c.ai.bountiesDone={};
    if(c.ai.bounty===undefined)c.ai.bounty=null;
    return c.ai;
  }
  function levelInfo(){
    const c=api.campaign(),w=api.ward(),m=api.manifest();
    const idx=Math.max(0,c.currentLevelIndex|0),entry=m&&m.levels&&m.levels[Math.min(idx,m.levels.length-1)];
    const lvl=w&&w.level;
    return{id:(lvl&&lvl.id)||(entry&&entry.id)||'01-hive-ward',order:(lvl&&lvl.order)||(entry&&entry.order)||idx+1,title:(lvl&&lvl.title)||(entry&&entry.title)||'',index:(lvl&&lvl.order?lvl.order-1:idx)};
  }
  function baseCtx(){
    const c=api.campaign(),li=levelInfo();
    return{levelOrder:li.order,levelTitle:li.title,companionId:c.activeCompanions[0]||'',companionIds:c.activeCompanions.slice(0,2),partyLevel:c.partyLevel||1};
  }

  /* ---------- transport: never throws, always returns {ok,source,data} ---------- */
  async function request(kind,ctx,opts){
    opts=opts||{};
    const offline=()=>({ok:true,source:'offline',provider:null,data:AIOffline.respond(kind,ctx)});
    const mk=opts.memo;
    if(mk&&memo.has(mk))return memo.get(mk);
    if(opts.offlineOnly||Date.now()<mutedUntil||/[?&]aioffline=1/.test(location.search))return offline();
    let res=null,ac=null,timer=0;
    try{
      ac=new AbortController();timer=setTimeout(()=>ac.abort(),opts.timeoutMs||REQUEST_TIMEOUT_MS);
      const r=await fetch(ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',body:JSON.stringify({kind,ctx}),signal:ac.signal});
      if(!r.ok)throw new Error('http '+r.status);
      const j=await r.json();
      if(!j||!j.ok||!j.data||typeof j.data!=='object')throw new Error('bad payload');
      strikes=0;res=j;
    }catch{
      if(++strikes>=3){strikes=0;mutedUntil=Date.now()+60000;}   // circuit breaker on the client too
      res=offline();
    }finally{clearTimeout(timer);}
    if(mk&&res.source!=='offline')memo.set(mk,res);
    return res;
  }

  /* ---------- non-blocking retro dialogue strip ---------- */
  function strip(kind,who,text,sprite){
    if(!api||api.mode()!=='play')return;
    const el=$('barkStrip');if(!el)return;
    const pt=$('barkPortrait');pt.textContent='';
    if(sprite&&typeof Art!=='undefined'){const cv=Art.portrait(sprite,36,36);cv.setAttribute('aria-hidden','true');pt.appendChild(cv);}
    const w=api.ward();el.classList.toggle('under-boss',!!(w&&w.boss&&(w.boss.wake||w.boss.act||w.bossDown)));
    el.dataset.kind=kind;$('barkWho').textContent=who||'';$('barkText').textContent=text||'';
    clearTimeout(stripTimer);clearTimeout(fadeTimer);
    el.hidden=false;el.classList.remove('fade');void el.offsetWidth;el.classList.add('in');
    stripTimer=setTimeout(()=>{el.classList.add('fade');el.classList.remove('in');fadeTimer=setTimeout(()=>{el.hidden=true;},650);},STRIP_MS);
  }
  function hideStrip(){const el=$('barkStrip');if(el){el.hidden=true;el.classList.remove('in','fade');}clearTimeout(stripTimer);clearTimeout(fadeTimer);}
  function compSprite(id){const d=id&&api.compDef(id);return d?d.sprite:null;}

  function bark(event,force){
    if(!api||api.mode()!=='play')return;
    const c=api.campaign();if(!c.activeCompanions.length)return;
    const now=performance.now(),gap=event.startsWith('boss')?BOSS_BARK_GAP_MS:BARK_GAP_MS;
    if(!force&&now-lastBark<gap)return;
    lastBark=now;
    const ctx=Object.assign(baseCtx(),{event,variant:rand(3)});
    const w=api.ward();if(w&&w.level&&w.level.boss){ctx.bossId=w.level.boss.id;ctx.bossName=w.level.boss.name;}
    request('bark',ctx).then(r=>{if(r&&r.data&&r.data.text)strip('bark',r.data.speaker,r.data.text,compSprite(ctx.companionId));});
  }
  function onMapStart(lvl,cutsceneMap){
    seen={low:false,boss:false};lastWard=null;
    if(cutsceneMap)return;      // the cut-scene taunt + boss_open bark cover fresh boss maps
    setTimeout(()=>bark('enter'),3200);
  }
  function onBossFightStart(){setTimeout(()=>bark('boss_open'),900);}

  /* Companion-aware boss taunt: instant offline line, upgraded in place if the live one lands in time. */
  function taunt(lvl){
    const ctx=Object.assign(baseCtx(),{bossId:lvl.boss.id,bossName:lvl.boss.name,variant:rand(2)});
    const first=AIOffline.respond('boss_taunt',ctx);
    return{first,live:request('boss_taunt',ctx,{timeoutMs:6000}).then(r=>(r&&r.source!=='offline'?r.data:null))};
  }

  /* Relic lore: persisted per trinket so each trinket costs at most one request per device (and one per world via D1). */
  function loreFor(trinketId,name){
    const store=loreStore();
    if(store[trinketId])return Promise.resolve(store[trinketId]);
    const ctx=Object.assign(baseCtx(),{trinketId,trinketName:name||trinketId,variant:0});
    return request('relic_lore',ctx,{memo:'lore:'+trinketId}).then(r=>{
      const t=r&&r.data&&r.data.text;
      if(t&&r.source!=='offline'){const s=loreStore();s[trinketId]=t;loreSave(s);}
      return t||AIOffline.respond('relic_lore',ctx).text;
    });
  }
  function relicPickup(trinketId,name){
    if(!api)return;
    loreFor(trinketId,name).then(t=>strip('relic',name||'Relic',t,null));
  }
  function attachLore(infoEl,trinketId,name){
    const s=document.createElement('small');s.className='ai-lore';
    s.textContent=AIOffline.respond('relic_lore',{trinketId,variant:0}).text;
    infoEl.appendChild(s);
    loreFor(trinketId,name).then(t=>{if(s.isConnected&&t)s.textContent=t;});
  }

  /* ---------- per-frame watcher: low HP, boss down, bounty progress ---------- */
  function snap(w){return{hp:w.p.hp,kills:w.p.kills,looted:w.p.looted,boss:!!w.bossDown};}
  function buffActive(w){return !!w.buffs&&(w.buffs.haste>0||w.buffs.might>0||w.buffs.ward>0);}
  function tick(){
    const w=api&&api.ward();if(!w||api.mode()!=='play')return;
    if(w!==lastWard){lastWard=w;seen=snap(w);seen.low=w.p.hp<=4;return;}
    const p=w.p;
    if(p.hp<=4&&!seen.low&&p.hp>0){seen.low=true;bark('low_hp');}
    else if(p.hp>4)seen.low=false;
    if(w.bossDown&&!seen.boss){seen.boss=true;bark('boss_down');}
    const dk=p.kills-seen.kills,dl=p.looted-seen.looted;
    seen.kills=p.kills;seen.looted=p.looted;seen.hp=p.hp;
    const c=api.campaign(),b=c.ai&&c.ai.bounty;
    if(b&&!b.done&&w.level&&w.level.id===b.levelId&&(dk>0||dl>0)){
      let add=0;
      if(b.objective==='kills')add=Math.max(0,dk);
      else if(b.objective==='buffed_kills')add=buffActive(w)?Math.max(0,dk):0;
      else if(b.objective==='chests')add=Math.max(0,dl);
      if(add>0){
        b.progress=Math.min(b.target,b.progress+add);
        if(b.progress>=b.target){b.done=true;api.say('Bounty complete: '+b.title+'! Claim it at a tavern.',3.2);api.fx('chest');}
      }
    }
  }

  /* ---------- tavern panels (Talk / Planar Riddle / Bounty Board) ---------- */
  const el=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e;};
  function dialogBox(who,text,sprite){
    const box=el('div','ai-dialog');
    const pt=el('div','ai-dialog-portrait');
    if(sprite&&typeof Art!=='undefined')pt.appendChild(Art.portrait(sprite,40,40));
    const body=el('div','ai-dialog-body');body.append(el('strong','',who||''),el('p','',text||''));
    box.append(pt,body);return box;
  }
  function setDialog(box,who,text){box.querySelector('strong').textContent=who||'';box.querySelector('p').textContent=text||'';}
  const maxStack=()=>{const m=api.manifest();return (m&&m.consumableRules&&m.consumableRules.maxStack)||99;};
  function clampReward(r){
    r=r||{};
    return{coins:Math.max(0,Math.min(150,Math.floor(Number(r.coins)||0))),xp:Math.max(0,Math.min(200,Math.floor(Number(r.xp)||0))),item:AIOffline.rules.BUFFS.includes(r.item)?r.item:null};
  }
  function rewardText(r){
    const p=[];if(r.coins)p.push(r.coins+' coins');if(r.xp)p.push(r.xp+' XP');if(r.item)p.push('1 '+BUFF_NAME[r.item]);
    return p.join(' + ')||'bragging rights';
  }
  function grant(c,r){
    c.coins=(c.coins||0)+r.coins;
    if(r.xp){c.xp=(c.xp||0)+r.xp;c.partyLevel=Levels.getPartyLevel(c.xp);}
    if(r.item){c.items=c.items||{};c.items[r.item]=Math.min(maxStack(),(c.items[r.item]||0)+1);}
    Levels.saveLocalCampaign(c);
  }

  function renderTalk(list,env){
    const c=env.campaign,tavern=env.tavern,li=levelInfo();
    const compId=c.activeCompanions[0]||'',cdef=compId?api.compDef(compId):null;
    let who='keeper';
    const keeper=(tavern&&tavern.keeper)||'Keeper';
    list.appendChild(el('p','cloud-note','Ask '+keeper+' or '+(cdef?cdef.name:'your companion')+' about Sigil, or hear a rumor about '+(li.title||'this ward')+'.'));
    const dlg=dialogBox(keeper,'Pull up a stool, berk. What shall it be?',null);
    list.appendChild(dlg);
    let rumorN=0;
    const rumor=el('button','cloud-btn ai-btn','Hear Rumor');rumor.type='button';
    rumor.onclick=async()=>{
      rumor.disabled=true;setDialog(dlg,keeper,'...');env.fx('menu');
      const ctx=Object.assign(baseCtx(),{mode:'rumor',keeper,variant:(variantFor('rumor'+li.id,4)+rumorN++)%4});
      const r=await request('tavern_chat',ctx,{memo:'rumor:'+li.id+':'+ctx.variant});
      setDialog(dlg,r.data.speaker||keeper,r.data.text);rumor.disabled=false;
    };
    list.appendChild(rumor);
    const toggle=el('div','ai-who');
    const bK=el('button','ai-who-btn active','Ask '+keeper);bK.type='button';
    const bC=el('button','ai-who-btn',cdef?'Ask '+cdef.name.split(' ')[0]:'Ask companion');bC.type='button';if(!cdef)bC.disabled=true;
    bK.onclick=()=>{who='keeper';bK.classList.add('active');bC.classList.remove('active');env.fx('menu');};
    bC.onclick=()=>{who='companion';bC.classList.add('active');bK.classList.remove('active');env.fx('menu');};
    toggle.append(bK,bC);list.appendChild(toggle);
    const row=el('div','ai-ask');
    const inp=el('input','ai-input');inp.type='text';inp.maxLength=160;inp.placeholder='Ask a question...';inp.autocomplete='off';inp.setAttribute('aria-label','Your question');
    inp.enterKeyHint='send';
    const ask=el('button','cloud-btn ai-btn','Ask');ask.type='button';
    const go=async()=>{
      const q=inp.value.trim().slice(0,160);if(q.length<2)return;
      ask.disabled=true;inp.disabled=true;setDialog(dlg,who==='companion'&&cdef?cdef.name:keeper,'...');env.fx('menu');
      const ctx=Object.assign(baseCtx(),{mode:'ask',who,keeper,question:q,variant:0});
      const r=await request('tavern_chat',ctx);
      setDialog(dlg,r.data.speaker||keeper,r.data.text);
      inp.value='';ask.disabled=false;inp.disabled=false;
    };
    ask.onclick=go;
    inp.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter'){e.preventDefault();go();}});
    row.append(inp,ask);list.appendChild(row);
    list.appendChild(el('small','ai-source',''));
  }

  function renderRiddle(list,env){
    const c=env.campaign,st=aiState(c),li=levelInfo();
    const done=st.riddles[li.id];
    if(done){
      list.appendChild(el('p','cloud-note',done==='won'?'The patron of '+li.title+' has paid out. Try another map for a fresh riddle.':'The patron of '+li.title+' has nothing more to say to you. Another map, another riddle.'));
      return;
    }
    list.appendChild(el('p','cloud-note','A patron waits in the corner with one riddle per map. One answer only: a right guess pays, a wrong one ends the offer for this map.'));
    const holder=el('div','ai-riddle');list.appendChild(holder);
    const open=el('button','cloud-btn ai-btn','Hear the Riddle');open.type='button';holder.appendChild(open);
    open.onclick=async()=>{
      open.disabled=true;open.textContent='The patron leans in...';env.fx('menu');
      const ctx=Object.assign(baseCtx(),{variant:variantFor('riddle'+li.id,3)});
      const r=await request('riddle',ctx,{memo:'riddle:'+li.id+':'+ctx.variant});
      const d=r.data;holder.textContent='';
      const dlg=dialogBox(d.patron||'A Sigil Patron',d.text,null);holder.appendChild(dlg);
      const rw=clampReward(d.reward);
      holder.appendChild(el('small','ai-reward','Prize for a right answer: '+rewardText(rw)));
      const opts=el('div','ai-choices');holder.appendChild(opts);
      (d.options||[]).slice(0,3).forEach((txt,i)=>{
        const b=el('button','cloud-btn ai-choice',(i+1)+'. '+txt);b.type='button';
        b.onclick=()=>{
          const win=i===d.answer;
          st.riddles[li.id]=win?'won':'lost';
          if(win)grant(c,rw);else Levels.saveLocalCampaign(c);
          opts.querySelectorAll('button').forEach(x=>{x.disabled=true;});
          b.classList.add(win?'right':'wrong');
          setDialog(dlg,d.patron||'A Sigil Patron',win?d.win:d.lose);
          env.fx(win?'chest':'fail');
          env.status(win?'Correct! You receive '+rewardText(rw)+'.':'Wrong answer. The patron falls silent.');
          (env.refreshHead||env.rerender)();
        };
        opts.appendChild(b);
      });
    };
  }

  function objectiveText(b){
    const n=b.target;
    if(b.objective==='chests')return 'Open '+n+(n===1?' chest':' chests');
    if(b.objective==='buffed_kills')return 'Defeat '+n+' foes while a buff is active';
    return 'Defeat '+n+' foes';
  }
  async function mapCounts(index){
    try{const l=await Levels.loadLevel(index);return{enemyCount:(l.enemies||[]).length,chestCount:(l.chests||[]).length};}catch{return{enemyCount:0,chestCount:0};}
  }
  function renderBounty(list,env){
    const c=env.campaign,st=aiState(c),li=levelInfo();
    const b=st.bounty;
    if(b){
      const card=el('div','ai-bounty'+(b.done?' done':''));
      card.append(el('strong','',b.title),el('p','',b.text),
        el('small','ai-reward',objectiveText(b)+' · '+b.progress+'/'+b.target+' · Reward: '+rewardText(clampReward(b.reward))),
        el('small','ai-where','Where: '+(api.levelTitleById(b.levelId)||b.levelId)));
      list.appendChild(card);
      if(b.done){
        const claim=el('button','cloud-btn ai-btn','Claim Reward');claim.type='button';
        claim.onclick=()=>{
          const rw=clampReward(b.reward);grant(c,rw);
          st.bountiesDone[b.levelId]=1;st.bounty=null;Levels.saveLocalCampaign(c);
          env.fx('chest');env.status('Bounty paid: '+rewardText(rw)+'.');env.rerender(true);
        };
        list.appendChild(claim);
      }else{
        const drop=el('button','cloud-btn ai-btn','Abandon Bounty');drop.type='button';
        drop.onclick=()=>{st.bounty=null;Levels.saveLocalCampaign(c);env.fx('menu');env.status('Bounty abandoned.');env.rerender(true);};
        list.appendChild(drop);
        list.appendChild(el('p','cloud-note','Complete it while playing that map. Progress shows in the HUD and counts only on that map.'));
      }
      return;
    }
    if(st.bountiesDone[li.id]){
      list.appendChild(el('p','cloud-note','You already collected the bounty for '+li.title+'. Try another map.'));return;
    }
    list.appendChild(el('p','cloud-note','The board posts one bounty per map. Take it, finish it on that map, then collect here.'));
    const holder=el('div','ai-bounty-holder');list.appendChild(holder);
    const read=el('button','cloud-btn ai-btn','Read the Board');read.type='button';holder.appendChild(read);
    read.onclick=async()=>{
      read.disabled=true;read.textContent='Reading...';env.fx('menu');
      const counts=await mapCounts(li.index);
      const ctx=Object.assign(baseCtx(),counts,{variant:variantFor('bounty'+li.id,3)});
      ctx.objective=AIOffline.rules.objectiveFor(ctx.variant);
      const r=await request('bounty',ctx,{memo:'bounty:'+li.id+':'+ctx.variant});
      const d=r.data;
      const obj=AIOffline.rules.OBJECTIVES.includes(d.objective)?d.objective:ctx.objective;
      const target=Math.max(1,Math.min(14,Math.floor(Number(d.target))||AIOffline.rules.bountyTarget(obj,ctx)));
      const rw=clampReward(d.reward);
      holder.textContent='';
      const card=el('div','ai-bounty');
      const prev={objective:obj,target};
      card.append(el('strong','',d.title),el('p','',d.text),
        el('small','ai-reward',objectiveText(prev)+' · Reward: '+rewardText(rw)),
        el('small','ai-where','Where: '+li.title));
      holder.appendChild(card);
      const acc=el('button','cloud-btn ai-btn','Accept Bounty');acc.type='button';
      acc.onclick=()=>{
        st.bounty={levelId:li.id,title:String(d.title||'Bounty').slice(0,40),text:String(d.text||'').slice(0,200),objective:obj,target,progress:0,done:false,reward:rw};
        Levels.saveLocalCampaign(c);env.fx('chest');env.status('Bounty accepted: '+st.bounty.title+'.');env.rerender(true);
      };
      holder.appendChild(acc);
    };
  }

  function renderTab(tab,list,env){
    if(!api)return;
    if(tab==='talk')renderTalk(list,env);
    else if(tab==='riddle')renderRiddle(list,env);
    else if(tab==='bounty')renderBounty(list,env);
  }

  /* HUD chip text for an active bounty, e.g. "Bounty 2/6" (empty when none / other map). */
  function bountyChip(){
    if(!api)return '';
    const c=api.campaign(),b=c.ai&&c.ai.bounty,w=api.ward();
    if(!b||!w||!w.level||w.level.id!==b.levelId)return '';
    return b.done?'Bounty done: claim at tavern':'Bounty '+b.progress+'/'+b.target;
  }
  
  const namedMobCache = new Map();
  const clueCache = new Map();
  function prefetchNamedMob(level, mob) {
    if (!level || !mob) return;
    const key = level.id + ':' + mob.name;
    if (namedMobCache.has(key)) return;
    const ctx = {
      levelOrder: level.order || 1, levelTitle: level.title || '',
      namedMobName: mob.name, namedMobRole: mob.namedRole || '', storyTag: mob.storyTag || '',
      variant: (level.order || 1) % 2
    };
    const fallback = (typeof AI_OFFLINE !== 'undefined' && AI_OFFLINE.respond)
      ? AI_OFFLINE.respond('named_mob', ctx)
      : { speaker: mob.name, text: 'The Cage remembers Navarith\'s last mortal!' };
    namedMobCache.set(key, fallback);
    request('named_mob', ctx).then((r) => {
      if (r && r.data && r.data.text) namedMobCache.set(key, r.data);
    }).catch(() => {});
  }
  function show5eStrip(who, text, cls) {
    const el = document.getElementById('barkStrip');
    const wEl = document.getElementById('barkWho');
    const tEl = document.getElementById('barkText');
    const pEl = document.getElementById('barkPortrait');
    if (!el || !wEl || !tEl) return;
    el.classList.remove('boss', 'sense');
    if (cls) el.classList.add(cls);
    wEl.textContent = who || '';
    tEl.textContent = text || '';
    if (pEl) pEl.textContent = '';
    el.hidden = false; el.classList.remove('fade'); el.classList.add('in');
    clearTimeout(stripTimer); clearTimeout(fadeTimer);
    stripTimer = setTimeout(hideStrip, 5500);
  }
  function showNamedMob(level, mob) {
    if (!level || !mob) return;
    const key = level.id + ':' + mob.name;
    const d = namedMobCache.get(key) || { speaker: mob.name, text: 'Your Godblade belongs to the Cage, berk!' };
    showNamedMob(d.speaker || mob.name, d.text, null, 'boss');
  }
  function prefetchPerceptionClue(level, clueKind, clueTarget) {
    if (!level) return;
    const key = level.id + ':' + clueKind + ':' + (clueTarget || 'room');
    if (clueCache.has(key)) return;
    const ctx = {
      levelOrder: level.order || 1, levelTitle: level.title || '',
      clueKind: clueKind === 'sneaky' ? 'sneaky' : 'door', clueTarget: clueTarget || 'sealed chamber',
      variant: (level.order || 1) % 2
    };
    const fallback = (typeof AI_OFFLINE !== 'undefined' && AI_OFFLINE.respond)
      ? AI_OFFLINE.respond('perception_clue', ctx)
      : { speaker: 'Perception', text: 'You catch wet iron-musk and soft scraping steel just beyond.' };
    clueCache.set(key, fallback);
    request('perception_clue', ctx).then((r) => {
      if (r && r.data && r.data.text) clueCache.set(key, r.data);
    }).catch(() => {});
  }
  function showPerceptionClue(level, clueKind, clueTarget) {
    if (!level) return;
    const key = level.id + ':' + clueKind + ':' + (clueTarget || 'room');
    const d = clueCache.get(key) || { speaker: 'Perception', text: 'A faint draft carries sour tallow smoke and hushed breathing.' };
    showNamedMob('Perception · Senses', d.text, null, 'sense');
  }

  return{init,request,bark,onMapStart,onBossFightStart,taunt,relicPickup,attachLore,tick,renderTab,hideStrip,bountyChip,aiState,prefetchNamedMob,showNamedMob,prefetchPerceptionClue,showPerceptionClue};
})();
