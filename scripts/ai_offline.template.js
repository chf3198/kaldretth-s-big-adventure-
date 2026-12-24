'use strict';
/* AUTO-BUILT by scripts/build_offline_deck.mjs from functions/_lib/offline_deck.json + this template.
   Emergency offline Planescape deck (mirror of functions/_lib/ai_fallback.ts). Never throws, never empty:
   if the network or every cloud AI provider is down the game keeps talking. */
const AIOffline=(()=>{
  const DECK=/*__DECK__*/null;
  const BUFFS=['haste','might','ward'];
  const OBJECTIVES=['kills','chests','buffed_kills'];
  const BOSS_NAMES={terista:'Terista',necromancer:'Necromancer of Gristral',ooze:'The Warehouse Ooze',otyugh:'The Sewer Otyugh',slaad:'The Red Slaad',hezrou:'The Hezrou',stalker:'The Invisible Stalker',husk:'Mother Husk'};
  function hash32(s){let h=0x811c9dc5;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0;}return h>>>0;}
  const pick=(arr,seed)=>arr[hash32(seed)%arr.length];
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  const ord=o=>clamp(Math.floor(o)||1,1,28);
  const clean=s=>String(s).replace(/\{c\}/g,'').replace(/\s+/g,' ').trim();
  const compDef=id=>DECK.companions[id]||DECK.companions.kaedryn;
  function rumorPool(o){const g=DECK.rumors.find(r=>r.maps.includes(o))||DECK.rumors[0];return g.lines;}
  function riddleReward(o,type,v){
    o=ord(o);
    if(type==='xp')return{type:'xp',coins:0,xp:18+2*o,item:null};
    if(type==='item')return{type:'item',coins:0,xp:0,item:BUFFS[(o+v)%BUFFS.length]};
    return{type:'coins',coins:12+2*o,xp:0,item:null};
  }
  function bountyReward(o,v){o=ord(o);return{type:'bounty',coins:10+2*o,xp:15+2*o,item:BUFFS[(o+v)%BUFFS.length]};}
  function bountyTarget(obj,ctx){
    if(obj==='chests')return clamp(Math.round((ctx.chestCount||4)*0.6),1,5);
    if(obj==='buffed_kills')return clamp(Math.round((ctx.enemyCount||10)*0.4),2,8);
    return clamp(Math.round((ctx.enemyCount||10)*0.6),3,14);
  }
  const objectiveFor=v=>OBJECTIVES[Math.abs(v)%OBJECTIVES.length];
  function askLine(ctx){
    const q=(ctx.question||'').toLowerCase();
    if(ctx.who==='companion')return pick(compDef(ctx.companionId).ask,ctx.companionId+q);
    for(const t of DECK.askTopics)if(t.keys.some(k=>q.includes(k)))return t.lines[0];
    return pick(DECK.askGeneric,q+ord(ctx.levelOrder));
  }
  /* kind -> data object, same shapes as /api/ai */
  function respond(kind,ctx){
    ctx=ctx||{};
    const o=ord(ctx.levelOrder),v=Math.abs((ctx.variant|0));
    switch(kind){
      case 'bark':{
        const c=compDef(ctx.companionId);const lines=c[ctx.event]||c.enter;
        return{text:clean(pick(lines,(ctx.companionId||'')+(ctx.event||'')+o+v)),speaker:c.name};
      }
      case 'boss_taunt':{
        const lines=DECK.taunts[ctx.bossId]||DECK.taunts.terista;
        const c=ctx.companionId?compDef(ctx.companionId).name.split(' ')[0]:'Kaldreth';
        return{text:pick(lines,(ctx.bossId||'')+(ctx.companionId||'')+v).replace(/\{c\}/g,c),speaker:ctx.bossName||BOSS_NAMES[ctx.bossId]||'The Boss'};
      }
      case 'tavern_chat':{
        if(ctx.mode==='ask'){
          const speaker=ctx.who==='companion'?compDef(ctx.companionId).name:(ctx.keeper||'Keeper');
          return{text:askLine(ctx),speaker};
        }
        return{text:pick(rumorPool(o),'rumor'+o+v),speaker:ctx.keeper||'Keeper'};
      }
      case 'riddle':{
        const r0=pick(DECK.riddles,'riddle'+o+v);
        const rot=hash32('rot'+o+v)%3;
        const r={patron:r0.patron,text:r0.text,win:r0.win,lose:r0.lose,options:[0,1,2].map(i=>r0.options[(i+rot)%3]),answer:(r0.answer-rot+3)%3};
        const rt=['coins','xp','item'][(o+v)%3];
        return{patron:r.patron,text:r.text,options:r.options.slice(0,3),answer:r.answer,win:r.win,lose:r.lose,reward:riddleReward(o,rt,v)};
      }
      case 'bounty':{
        const obj=ctx.objective||objectiveFor(v);
        const pool=DECK.bounties.filter(b=>b.kind===obj);
        const b=pick(pool.length?pool:DECK.bounties,'bounty'+o+v+obj);
        const n=bountyTarget(obj,ctx);
        return{title:b.title,text:b.text.replace(/\{n\}/g,String(n)),objective:obj,target:n,reward:bountyReward(o,v)};
      }
      case 'named_mob':{
        const who=ctx.namedMobName||'Ward Enforcer';
        const pool=[
          "Gristral's mark clings to that blade, berk — hand over the Godblade and die quick!",
          "The Cage remembers Navarith's last mortal. You won't leave this ward breathing.",
          "My ward, my toll, cutter — step past these stones and feed the Dustmen's carts.",
          "Word reached us from the Hive: a prime with a god-forged sword. Let's test its edge!"
        ];
        return{text:pick(pool,who+o+v),speaker:who};
      }
      case 'perception_clue':{
        const isSneaky=ctx.clueKind==='sneaky';
        const pool=isSneaky?[
          "Sharp copper-sweat hangs in the shadows — a boot-heel just shifted softly behind the stonework.",
          "You catch the tang of oiled leather and a held breath crouching just out of sight.",
          "A whisper of cloth brushes the grit; something smells of sulfur and watches your flank."
        ]:[
          "Through the cracked jamb drifts wet iron-musk and the rhythmic scrape of steel on stone.",
          "You hear hushed breathing beyond the door, edged with sour tallow smoke and damp mortar.",
          "A draft carries grave-dust, stale ale, and the muffled click of boots shifting on cobbles.",
          "Faint ozone crackles past the lintel, mingled with sharp rat-musk and low chittering."
        ];
        return{text:pick(pool,(ctx.clueTarget||'')+o+v),speaker:'Perception'};
      }
      case 'relic_lore':{
        const pool=DECK.relics[ctx.trinketId]||DECK.relicGeneric;
        return{text:pick(pool,(ctx.trinketId||'')+v).trim()};
      }
      default:return{text:'The streets of Sigil are quiet for a moment.'};
    }
  }
  /* Same balance rules as the server: used to re-clamp anything the network hands us. */
  const rules={riddleReward,bountyReward,bountyTarget,objectiveFor,BUFFS,OBJECTIVES,BOSS_NAMES};
  return{respond,rules,DECK,hash32};
})();
