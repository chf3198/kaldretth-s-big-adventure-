'use strict';
const tau=Math.PI*2,dist=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y),aim=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x),limit=(v,l,r)=>Math.max(l,Math.min(r,v)),rand=(a,b)=>a+Math.random()*(b-a),turn=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));

// Active level geometry hook so scene.js rain splashes & legacy callers can still check blocked()
let activeBlockedFn = () => false;
function blocked(x,y,r){return activeBlockedFn(x,y,r);}


// Default numbers for each declarative boss attack kind (see docs/LEVEL_AUTHORING_GUIDE.md); any can be overridden per attack in JSON.
const BOSS_DEFAULTS={
  slam:{windup:1.0,radius:92,power:3},
  charge:{windup:.9,len:270,width:34,dash:.45,power:3},
  volley:{windup:.8,count:3,spread:.55,speed:175,power:2},
  nova:{windup:1.0,count:12,speed:150,power:2},
  pool:{windup:1.0,count:2,radius:46,life:6,every:.8,power:1},
  summon:{windup:1.2,count:2,type:'tough',max:4},
  storm:{windup:1.0,count:4,radius:38,power:3},
  blink:{windup:.9,radius:66,power:3}
};

class Ward{
  constructor(levelData,campaign,playSound=()=>{},say=()=>{}){
    this.level=levelData;
    this.campaign=campaign||Levels.createFreshCampaign();
    this.sound=playSound;this.note=say;
    this.t=0;this.shake=0;this.heat=0;this.flare=0;this.finish='';this.ending=0;this.ready=false;this.active=false;
    this.levelRewardsApplied=false;
    this.newlyRecruited=null;
    this.newlyUnlockedTavern=null;

    const map=levelData.map||{width:1536,height:1024,bounds:[93,137,1441,866],spawn:{x:570,y:477},walls:[],circles:[]};
    this.bounds=map.bounds;
    this.walls=map.walls||[];
    this.circles=map.circles||[];
    this.mapW=map.width||1536;
    this.mapH=map.height||1024;
    activeBlockedFn=(x,y,r)=>this.blocked(x,y,r);

    this.diff=typeof RPG5E!=='undefined'?RPG5E.getDifficulty(this.campaign.difficulty):{id:'standard',hpMult:1,dmgMult:1,aiAggro:1,dodgeChance:.22,trapDcMod:0,bossWindupMult:1};
    this.stats=typeof RPG5E!=='undefined'?RPG5E.getStats(this.campaign):{maxHpBonus:0,dmgBonus:0,speedMult:1,cdMult:1,healBonus:0,cleanseOnHeal:false,startShield:0,staggerMult:1};
    this.rollEvents=[];
    this.traps=[];
    this.sightDoors=[];
    this.secUnit=null;
    this.pendingLevelUp=false;

    const upgrades=this.campaign.upgrades||{};
    const maxHp=12+(upgrades.planar_ward||0)*2+(this.stats.maxHpBonus||0);
    const swordDamage=1+(upgrades.whetstone||0)+(this.stats.dmgBonus||0);
    const spawn=map.spawn||{x:570,y:477};

    this.p={
      x:spawn.x,y:spawn.y,r:11,
      hp:maxHp,maxHp,damage:swordDamage,
      cloth:Math.max(0,this.campaign.cloth??1),
      gold:Math.max(0,this.campaign.coins||0),
      xp:Math.max(0,this.campaign.xp||0),
      partyLevel:Levels.getPartyLevel(this.campaign.xp||0),
      kills:0,looted:0,runGold:0,runXp:0,
      angle:Math.PI/2,face:1,step:0,moving:false,
      inv:0,cd:0,atk:0,kx:0,ky:0,buffer:0,shield:this.stats.startShield||0,
      specialCds:{},riposte:0,conditions:{},condTicks:{}
    };

    this.enemies=(levelData.enemies||[]).map((entry,id)=>{
      const def=Levels.getEnemyDef(levelData,entry.type);
      const baseHp=entry.hp??def.hp;
      const hp=Math.max(1,Math.round(baseHp*(this.diff.hpMult||1)));
      const basePow=entry.power??def.power;
      const power=Math.max(1,Math.round(basePow*(this.diff.dmgMult||1)));
      const eObj={
        type:entry.type,id,
        name:entry.name||def.name,
        sprite:entry.sprite||def.sprite||entry.type,
        style:entry.style||def.style||'melee',
        hp,max:hp,
        range:entry.range??def.range,
        aggro:Math.round((entry.aggro??def.aggro)*(0.85+0.15*(this.diff.aiAggro||1))),
        spd:entry.spd??def.spd,
        reload:entry.reload??def.reload,
        cast:(entry.cast??def.cast)*(this.diff.bossWindupMult||1),
        power,
        temporary:Boolean(entry.temporary),
        gateId:entry.gateId||0,
        r:entry.r??def.r??12,
        worth:entry.worth??def.worth??4,
        xp:entry.xp??def.xp??18,
        x:entry.x,y:entry.y,homeX:entry.x,homeY:entry.y,
        seed:rand(0,tau),angle:0,face:id%2?-1:1,
        step:0,moving:false,wake:false,atk:0,cd:.45,wind:0,stun:0,slow:0,flash:0,kx:0,ky:0,visible:0,
        tactics:entry.tactics||null,dodgeCd:0,flankSlot:(id%5)-2,
        isNamed:Boolean(entry.isNamed),namedRole:entry.namedRole||'',storyTag:entry.storyTag||'',namedSpoke:false,
        sneaky:Boolean(entry.sneaky),revealed:!entry.sneaky,sneakyChecked:false
      };
      if(typeof RPG5E!=='undefined')eObj.tactics=RPG5E.mobTacticsTier(eObj);
      return eObj;
    });

    if(levelData.boss){
      const bObj=this.makeBoss(levelData.boss,this.enemies.length);
      bObj.hp=Math.max(6,Math.round(bObj.hp*(this.diff.hpMult||1)));
      bObj.max=bObj.hp;
      bObj.tactics='tactical';
      this.enemies.push(bObj);
    }
    this.boss=this.enemies.find(e=>e.isBoss)||null;

    this.boxes=(levelData.chests||[]).map((c)=>({
      x:c.x,y:c.y,gold:c.gold||15,xp:c.xp||15,trinket:c.trinket||null,items:c.items&&typeof c.items==='object'?c.items:null,opened:false,
      trapped:Boolean(c.trapped),trapSpotted:false,trapDisarmed:false,trapChecked:false,trapDc:c.trapDc||12,
      hidden:Boolean(c.hidden),optional:Boolean(c.hidden||c.optional),revealed:!c.hidden,hiddenChecked:false,hideDc:c.hideDc||13
    }));
    this.supply=(levelData.supplies||[]).map((s)=>({x:s.x,y:s.y,item:s.item||'bandage',used:false}));

    // Consumables go to the quick-action bar (never auto-consumed); buffs tick only while the map is live.
    if(!this.campaign.items||typeof this.campaign.items!=='object')this.campaign.items={};
    this.buffs={haste:0,might:0,ward:0};
    this.hazards=[];
    this.bossIntroDone=false;

    // Spawn active companion(s) in tight formation near Kaldreth
    this.companions=[];
    const activeIds=(this.campaign.activeCompanions||[]).slice(0,this.campaign.maxCompanionSlots||1);
    activeIds.forEach((cid,idx)=>{
      const def=Levels.getCompanionDef(cid);
      if(!def)return;
      const offX=(idx===0?-26:26);
      const offY=(idx===0?16:-16);
      let cx=spawn.x+offX,cy=spawn.y+offY;
      if(this.blocked(cx,cy,9)){cx=spawn.x;cy=spawn.y;}
      this.companions.push({
        id:cid,def,slotIdx:idx,
        x:cx,y:cy,r:9,angle:0,face:1,step:0,moving:false,
        cd:.75+idx*.35,healCd:4.0,castFx:0,atk:0
      });
    });

    this.bolts=[];this.particles=[];this.words=[];this.waves=[];
    this.near=null;this.target=null;this.walkTimer=0;

    // JJ Map 1 progression: East/West gates, gold route, Dar'gath NPC meeting, lit brass door
    this.gates=(levelData.gates||[]).map(g=>({...g,open:false,lift:0}));
    this.goldRoute=(levelData.goldRoute||[]).map(([x,y])=>({x,y}));
    const hasDargath=(this.campaign.recruitedCompanions||[]).includes('dargath');
    this.dargathNpc=levelData.dargathSpot?{x:levelData.dargathSpot.x,y:levelData.dargathSpot.y,face:-1,joined:hasDargath,angle:Math.PI,lanceAtk:0,step:0,moving:false}:null;
    this.brassDoor=levelData.brassDoor?{...levelData.brassDoor,open:false,glow:0}:null;
    this.nearBrassDoor=false;
    this.enteringBrassDoor=false;
    this.ratKingSpoils=false;

    // On Level 2 (The Rat King at the Old Well), ensure Dar'gath fights beside Kaldreth for Lance Interrupt
    if(this.boss&&this.boss.kind==='rat_king'){
      if(!this.campaign.recruitedCompanions.includes('dargath'))this.campaign.recruitedCompanions.push('dargath');
      if(!this.companions.some(c=>c.id==='dargath')){
        const dDef=Levels.getCompanionDef('dargath');
        if(dDef){
          const dx=spawn.x+20,dy=spawn.y-46;
          this.companions.push({id:'dargath',def:dDef,slotIdx:this.companions.length,x:this.blocked(dx,dy,9)?spawn.x:dx,y:this.blocked(dx,dy,9)?spawn.y:dy,r:9,angle:0,face:1,step:0,moving:false,cd:.6,healCd:4,castFx:0,atk:0,lanceAtk:0,lanceAngle:0});
        }
      }
    }

    // In-map tavern / camp door (maps 3-28)
    this.door=levelData.door&&typeof levelData.door.x==='number'?levelData.door:null;
    this.nearDoor=false;
    this.doorCooldown=0;
    this.nearSightDoor=null;
    this.lastCombatT=-999;
    this.stoneWard=0;

    // Map 17+ planar rift challenge for the 2nd companion slot
    const man=Levels.getManifest()||{};
    this.slotCfg=man.slotChallenge||null;
    this.anomaly=null;
    this.riftDone=false;
    this.riftActiveTime=0;
    this.riftSchedule=null;
    if(this.slotCfg&&!levelData.boss&&(levelData.order||1)>=(this.slotCfg.firstMap||17)&&!(this.campaign.maxCompanionSlots>=2)){
      const d=this.slotCfg.delaySeconds||[12,28];
      this.riftSchedule=rand(d[0],d[1]);
      this.playTime=0;
    }
    this.playTime=0;
    this.initRpgFeatures(levelData);
    this.syncSecUnit();
    this.initPartyVitals(true);
  }

  /* ---------- consumables & buffs ---------- */
  consumableDef(id){const m=Levels.getManifest();return (m&&m.consumables&&m.consumables[id])||null;}
  buffMult(id,key){const d=this.consumableDef(id);return this.buffs&&this.buffs[id]>0&&d&&d[key]?d[key]:1;}
  dmgMult(n){const m=this.buffMult('might','damageMult');return m>1?Math.max(n+1,Math.ceil(n*m)):n;}
  maxStack(){const m=Levels.getManifest();return (m&&m.consumableRules&&m.consumableRules.maxStack)||99;}

  // Adds to the pack (never consumes). Returns a short label like "1 Quicksilver Tonic".
  giveItem(id,n,at,show=true){
    const def=this.consumableDef(id);if(!def||!(n>0))return '';
    const p=this.p;
    if(id==='bandage'){p.cloth=Math.min(this.maxStack(),p.cloth+n);this.campaign.cloth=p.cloth;}
    else this.campaign.items[id]=Math.min(this.maxStack(),(this.campaign.items[id]||0)+n);
    const label=n+' '+def.name;
    if(show){this.word(at||p,'+'+label,def.color||'#ffffff',1.3,64);this.sound('bag');}
    return label;
  }

  // Player-triggered only: quick-action slots 1-4 (H also heals).
  useItem(id){
    const p=this.p;
    if(this.ending||p.hp<=0)return false;
    const def=this.consumableDef(id);if(!def)return false;
    if(id==='bandage')return this.heal();
    const have=this.campaign.items[id]||0;
    if(have<=0){this.note('No '+def.name+' left: find more in chests or buy at a tavern',1.8);this.sound('warn');return false;}
    if(this.buffs[id]>def.duration*.5){this.note(def.name+' is still active',1.2);return false;}
    this.campaign.items[id]=have-1;this.buffs[id]=def.duration;
    if(id==='ward'){
      p.shield=def.absorb||6;
      for(const c of this.companions)if(!c.downed&&dist(p,c)<170)c.temp=Math.max(c.temp||0,2);
      if(this.secUnit&&!this.secUnit.offline)this.secUnit.temp=Math.max(this.secUnit.temp||0,2);
    }
    this.flare=.3;this.sound('buff');
    this.note(def.name+' active for '+def.duration+'s',2.2);
    this.word(p,def.short||def.name,def.color||'#ffffff',1.3,70);
    this.scatter(p,26,[def.color||'#ffffff','#ffffff','#ffe179'],95,22);
    this.waves.push({x:p.x,y:p.y-6,r:10,maxR:56,color:def.color||'#ffffff',life:.45,max:.45});
    return true;
  }

  rollDrop(e){
    const m=Levels.getManifest(),rules=(m&&m.consumableRules)||{};
    const chance=e.dropChance??this.level.dropChance??rules.enemyDropChance??.1;
    if(e.temporary||!(chance>0)||Math.random()>=chance)return;
    let pool=['bandage'];
    for(const t of (rules.dropPools||[]))if((this.level.order||1)>=t.fromMap)pool=t.items;
    if(Array.isArray(this.level.dropPool)&&this.level.dropPool.length)pool=this.level.dropPool;
    this.giveItem(pool[Math.floor(Math.random()*pool.length)],1,e,true);
  }

  /* ---------- campaign boss fights (declarative: level.boss) ---------- */
  makeBoss(b,id){
    const hp=b.hp||30;
    const phases=(b.phases&&b.phases.length?b.phases:[{from:1,attacks:[{kind:'slam'}]}]).slice().sort((x,y)=>(y.from??1)-(x.from??1));
    return {
      type:'boss',id,isBoss:true,cfg:b,bossId:b.id,name:b.name,title:b.title||'',
      sprite:b.sprite||('boss_'+b.id),style:'boss',hp,max:hp,
      range:80,aggro:640,spd:b.speed||50,reload:1,cast:.5,power:b.power||3,
      temporary:false,r:b.r||26,worth:b.worth||100,xp:b.xp||300,
      x:b.x,y:b.y,homeX:b.x,homeY:b.y,seed:rand(0,tau),angle:0,face:-1,step:0,moving:false,wake:false,atk:0,cd:1,wind:0,
      stun:0,slow:0,flash:0,kx:0,ky:0,visible:0,
      phases,phaseIdx:0,atkIdx:0,bossCd:2.2,meleeCd:1,act:null,inv:0,reveal:0,cloak:!!b.cloak,color:b.color||'#ff6a4a',
      kind:b.kind||'standard',
      rkPhase:1,rkMode:'stalk',rkTime:0,rkDur:.9,rkTurn:0,rkReach:105,
      clock:0,trail:[],burst:[],pulse:null,aimAtWell:false,lanceReady:0,rammed:false,recoil:false,
      wellCenter:b.well||{x:761,y:489,rx:55,ry:46},
      arenaRx:(b.arena&&b.arena.rx)||278,arenaRy:(b.arena&&b.arena.ry)||174
    };
  }
  phaseFor(e){
    const ratio=e.hp/e.max;let idx=0;
    e.phases.forEach((ph,i)=>{if(ratio<=(ph.from??1)+1e-9)idx=i;});
    return idx;
  }
  addRing(x,y,r,windup,power,color,extra){
    this.hazards.push(Object.assign({kind:'ring',x,y,r,t:windup,dur:windup,power,color,done:false,damages:true},extra||{}));
  }
  enterPhase(e,idx){
    e.phaseIdx=idx;const ph=e.phases[idx];e.act=null;e.bossCd=1.5;e.inv=1.1;
    this.hazards=this.hazards.filter(h=>h.kind==='pool');
    if(idx<=0)return;
    this.sound('phase');this.shake=5;this.flare=.25;
    if(ph.banner)this.note(ph.banner,3.4);
    this.word(e,'PHASE '+(idx+1),'#ffdd77',1.9,96);
    this.scatter(e,40,[e.color,'#ffffff','#ffe179'],150,30);
    this.waves.push({x:e.x,y:e.y,r:10,maxR:150,color:e.color,life:.6,max:.6});
    if(ph.summon)this.summon(e,ph.summon);
  }
  summon(e,cfg){
    const alive=this.enemies.filter(o=>o.summoned&&o.hp>0).length;
    const n=Math.min(cfg.count||2,Math.max(0,(cfg.max||5)-alive));
    const def=Levels.getEnemyDef(this.level,cfg.type||'tough');
    for(let i=0;i<n;i++){
      let ang=tau*(i/Math.max(1,n))+rand(0,1),k=0,x=e.x+Math.cos(ang)*(e.r+36),y=e.y+Math.sin(ang)*(e.r+36);
      while(this.blocked(x,y,12)&&k++<14){ang=rand(0,tau);x=e.x+Math.cos(ang)*(e.r+30+k*6);y=e.y+Math.sin(ang)*(e.r+30+k*6);}
      if(this.blocked(x,y,12)){x=e.x;y=e.y;}
      const hp=cfg.hp??def.hp;
      this.enemies.push({type:cfg.type||'tough',id:this.enemies.length,name:cfg.name||def.name,sprite:def.sprite||cfg.type||'tough',style:cfg.style||def.style||'melee',
        hp,max:hp,range:def.range,aggro:900,spd:def.spd,reload:def.reload,cast:def.cast,power:def.power,temporary:true,summoned:true,r:def.r||12,
        worth:Math.max(0,Math.round((def.worth||2)*.5)),xp:Math.round((def.xp||10)*.5),x,y,homeX:x,homeY:y,seed:rand(0,tau),angle:0,face:1,step:0,
        moving:false,wake:true,atk:0,cd:.9,wind:0,stun:0,slow:0,flash:0,kx:0,ky:0,visible:3});
      this.scatter({x,y},12,[e.color,'#ffffff'],80,20);
    }
    if(n>0){this.sound('anomaly');this.word(e,cfg.say||'Reinforcements!',e.color,1.4,92);}
  }
  startAttack(e,atk,ph){
    const c=Object.assign({},BOSS_DEFAULTS[atk.kind]||{},atk),p=this.p,a=aim(e,p),col=c.color||e.color;
    this.sound('warn');
    switch(atk.kind){
      case 'slam':
        this.addRing(e.x,e.y,c.radius,c.windup,c.power,col);
        e.act={kind:'slam',t:c.windup+.5};break;
      case 'charge':
        this.hazards.push({kind:'line',x:e.x,y:e.y,angle:a,len:c.len,w:c.width,t:c.windup,dur:c.windup,color:col,done:false});
        e.act={kind:'charge',t:c.windup+c.dash+.5,windup:c.windup,dash:c.dash,angle:a,speed:c.len/c.dash,power:c.power,hit:false};break;
      case 'volley':
        this.hazards.push({kind:'fan',x:e.x,y:e.y,angle:a,spread:c.spread,len:270,t:c.windup,dur:c.windup,color:col,done:false,
          onFire:()=>{const n=c.count;for(let i=0;i<n;i++){const ang=a+(n>1?(i-(n-1)/2)*(c.spread/(n-1)):0);
            this.bolts.push({x:e.x+Math.cos(ang)*18,y:e.y+Math.sin(ang)*18,vx:Math.cos(ang)*c.speed,vy:Math.sin(ang)*c.speed,life:2.4,friendly:false,power:c.power});}
            this.sound('throw');}});
        e.act={kind:'volley',t:c.windup+.55};break;
      case 'nova':
        this.addRing(e.x,e.y,64,c.windup,0,col,{damages:false,onFire:()=>{const n=c.count,off=rand(0,tau);for(let i=0;i<n;i++){const ang=off+tau*i/n;
          this.bolts.push({x:e.x+Math.cos(ang)*20,y:e.y+Math.sin(ang)*20,vx:Math.cos(ang)*c.speed,vy:Math.sin(ang)*c.speed,life:2.6,friendly:false,power:c.power});}
          this.sound('throw');this.shake=3;}});
        e.act={kind:'nova',t:c.windup+.6};break;
      case 'pool':
        for(let i=0;i<c.count;i++){
          let x=p.x,y=p.y;
          if(i>0){for(let k=0;k<12;k++){const ang=rand(0,tau),rr=rand(60,120);x=p.x+Math.cos(ang)*rr;y=p.y+Math.sin(ang)*rr;if(!this.blocked(x,y,c.radius*.5))break;x=p.x;y=p.y;}}
          this.addRing(x,y,c.radius,c.windup,0,col,{damages:false,onFire:(h)=>{this.hazards.push({kind:'pool',x:h.x,y:h.y,r:c.radius,life:c.life,age:0,tick:.25,every:c.every,power:c.power,color:col});this.sound('tremor');}});
        }
        e.act={kind:'pool',t:c.windup+.5};break;
      case 'summon':
        this.addRing(e.x,e.y,72,c.windup,0,col,{damages:false,sigil:true,onFire:()=>this.summon(e,c)});
        e.act={kind:'summon',t:c.windup+.6};break;
      case 'storm':
        for(let i=0;i<c.count;i++){
          let x=p.x,y=p.y;
          if(i>0){for(let k=0;k<12;k++){const ang=rand(0,tau),rr=rand(50,150);x=p.x+Math.cos(ang)*rr;y=p.y+Math.sin(ang)*rr;if(!this.blocked(x,y,10))break;x=p.x;y=p.y;}}
          this.addRing(x,y,c.radius,c.windup+i*.12,c.power,col,{bolt:true});
        }
        e.act={kind:'storm',t:c.windup+c.count*.12+.5};break;
      case 'blink':{
        let dx=p.x+Math.cos(a)*72,dy=p.y+Math.sin(a)*72,k=0;
        while(this.blocked(dx,dy,e.r)&&k++<16){const ang=rand(0,tau);dx=p.x+Math.cos(ang)*80;dy=p.y+Math.sin(ang)*80;}
        if(this.blocked(dx,dy,e.r)){dx=e.x;dy=e.y;}
        this.addRing(dx,dy,c.radius,c.windup,c.power,col,{onFire:()=>{this.scatter(e,20,[col,'#ffffff'],90,24);e.x=dx;e.y=dy;e.reveal=1.4;this.scatter(e,24,[col,'#ffffff'],110,24);}});
        e.act={kind:'blink',t:c.windup+.6};break;}
      default:e.act={kind:'idle',t:.6};
    }
  }

  /* ---------- JJ Map 1 route, gates, Dar'gath meeting & brass door ---------- */
  getRouteGoal(){
    if(!this.gates.length&&!this.brassDoor)return null;
    for(const g of this.gates){
      if(!g.open){
        const guard=this.enemies.find(e=>e.hp>0&&e.gateId===g.id);
        if(guard)return {to:guard,title:'Defeat '+g.name+' guards'};
      }
    }
    if(this.dargathNpc&&!this.dargathNpc.joined){
      return {to:this.dargathNpc,title:"Find Dar'gath"};
    }
    if(this.brassDoor&&!this.brassDoor.open){
      const guard=this.enemies.find(e=>e.hp>0&&e.gateId===3)||this.enemies.find(e=>e.hp>0);
      if(guard)return {to:guard,title:'Clear guards for the brass door'};
    }
    if(this.brassDoor&&this.brassDoor.open){
      return {to:this.brassDoor,title:'Enter the Brass Door'};
    }
    return null;
  }

  updateMap1Progression(dt,input){
    const p=this.p;
    for(const g of this.gates){
      if(!g.open&&!this.enemies.some(e=>e.hp>0&&e.gateId===g.id)){
        g.open=true;this.sound('chest');this.note(g.name+' opens!',2.1);
      }
      if(g.open&&g.lift<1)g.lift=Math.min(1,g.lift+dt*2.2);
    }
    if(this.dargathNpc&&!this.dargathNpc.joined&&dist(p,this.dargathNpc)<78){
      this.dargathNpc.joined=true;
      if(!this.campaign.recruitedCompanions.includes('dargath'))this.campaign.recruitedCompanions.push('dargath');
      if(!this.campaign.activeCompanions.includes('dargath')){
        if(this.campaign.activeCompanions.length<(this.campaign.maxCompanionSlots||1))this.campaign.activeCompanions.push('dargath');
        else this.campaign.activeCompanions[0]='dargath';
      }
      this.syncCompanions();
      if(typeof Telemetry!=='undefined')Telemetry.crumb('recruit',"Dar'gath joined on Map 1",{x:Math.round(p.x),y:Math.round(p.y)});
      this.sound('chest');
      this.word(p,"Dar'gath joined!",'#8cf3ff',1.8,66);
      this.note("Dar'gath joined with his double-ended lance! Head to the brass door.",2.8);
      Levels.saveLocalCampaign(this.campaign,null);
    }
    if(this.brassDoor){
      const dargathOk=!this.dargathNpc||this.dargathNpc.joined;
      const guard3Alive=this.enemies.some(e=>e.hp>0&&e.gateId===3);
      if(!this.brassDoor.open&&dargathOk&&!guard3Alive){
        this.brassDoor.open=true;this.sound('chest');this.note('The brass door opens between the braziers!',2.5);
      }
      if(this.brassDoor.open)this.brassDoor.glow=Math.min(1,this.brassDoor.glow+dt*1.35);
      this.nearBrassDoor=this.brassDoor.open&&dist(p,this.brassDoor)<82;
      if(this.nearBrassDoor&&!this.enteringBrassDoor&&(input.use||input.tap||(input.dy<-.25&&Math.abs(p.x-this.brassDoor.x)<48&&p.y<this.brassDoor.y+36))){
        this.enteringBrassDoor=true;this.brassDoor.glow=1;this.sound('chest');
        this.finish='won';this.ending=.35;this.applyLevelVictoryRewards();
      }
    }
  }

  /* ---------- JJ Rat King at the Old Well ---------- */
  bossIntent(){
    const b=this.boss;
    if(!b||b.kind!=='rat_king')return '';
    const m=b.rkMode;
    if(m==='brood'&&b.rkPhase===2)return 'Stop the healing rats';
    const map={omen:'The well stirs',rise:'Herald of the Many-as-One',slam:'Crushing Blow — Step out!',blast:'Psychic Blast — Keep Dar\x27gath close!',charge:'Devouring Charge — Lure to the Well!',dash:'Devouring Charge',brood:'Swarm Release',break:'Armor shattered!',stunned:'Stunned — Strike now!',death:'The swarm scatters'};
    return map[m]||(b.rkPhase===1?'Armored':'Exposed');
  }

  rkInWell(b,x,y,r){
    const w=b.wellCenter||{x:761,y:489,rx:55,ry:46};
    return ((x-w.x)/((w.rx||55)+r))**2+((y-w.y)/((w.ry||46)+r))**2<=1;
  }

  rkSetMode(b,name,seconds){b.rkMode=name;b.rkTime=0;b.rkDur=seconds;b.moving=false;}

  ratKingStun(b,seconds,label){
    b.recoil=seconds>2;
    this.rkSetMode(b,'stunned',seconds);
    this.shake=4.5;this.sound('phase');
    this.scatter(b,26,['#fbd687','#73f8ff','#fefad2'],130,54);
    this.word(b,label|| 'Stunned!','#ffe890',1.4,110);
  }

  ratKingShatter(b){
    if(b.rkPhase>=2)return;
    b.rkPhase=2;b.phaseIdx=1;b.rkTurn=0;
    this.rkSetMode(b,'break',1.15);
    this.shake=6;this.sound('phase');
    this.scatter(b,64,['#f8c879','#c27241','#75627a','#e38aff'],145,56);
    this.word(b,'Armor shattered!','#ffda82',1.6,115);
    this.note('Armor shattered! Watch for green healing rats!',2.6);
  }

  ratKingSpawnRat(b,healer,idx){
    const sources=[[548,476],[957,519],[778,354],[782,617],[557,511],[946,459]];
    const [x,y]=sources[idx%sources.length];
    const hp=healer?1:2;
    const def=Levels.getEnemyDef(this.level,'rat');
    const e={
      type:'rat',id:this.enemies.length,name:healer?'Healing Rat':'Swarm Rat',
      sprite:'rat',style:'swarm',hp,max:hp,range:44,aggro:650,spd:healer?54:86,
      reload:.7,cast:.4,power:1,temporary:true,summoned:true,healer:Boolean(healer),
      r:9,worth:0,xp:4,x,y,homeX:x,homeY:y,seed:rand(0,tau),angle:0,face:1,
      step:0,moving:false,wake:true,atk:0,cd:.5,wind:0,stun:0,slow:0,flash:0,kx:0,ky:0,visible:1
    };
    this.enemies.push(e);
    this.scatter(e,9,healer?['#5eff9b','#a8ffc8']:['#e38aff','#8342f0'],50,6);
  }

  ratKingSummon(b){
    this.enemies=this.enemies.filter(e=>!e.temporary||e.hp>0);
    const count=this.enemies.filter(e=>e.temporary&&e.hp>0).length;
    const c=b.wellCenter||{x:761,y:489};
    if(b.rkPhase===2){
      const side=b.x>c.x?0:1;
      if(count<4)this.ratKingSpawnRat(b,true,side);
      if(count<3)this.ratKingSpawnRat(b,true,b.y>c.y?2:3);
      if(count<2)this.ratKingSpawnRat(b,false,5-side);
      this.note('Stop the green healing rats!',2.2);
    }else{
      if(count<3)this.ratKingSpawnRat(b,false,0);
      if(count<2)this.ratKingSpawnRat(b,false,1);
    }
    this.sound('rat');
  }

  ratKingWindup(b){
    const rage=b.rkPhase===2,p=this.p,d=dist(b,p);
    const moves=rage?['brood','charge','slam','blast','slam','charge','brood','blast']:
      ['charge','slam','blast','brood','slam','charge','blast'];
    let name=moves[b.rkTurn++%moves.length];
    if(name==='slam'&&d>135)name=this.clear(p,b)?'blast':'charge';
    if(name==='blast'&&!this.clear(p,b))name='charge';
    b.angle=aim(b,p);b.face=Math.cos(b.angle)<0?-1:1;
    const secs={charge:.95,slam:.87,blast:1.25,brood:.82}[name];
    this.rkSetMode(b,name,secs*(rage?.82:1));
    b.rkReach=name==='slam'?105:287;
    if(name==='charge'){
      b.rkReach=0;b.aimAtWell=false;
      for(let i=0;i<=395;i+=4){
        const nx=b.x+Math.cos(b.angle)*i,ny=b.y+Math.sin(b.angle)*i;
        if(this.rkInWell(b,nx,ny,b.r)){b.aimAtWell=true;break;}
        if(this.blocked(nx,ny,b.r))break;
        b.rkReach=i;
      }
    }
    this.sound(name==='brood'?'rat':'warn');
  }

  ratKingStartDeath(b){
    if(b.rkMode==='death')return;
    b.hp=0;b.rkMode='death';b.rkTime=0;b.rkDur=2.1;b.burst=[];
    this.shake=6;this.sound('bossdown');this.bolts=[];
    this.enemies.forEach(o=>{if(o.temporary)o.hp=0;});
    this.scatter(b,90,['#e38aff','#8342f0','#f7dbff','#ffdb65'],160,55);
    for(let i=0;i<180;i++){
      const a=rand(0,tau),sp=rand(85,320);
      b.burst.push({vx:sp*Math.cos(a),vy:sp*Math.sin(a)*.78,delay:rand(0,.7),size:rand(.52,1.1)});
    }
    // Award JJ spoils immediately into campaign so cloud/local save records them
    this.p.gold+=150;this.p.runGold+=150;this.p.cloth=Math.min(this.maxStack(),this.p.cloth+3);
    this.campaign.coins=this.p.gold;this.campaign.cloth=this.p.cloth;
    this.campaign.crownOfWhispers=true;this.campaign.portalKey=true;
    this.campaign.trinkets.crown_of_whispers=1;
    this.ratKingSpoils=true;
    this.bossDown={name:b.name,cache:['Crown of Whispers','Brass Portal Key','3 Bandages'],coins:150,xp:b.xp||180};
    this.word(b,'KING DEFEATED','#ffe179',2.2,100);
  }

  ratKingAI(b,dt){
    b.clock=(b.clock||0)+dt;
    b.flash=Math.max(0,(b.flash||0)-dt);
    b.trail=(b.trail||[]).filter(v=>(v.life-=dt)>0);
    if(b.pulse&&(b.pulse.time+=dt)>.44)b.pulse=null;
    if(b.rkMode==='death'){
      b.rkTime+=dt;
      if(b.rkTime>=b.rkDur&&!this.ending){
        this.finish='won';this.ending=.25;this.applyLevelVictoryRewards();
      }
      return;
    }
    if(b.rkMode==='break'){
      b.rkTime+=dt;
      if(b.rkTime>=b.rkDur)this.rkSetMode(b,'stalk',.35);
      return;
    }
    if(!this.p.hp)return;
    const p=this.p,d=dist(b,p),a=aim(b,p),rage=b.rkPhase===2;
    b.rkTime+=dt;

    if(b.rkMode==='dash'){
      const speed=rage?530:433,dx=Math.cos(b.angle),dy=Math.sin(b.angle);
      const nx=b.x+dx*speed*dt,ny=b.y+dy*speed*dt;
      if(this.rkInWell(b,nx,ny,b.r)){
        if(b.rkPhase===1){
          this.ratKingShatter(b);
          this.ratKingStun(b,2.4,'Armor shattered & stunned!');
        }else{
          this.ratKingStun(b,2.35,'Well crash! Stunned!');
        }
        this.scatter(b.wellCenter,38,['#e38aff','#ffda82','#f7dbff'],134,24);
        return;
      }
      if(this.blocked(nx,ny,b.r)||b.rkTime>b.rkDur){
        this.rkSetMode(b,'rest',.7);this.sound('tremor');this.shake=3;return;
      }
      if(!b.trail.length||dist(b,b.trail[b.trail.length-1])>13)b.trail.push({x:b.x,y:b.y,life:.61,seed:rand(0,6)});
      b.x=nx;b.y=ny;
      if(d<45&&!b.rammed&&this.clear(b,p)){b.rammed=true;this.damage(3,b.angle,false);}
      for(const u of this.partyUnits(true)){if(!b.ramHits)b.ramHits=new Set();if(dist(b,u)<42&&!b.ramHits.has(u)){b.ramHits.add(u);this.damageCompanion(u,3,b.angle,b,true);}}
      return;
    }

    if(b.rkMode==='recoil'){
      const k=Math.min(1,b.rkTime/Math.max(.01,b.rkDur));
      b.x=b.from.x+(b.to.x-b.from.x)*k;b.y=b.from.y+(b.to.y-b.from.y)*k;
      if(k>=1){this.shake=2;this.rkSetMode(b,'stalk',.63);}
      return;
    }

    if(b.rkMode==='stunned'&&b.recoil&&b.rkTime>=b.rkDur){
      b.recoil=false;
      const outward=aim(b.wellCenter,b);
      for(const shift of [0,1,-1,.5,-.5,1.4,-1.4]){
        const ang=outward+shift;
        const to={x:b.x+Math.cos(ang)*106,y:b.y+Math.sin(ang)*106};
        if(!this.blocked(to.x,to.y,b.r)&&this.clear(b,to,b.r)){
          b.from={x:b.x,y:b.y};b.to=to;this.rkSetMode(b,'recoil',.44);this.sound('swing');return;
        }
      }
    }

    if(d<44&&this.clear(b,p))this.displace(p,a,Math.min(44-d,110*dt));

    if(b.rkMode==='stalk'){
      b.angle=a;b.face=Math.cos(a)<0?-1:1;
      if(d>72){
        this.displace(b,a,dt*(rage?105:74));b.step+=dt*7;b.moving=true;
      }else b.moving=false;
      if(b.rkTime>=b.rkDur)this.ratKingWindup(b);
      return;
    }

    if(b.rkTime<b.rkDur)return;
    if(b.rkMode==='rest'||b.rkMode==='stunned'){this.rkSetMode(b,'stalk',rage?.63:.96);return;}
    if(b.rkMode==='charge'){
      this.rkSetMode(b,'dash',395/(rage?530:433));b.rammed=false;b.ramHits=new Set();this.sound('swing');return;
    }
    if(b.rkMode==='brood')this.ratKingSummon(b);
    if(b.rkMode==='slam'||b.rkMode==='blast'){
      const mind=b.rkMode==='blast';
      b.pulse={x:b.x,y:b.y,mind,a:b.angle,time:0,r:b.rkReach};
      this.sound(mind?'bolt':'tremor');this.shake=mind?3:5;
      this.aoeCompanions(b.x,b.y,b.rkReach+6,mind?2:3);
      if(d<b.rkReach+6&&(!mind||Math.abs(turn(b.angle,a))<.58)&&this.clear(b,p)&&p.inv<=0){
        this.damage(mind?2:3,a,mind);
        if(mind&&p.hp>0)this.word(p,'Psychic shock!','#efd5ff',.7,68);
      }
    }
    this.rkSetMode(b,'rest',rage?.48:.79);
  }

  menderAI(e,dt){
    const b=this.boss;
    if(!b||b.hp<=0||b.rkMode==='death'){e.hp=0;return;}
    e.flash=Math.max(0,(e.flash||0)-dt);e.stun=Math.max(0,(e.stun||0)-dt);
    if(e.stun>0)return;
    if(dist(e,b)<36){
      e.hp=0;
      const gain=Math.min(3,Math.max(0,b.max-b.hp));
      if(gain>0){b.hp+=gain;this.word(b,'+'+gain+' HP','#81ffb8',.9,98);this.sound('heal');}
      this.scatter(b,16,['#9cffac','#b669ff'],89,36);
      return;
    }
    const a=aim(e,b);e.face=Math.cos(a)<0?-1:1;e.moving=true;e.step+=dt*10;
    this.displace(e,a,dt*54);
  }

  bossAI(e,dt){
    if(e.kind==='rat_king')return this.ratKingAI(e,dt);
    const p=this.p;
    e.flash-=dt;e.inv=Math.max(0,e.inv-dt);e.reveal=Math.max(0,e.reveal-dt);e.slow=Math.max(0,(e.slow||0)-dt);
    this.slide(e,e.kx*dt,e.ky*dt);e.kx*=Math.exp(-12*dt);e.ky*=Math.exp(-12*dt);
    const d=dist(e,p),a=aim(e,p);
    if(!e.wake){if(this.active&&d<700)e.wake=true;else return;}
    e.visible=9;e.angle=a;
    const want=this.phaseFor(e);
    if(want>e.phaseIdx)this.enterPhase(e,want);
    const ph=e.phases[e.phaseIdx],sm=(ph.speedMult||1)*(e.slow>0?.6:1);
    if(Math.abs(Math.cos(a))>.1)e.face=Math.cos(a)<0?-1:1;
    if(d<e.r+p.r-2)this.displace(p,a,Math.min(140*dt,e.r+p.r-d));
    e.moving=false;
    if(e.act){
      const act=e.act;act.t-=dt;
      if(act.kind==='charge'){
        act.windup-=dt;
        if(act.windup<=0&&act.dash>0){
          act.dash-=dt;this.displace(e,act.angle,act.speed*dt);e.moving=true;e.step+=dt*12;
          if(!act.hit&&dist(e,p)<e.r+p.r+4){act.hit=true;this.damage(act.power,act.angle);}
          for(const u of this.partyUnits(true)){if(!act.chits)act.chits=new Set();if(dist(e,u)<e.r+(u.r||9)+4&&!act.chits.has(u)){act.chits.add(u);this.damageCompanion(u,act.power,act.angle,e,true);}}
        }
      }
      if(act.t<=0){e.act=null;e.bossCd=(ph.pause??1.5)/Math.max(.8,sm);}
      return;
    }
    e.bossCd-=dt;e.meleeCd-=dt;
    const keep=ph.keep??e.cfg.keep??80;
    let speed=0;
    if(d>keep+20)speed=e.spd*sm;else if(d<keep-30)speed=-e.spd*.55*sm;
    if(speed){this.displace(e,a,dt*speed);e.moving=true;e.step+=dt*7;}
    if(ph.melee!==false&&e.meleeCd<=0&&d<e.r+48){
      e.meleeCd=2.4;
      this.addRing(e.x,e.y,e.r+52,.55,e.power,e.color);
      e.act={kind:'melee',t:.95};this.sound('warn');return;
    }
    if(e.bossCd<=0){
      const list=ph.attacks||[];
      if(!list.length){e.bossCd=2;return;}
      const atk=list[e.atkIdx%list.length];e.atkIdx++;
      this.startAttack(e,atk,ph);
    }
  }
  updateHazards(dt){
    const p=this.p;
    for(const h of this.hazards){
      if(h.kind==='pool'){
        h.life-=dt;h.age+=dt;h.tick-=dt;
        if(h.tick<=0){h.tick=h.every;if(p.hp>0&&dist(p,h)<h.r-4)this.damage(h.power||1,aim(h,p));for(const u of this.partyUnits(true)){if((u.poolTick||0)<=this.t&&dist(u,h)<h.r-2){u.poolTick=this.t+(h.every||.8);this.damageCompanion(u,h.power||1,aim(h,u),null,true);}}}
        continue;
      }
      h.t-=dt;
      if(h.t<=0&&!h.done){
        h.done=true;
        if(h.kind==='ring'&&h.damages&&h.power>0&&p.hp>0&&dist(p,h)<h.r+6)this.damage(h.power,aim(h,p));
        if(h.kind==='ring'&&h.damages&&h.power>0)this.aoeCompanions(h.x,h.y,h.r+6,h.power);
        if(h.kind==='ring'){
          this.waves.push({x:h.x,y:h.y-6,r:8,maxR:h.r,color:h.color||'#ff6a4a',life:.38,max:.38});
          if(h.bolt){this.scatter(h,16,['#8ff3ff','#ffffff'],90,26);this.sound('tremor');}
          else if(!h.sigil&&h.damages)this.sound('tremor');
          this.shake=Math.max(this.shake,h.damages?3.5:1.5);
        }
        if(h.onFire)h.onFire(h);
      }
    }
    this.hazards=this.hazards.filter(h=>h.kind==='pool'?h.life>0:!h.done);
  }
  bossDefeated(e){
    const rw=(e.cfg&&e.cfg.rewards)||{};
    this.hazards=[];
    for(const o of this.enemies)if(o!==e&&o.temporary&&o.hp>0){o.hp=0;this.scatter(o,12,['#655775','#c9a0ff','#ffffff'],80,18);}
    if(rw.coins){this.p.gold+=rw.coins;this.p.runGold+=rw.coins;this.campaign.coins=this.p.gold;}
    if(rw.xp)this.awardXp(rw.xp,e);
    const parts=[];
    for(const [id,n] of Object.entries(rw.items||{})){const l=this.giveItem(id,n,e,false);if(l)parts.push(l);}
    if(rw.trinket){
      const m=Levels.getManifest(),t=m&&m.trinkets&&m.trinkets[rw.trinket];
      this.campaign.trinkets[rw.trinket]=(this.campaign.trinkets[rw.trinket]||0)+1;
      if(typeof AI!=='undefined'&&t)AI.relicPickup(rw.trinket,t.name);
      if(t)parts.push(t.name);
    }
    this.bossDown={name:e.name,cache:parts,coins:(rw.coins||0)+e.worth,xp:(rw.xp||0)+e.xp};
    this.sound('bossdown');this.shake=7;this.flare=.6;
    this.scatter(e,70,['#ffe179','#fffdd6','#c9a0ff','#72f3ff'],170,30);
    this.word(e,'BOSS DEFEATED','#ffe179',2.6,90);
    this.note(e.name+' falls! Cache: '+(parts.join(', ')||'coins and glory'),4.6);
  }

  goalEnemies(){return this.enemies.filter(e=>!e.temporary);}
  goalKills(){return this.enemies.filter(e=>!e.temporary&&e.hp<=0).length;}
  goalEnemyCount(){return this.goalEnemies().length;}
  // mod24: hidden / optional bonus stashes never count toward finishing a level.
  isBonusChest(b){return Boolean(b&&(b.hidden||b.optional));}
  requiredChestCount(){return this.boxes.filter(b=>!this.isBonusChest(b)).length;}
  requiredLooted(){return this.boxes.filter(b=>b.opened&&!this.isBonusChest(b)).length;}
  bonusChestCount(){return this.boxes.filter(b=>this.isBonusChest(b)).length;}
  bonusLooted(){return this.boxes.filter(b=>b.opened&&this.isBonusChest(b)).length;}

  // True while any living enemy is awake/attacking near Kaldreth, or damage was dealt/taken recently.
  inCombat(){
    const man=Levels.getManifest()||{};
    const rules=man.combatRules||{};
    const recent=rules.recentDamageSeconds??3.5;
    const range=rules.enemyCombatRange??280;
    if(this.t-this.lastCombatT<recent)return true;
    for(const e of this.enemies){
      if(e.hp<=0)continue;
      if((e.wake||e.wind>0||e.atk>0)&&dist(e,this.p)<range)return true;
    }
    return false;
  }

  doorRange(){
    const man=Levels.getManifest()||{};
    return (man.combatRules&&man.combatRules.doorRange)||66;
  }

  // Returns 'entered', 'combat', or null (not near the door)
  tryEnterDoor(){
    if(!this.door||!this.nearDoor||this.ending||this.doorCooldown>0)return null;
    if(this.inCombat()){
      this.note('Cannot enter while in combat!',2.2);
      this.sound('warn');
      return 'combat';
    }
    return 'entered';
  }

  // Called when leaving a mid-map tavern/camp: step cleanly clear of the door, apply cooldown, refresh stats & companions.
  exitDoorSafely(){
    this.doorCooldown=1.25;
    this.doorRequest=null;
    this.nearDoor=false;
    const p=this.p;
    p.downed=false;
    if(p.hp<=0)p.hp=Math.max(1,Math.round(p.maxHp*0.5));
    p.inv=Math.max(p.inv,0.9);
    if(this.door&&(this.blocked(p.x,p.y,p.r)||dist(p,this.door)<36)){
      const cx=(this.bounds[0]+this.bounds[2])/2,cy=(this.bounds[1]+this.bounds[3])/2;
      const baseA=Math.atan2(cy-this.door.y,cx-this.door.x);
      let placed=false;
      for(const rad of [40,52,64,28]){
        for(let i=0;i<12;i++){
          const a=baseA+(i%2===0?1:-1)*Math.ceil(i/2)*(Math.PI/6);
          const nx=limit(this.door.x+Math.cos(a)*rad,this.bounds[0]+20,this.bounds[2]-20);
          const ny=limit(this.door.y+Math.sin(a)*rad,this.bounds[1]+20,this.bounds[3]-20);
          if(!this.blocked(nx,ny,p.r)){p.x=nx;p.y=ny;placed=true;break;}
        }
        if(placed)break;
      }
    }
    if(this.refreshStats)this.refreshStats();
    this.syncCompanions();
    for(const comp of this.companions){
      if(this.blocked(comp.x,comp.y,comp.r||9)){comp.x=p.x;comp.y=p.y;}
    }
  }

  // Rebuild the active companions after a tavern/camp switch without touching the live map.
  syncCompanions(){
    if(this.companions.length||this.secUnit)this.saveCompVitals();
    this._syncCompanionsInner();
    this.syncSecUnit();
    for(const comp of this.companions)if(typeof comp.hp!=='number')this.initCompHp(comp,comp.id);
    if(this.secUnit&&typeof this.secUnit.hp!=='number')this.initCompHp(this.secUnit,'secunit');
  }
  _syncCompanionsInner(){
    const want=(this.campaign.activeCompanions||[]).slice(0,this.campaign.maxCompanionSlots||1);
    const have=this.companions.map(c=>c.id);
    if(want.join('|')===have.join('|'))return;
    const old=new Map(this.companions.map(c=>[c.id,c]));
    this.companions=want.map((cid,idx)=>{
      const prev=old.get(cid);
      if(prev){prev.slotIdx=idx;return prev;}
      const def=Levels.getCompanionDef(cid);
      if(!def)return null;
      let cx=this.p.x+(idx===0?-26:26),cy=this.p.y+(idx===0?16:-16);
      if(this.blocked(cx,cy,9)){cx=this.p.x;cy=this.p.y;}
      return {id:cid,def,slotIdx:idx,x:cx,y:cy,r:9,angle:0,face:1,step:0,moving:false,cd:.75+idx*.35,healCd:4.0,castFx:0,atk:0};
    }).filter(Boolean);
  }

  // Pick a reachable, walkable spot away from Kaldreth for the rift event.
  riftSpot(){
    for(let i=0;i<400;i++){
      const x=rand(this.bounds[0]+60,this.bounds[2]-60),y=rand(this.bounds[1]+60,this.bounds[3]-60);
      if(this.blocked(x,y,20))continue;
      const d=Math.hypot(x-this.p.x,y-this.p.y);
      if(d<260||d>900)continue;
      if(this.door&&Math.hypot(x-this.door.x,y-this.door.y)<90)continue;
      if(this.enemies.some(e=>e.hp>0&&Math.hypot(x-e.x,y-e.y)<50))continue;
      if(this.boxes.some(b=>Math.hypot(x-b.x,y-b.y)<120))continue;
      if(this.supply.some(b=>Math.hypot(x-b.x,y-b.y)<70))continue;
      return {x,y};
    }
    return null;
  }

  spawnRift(){
    const spot=this.riftSpot();
    if(!spot){this.riftSchedule=this.playTime+4;return;}
    const cfg=this.slotCfg;
    const kind=Math.random()<(cfg.opponentChance??0.5)?'opponent':'treasure';
    if(kind==='opponent'){
      const o=cfg.opponent||{};
      const hp=o.hp||9;
      const e={
        type:o.type||'herald',id:this.enemies.length,name:o.name||"Gristral's Emissary",sprite:o.sprite||'fiend',style:o.style||'ranged',
        hp,max:hp,range:o.range||200,aggro:o.aggro||420,spd:o.spd||62,reload:o.reload||1.6,cast:o.cast||0.55,power:o.power||3,r:o.r||12,
        worth:o.worth||40,xp:o.xp||120,temporary:true,rift:true,
        x:spot.x,y:spot.y,homeX:spot.x,homeY:spot.y,seed:rand(0,tau),angle:0,face:1,
        step:0,moving:false,wake:true,atk:0,cd:.8,wind:0,stun:0,slow:0,flash:0,kx:0,ky:0,visible:3
      };
      this.enemies.push(e);
      this.anomaly={kind,x:spot.x,y:spot.y,enemy:e,life:cfg.opponentSeconds||35,max:cfg.opponentSeconds||35};
      this.sound('anomaly');
      this.note('A fleeting figure steps through a portal...',3.2);
    }else{
      this.anomaly={kind,x:spot.x,y:spot.y,life:cfg.treasureSeconds||40,max:cfg.treasureSeconds||40,name:(cfg.treasure&&cfg.treasure.name)||'Planar Reliquary'};
      this.sound('secret');
      this.note('A planar rift chimes somewhere in the dark...',3.2);
    }
    this.scatter(spot,30,['#ffe179','#c9a0ff','#ffffff'],120,20);
  }

  unlockSlot2(){
    const c=this.campaign;
    if(c.maxCompanionSlots>=2)return;
    c.maxCompanionSlots=2;c.slot2Unlocked=true;c.slot2Source='rift';
    this.sound('slot');
    this.note('2nd Companion Slot Unlocked! Visit a camp or tavern to bring two companions.',4.2);
    this.word(this.p,'2ND SLOT!','#ffe179',2.2,80);
    this.scatter(this.p,40,['#ffe179','#c9a0ff','#ffffff','#72f3ff'],140,26);
    Levels.saveLocalCampaign(c,null);
  }

  openReliquary(){
    const a=this.anomaly;
    if(!a||a.kind!=='treasure')return false;
    const cfg=(this.slotCfg&&this.slotCfg.treasure)||{};
    const coins=cfg.coins||60;
    this.p.gold+=coins;this.p.runGold+=coins;this.campaign.coins=this.p.gold;
    this.awardXp(cfg.xp||120,a);
    this.sound('chest');
    this.word(a,'+'+coins+'c  +'+(cfg.xp||120)+' XP','#ffdb72',1.6,60);
    this.scatter(a,26,['#ffe179','#c9a0ff','#fffdd6'],100,20);
    this.anomaly=null;this.nearAnomaly=false;
    this.unlockSlot2();
    return true;
  }

  updateRift(dt){
    if(this.campaign.maxCompanionSlots>=2&&!this.anomaly){this.riftSchedule=null;return;}
    if(this.riftSchedule!==null&&!this.anomaly&&!this.riftDone){
      this.playTime+=dt;
      if(this.playTime>=this.riftSchedule){this.riftSchedule=null;this.spawnRift();}
    }
    const a=this.anomaly;
    this.nearAnomaly=false;
    if(!a)return;
    a.life-=dt;
    if(a.kind==='opponent'){
      const e=a.enemy;
      a.x=e.x;a.y=e.y;
      if(e.hp<=0){
        this.anomaly=null;this.riftDone=true;
        this.enemies=this.enemies.filter(x=>x!==e);
        this.unlockSlot2();
        return;
      }
    }else{
      if(dist(this.p,a)<=57&&this.clear(this.p,a))this.nearAnomaly=true;
    }
    if(a.life<=0){
      // Missed: it vanishes cleanly; the next Map 17+ visit (or replay) rolls a new chance.
      this.scatter(a,26,['#c9a0ff','#ffffff','#7a5cff'],110,18);
      this.sound('vanish');
      if(a.kind==='opponent')this.enemies=this.enemies.filter(x=>x!==a.enemy);
      this.anomaly=null;this.riftDone=true;
      this.note(a.kind==='opponent'?'The fleeting figure slips back through its portal...':'The hidden reliquary phases out of sight...',2.6);
    }
  }

  blocked(x,y,r=0){
    const b=this.bounds;
    if(x<b[0]+r||x>b[2]-r||y<b[1]+r||y>b[3]-r)return true;
    for(let i=0;i<this.circles.length;i++){
      const c=this.circles[i];
      if(((x-c.x)/(c.rx+r))**2+((y-c.y)/(c.ry+r))**2<1)return true;
    }
    for(let i=0;i<this.walls.length;i++){
      const a=this.walls[i];
      if(x>a[0]-r&&x<a[2]+r&&y>a[1]-r&&y<a[3]+r)return true;
    }
    for(let i=0;i<this.sightDoors.length;i++){
      const d=this.sightDoors[i];
      if(!d.opened&&x>d.x-r&&x<d.x+d.w+r&&y>d.y-r&&y<d.y+d.h+r)return true;
    }
    return false;
  }

  doorDist(pt,d){
    const dx=Math.max(d.x-pt.x,0,pt.x-(d.x+d.w));
    const dy=Math.max(d.y-pt.y,0,pt.y-(d.y+d.h));
    return Math.hypot(dx,dy);
  }

  clear(a,b,r=2){
    const n=Math.ceil(dist(a,b)/8);
    for(let i=1;i<n;i++)if(this.blocked(a.x+(b.x-a.x)*i/n,a.y+(b.y-a.y)*i/n,r))return false;
    return true;
  }

  slide(u,dx,dy){
    if(!this.blocked(u.x+dx,u.y,u.r))u.x+=dx;
    if(!this.blocked(u.x,u.y+dy,u.r))u.y+=dy;
  }

  displace(u,a,d){this.slide(u,Math.cos(a)*d,Math.sin(a)*d);}

  awardXp(amount,at){
    if(!amount||amount<=0)return;
    const prevLv=this.p.partyLevel;
    this.p.xp+=amount;
    this.p.runXp+=amount;
    this.campaign.xp=this.p.xp;
    const newLv=Levels.getPartyLevel(this.p.xp);
    if(newLv>prevLv){
      this.p.partyLevel=newLv;
      this.campaign.partyLevel=newLv;
      this.refreshStats();
      this.sound('heal');
      this.word(this.p,'LEVEL '+newLv+'!','#72f3ff',1.8,68);
      this.scatter(this.p,28,['#72f3ff','#ffe179','#ffffff'],110,24);
      const notes=['Level '+newLv+'!'];
      if(typeof RPG5E!=='undefined'){
        const newlyAtk=RPG5E.KALDRETH_ATTACKS.find(a=>a.level===newLv);
        if(newlyAtk)notes.push('Unlocked '+newlyAtk.name+'!');
        if(RPG5E.pendingAbilityPicks(this.campaign)>0||RPG5E.pendingCompanionPicks(this.campaign)>0){
          this.pendingLevelUp=true;
          notes.push('New 5e Upgrade Ready (C)!');
        }
      }
      this.note(notes.join(' '),3.2);
    }
  }

  loot(){
    if(this.nearAnomaly&&(!(this.near&&!this.near.opened)||dist(this.p,this.anomaly)<=dist(this.p,this.near)))return this.openReliquary();
    let b=this.near;if(!b||b.opened)return false;
    if(b.hidden&&!b.revealed){this.note('Something seems hidden here...',1.4);return false;}
    if(b.trapped&&!b.trapDisarmed){
      b.trapSpotted=true;b.trapDisarmed=true;
      this.triggerTrapEffect(b,'Trapped Chest',b.trapDc||12,'DEX','poisoned',2);
    }
    b.opened=true;this.near=null;
    this.p.looted++;
    const bonusStash=this.isBonusChest(b);
    this.p.gold+=b.gold;this.p.runGold+=b.gold;this.p.cloth++;
    this.campaign.coins=this.p.gold;this.campaign.cloth=this.p.cloth;
    this.awardXp(b.xp||15,b);
    let extra='';
    if(b.items){
      for(const [iid,n] of Object.entries(b.items)){const got=this.giveItem(iid,Math.max(1,Math.floor(n)||1),b,false);if(got)extra+='  +'+got;}
    }
    if(b.trinket){
      const m=Levels.getManifest();
      const tDef=m&&m.trinkets&&m.trinkets[b.trinket];
      this.campaign.trinkets[b.trinket]=(this.campaign.trinkets[b.trinket]||0)+1;
      if(typeof AI!=='undefined'&&tDef)AI.relicPickup(b.trinket,tDef.name);
      if(tDef)extra='  +'+tDef.name;
    }
    this.sound('chest');
    if(bonusStash){
      this.word(b,'Hidden Stash!  +'+b.gold+'c  +'+(b.xp||15)+' XP'+extra,'#72f3ff',1.8,Math.max(43,b.y-this.p.y+68));
      this.note('Hidden Stash! Bonus loot (not needed to finish the level).',2.2);
      if(typeof Telemetry!=='undefined')Telemetry.crumb('hidden_stash','opened bonus stash',{required:this.requiredLooted()+'/'+this.requiredChestCount()});
    }else this.word(b,'+'+b.gold+'c  +'+(b.xp||15)+' XP'+extra,'#ffdb72',1.55,Math.max(43,b.y-this.p.y+68));
    this.scatter(b,20,['#ffe179','#fffdd6','#e47b26'],95,20);
    return true;
  }

  heal(){
    const p=this.p;
    if(this.ending||p.hp<=0)return false;
    const dn=this.downedNear();
    if(dn&&p.cloth>0)return this.bandageTo(dn);
    if(p.hp>=p.maxHp){
      const hurt=this.companions.filter(c=>!c.downed&&c.hp<c.maxHp&&dist(p,c)<150).sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp)[0];
      if(hurt&&p.cloth>0)return this.bandageTo(hurt);
      this.note('Already at full health');return false;}
    if(p.cloth<=0){this.note('No bandages left: find one in a chest or buy at a tavern');this.sound('warn');return false;}
    const baseHeal=4+(this.stats&&this.stats.healBonus||0);
    let gain=Math.min(p.maxHp-p.hp,baseHeal);p.hp+=gain;p.cloth--;this.campaign.cloth=p.cloth;this.flare=.5;
    if(this.stats&&this.stats.cleanseOnHeal)this.cleanseConditions(['poisoned','burning']);
    this.sound('heal');this.word(p,'+'+(gain/2)+' '+(gain===2?'heart':'hearts'),'#96ffa5',1,52);
    this.scatter(p,20,['#74ec9a','#a0ff79','#f1ffd6'],70,18);
    // Rallying Presence (Second Wind): nearby standing companions recover a little and gain 1 temp HP.
    const mastery=Boolean(this.stats&&this.stats.cleanseOnHeal);
    this.rallyCompanions(mastery?2:1,120,mastery);
    return true;
  }

  word(u,msg,color,life=1,h=45){this.words.push({x:u.x,y:u.y-h,msg,color,life,max:life});}

  scatter(u,n,colors,speed,up){
    for(let i=0;i<n;i++){
      let a=rand(0,tau),v=rand(speed*.24,speed),life=rand(.17,.56);
      this.particles.push({x:u.x+rand(-5,5),y:u.y-up+rand(-5,5),vx:Math.cos(a)*v,vy:Math.sin(a)*v-42,life,max:life,col:colors[i%colors.length],size:Math.random()<.26?4:2});
    }
  }

  damage(n,a,psychic=false,attacker=null){
    let p=this.p;
    if(p.downed&&!this.ending){
      if(this.secUnit&&!this.secUnit.offline&&this.secUnit.deflectCd<=0&&dist(this.secUnit,p)<150&&!psychic){
        this.secUnit.deflectCd=(typeof RPG5E!=='undefined'&&RPG5E.hasCompanionAbility(this.campaign,'cog','flash_of_genius'))?2.6:3.8;
        this.secUnit.fx=.45;this.sound('ward');
        this.word(this.secUnit,'SecUnit guards Kaldreth!','#5ce1e6',1.1,50);
        this.damageCompanion(this.secUnit,1,a,attacker,false);
        return;
      }
      this.hitDownedPlayer(n);return;
    }
    if(p.inv>0||p.hp<=0||this.ending)return;
    if(p.riposte>0&&!psychic){
      p.riposte=0;p.inv=.65;
      this.sound('ward');
      this.word(p,'RIPOSTE!','#b48cff',1.2,72);
      this.waves.push({x:p.x,y:p.y-10,r:10,maxR:88,life:.32,max:.32,color:'#b48cff'});
      this.scatter(p,18,['#b48cff','#ffe179','#ffffff'],110,20);
      for(const e of this.enemies){
        if(e.hp>0&&dist(p,e)<=92)this.hurtEnemy(e,this.dmgMult(p.damage+2),aim(p,e),155,.6);
      }
      return;
    }
    if(this.secUnit&&!this.secUnit.offline&&this.secUnit.deflectCd<=0&&dist(this.secUnit,p)<150&&!psychic){
      this.secUnit.deflectCd=(typeof RPG5E!=='undefined'&&RPG5E.hasCompanionAbility(this.campaign,'cog','flash_of_genius'))?2.6:3.8;
      this.secUnit.fx=.45;
      this.sound('ward');
      this.word(this.secUnit,'SecUnit Deflect!','#5ce1e6',1.15,52);
      this.waves.push({x:p.x,y:p.y-10,r:8,maxR:54,life:.26,max:.26,color:'#5ce1e6'});
      this.scatter(p,14,['#5ce1e6','#ffffff','#72f3ff'],95,22);
      n=Math.max(0,n-2);
      this.damageCompanion(this.secUnit,1,a,attacker,false);
      if(n<=0){p.inv=.55;return;}
    }
    if(psychic&&this.campaign&&this.campaign.crownOfWhispers){
      n=Math.ceil(n/2);
      this.word(p,'Crown halves psychic!','#e4b8ff',.95,78);
    }
    this.lastCombatT=this.t;
    if(this.stoneWard>0&&n>1){
      n=Math.max(1,n-1);
      this.word(p,'Stone Ward','#d9a066',.8,70);
    }
    if(p.shield>0&&n>0){
      const soak=Math.min(p.shield,n);p.shield-=soak;n-=soak;
      this.word(p,'Ward -'+(soak/2)+'h','#ffd9a0',.8,74);this.scatter(p,8,['#d9a066','#ffe0a8','#ffffff'],60,20);
      if(n<=0){p.inv=.5;this.sound('ward');return;}
    }
    p.hp=Math.max(0,p.hp-n);p.inv=1.06;p.kx=159*Math.cos(a);p.ky=159*Math.sin(a);this.shake=4;this.heat=.36;
    this.scatter(p,11,['#f46e5c','#ffdca0','#d03139'],69,21);this.sound('hurt');
    if(!p.hp){if(!this.tryDownPlayer()){this.finish='lost';this.ending=.94;}}
    else{
      if(attacker&&typeof RPG5E!=='undefined'){
        const ca=RPG5E.mobConditionAttack(attacker);
        if(ca&&Math.random()<ca.chance)this.applyCondition(ca.condition,ca.dc,ca.save);
      }
      if(p.hp<=Math.ceil(p.maxHp/2)&&p.cloth&&!this.low){this.low=true;this.note('Use a bandage to heal',2);}
    }
  }

  hurtEnemy(e,dmg,dir,knock=123,stunExtra=0,slowExtra=0){
    if(e.hp<=0)return;
    if(e.isBoss&&e.inv>0)return;
    if(e.kind==='rat_king'){
      if(e.rkMode==='death'||e.rkMode==='break')return;
      if(e.rkMode==='stunned')dmg=Math.max(dmg+1,dmg*2);
      e.hp=Math.max(0,e.hp-dmg);e.flash=.128;this.lastCombatT=this.t;
      this.sound('hit');this.scatter(e,11,['#ffda73','#ff7131','#fffbd4'],92,42);
      if(e.hp<=0){this.ratKingStartDeath(e);return;}
      if(e.rkPhase===1&&e.hp<=e.max/2)this.ratKingShatter(e);
      return;
    }
    e.hp-=dmg;e.flash=.128;
    this.lastCombatT=this.t;
    const isHeavy=e.isBoss||e.type==='tough'||e.type==='bone'||e.type==='ooze';
    if(e.isBoss){e.reveal=1.4;knock*=.25;stunExtra=0;if(slowExtra>0)slowExtra=Math.min(slowExtra,.8);}
    e.stun=Math.max(e.stun,e.isBoss?0:(isHeavy?.15:.25)+stunExtra);
    if(slowExtra>0)e.slow=Math.max(e.slow,slowExtra);
    e.visible=2.4;e.wake=true;
    e.kx=Math.cos(dir)*knock;e.ky=Math.sin(dir)*knock;
    if(!isHeavy&&e.wind>0){e.wind=0;e.cd=.43;}
    this.sound('hit');
    this.scatter(e,10,['#ffffe4','#fac057','#eb782c'],105,24);
    if(e.hp<=0){
      e.hp=0;e.wind=0;
      if(!e.temporary)this.p.kills++;
      this.p.gold+=e.worth;this.p.runGold+=e.worth;
      this.campaign.coins=this.p.gold;
      this.awardXp(e.xp||18,e);
      this.scatter(e,22,['#655775','#272030','#efb547','#cc5d45'],81,20);
      this.word(e,'+'+e.xp+' XP  +'+e.worth+'c','#ffdb75',1.0,47);
      if(e.isBoss)this.bossDefeated(e);else this.rollDrop(e);
    }
  }

  swing(angle){
    const p=this.p;
    if(this.near&&!this.target){this.loot();p.cd=.32;return;}
    const frightMult=p.conditions&&p.conditions.frightened>0?1.25:1;
    p.atk=.275;p.cd=(.401*frightMult)/this.buffMult('haste','attackMult');p.hit=new Set();p.attackAngle=this.target?aim(p,this.target):angle??p.angle;
    p.angle=p.attackAngle;
    p.face=Math.cos(p.angle)<-.04?-1:Math.cos(p.angle)>.04?1:p.face;
    this.sound('swing');
  }

  slash(){
    const p=this.p;
    for(let e of this.enemies){
      if(e.hp<=0||p.hit.has(e)||dist(p,e)>78||!this.clear(p,e))continue;
      let dir=aim(p,e);
      if(Math.abs(turn(p.attackAngle,dir))>1.42&&dist(p,e)>27)continue;
      p.hit.add(e);this.shake=1.9;
      this.hurtEnemy(e,this.dmgMult(p.damage),dir,123);
    }
  }

  updateCompanion(comp,dt){
    if(comp.downed){comp.moving=false;comp.step=0;comp.castFx=0;return;}
    if(this.p.downed){
      comp.cd=Math.max(0,comp.cd-dt);comp.healCd=Math.max(0,comp.healCd-dt);comp.castFx=Math.max(0,comp.castFx-dt);comp.atk=Math.max(0,comp.atk-dt);
      comp.aidCd=Math.max(0,(comp.aidCd||0)-dt);
      if(this.rescueMove(comp,dt))return;
      comp.moving=false;
    }
    const p=this.p,def=comp.def;
    if(!p.downed){
    comp.cd=Math.max(0,comp.cd-dt);
    comp.healCd=Math.max(0,comp.healCd-dt);
    comp.castFx=Math.max(0,comp.castFx-dt);
    comp.atk=Math.max(0,comp.atk-dt);
    }
    comp.moving=false;

    const lv=p.partyLevel||1;
    const upgRank=(this.campaign.upgrades&&this.campaign.upgrades[def.upgradeId])||0;
    const abilityDmg=this.dmgMult(def.baseDamage+Math.floor((lv-1)/2)+upgRank);
    const abilityCd=Math.max(def.minCooldown,def.baseCooldown-(lv-1)*.16-upgRank*.22);

    // Find nearest living enemy within sight of companion or Kaldreth
    let target=null,bestD=265;
    for(let e of this.enemies){
      if(e.hp<=0)continue;
      const de=dist(comp,e),dp=dist(p,e);
      if((de<bestD||dp<220)&&this.clear(comp,e,3)){
        if(de<bestD){bestD=de;target=e;}
      }
    }

    // Tight formation anchor beside/behind Kaldreth so multiple companions fit cleanly on existing maps
    const sideAngle=p.angle+(comp.slotIdx===0?2.35:-2.35);
    const anchor={
      x:p.x+Math.cos(sideAngle)*30,
      y:p.y+Math.sin(sideAngle)*26
    };

    let moveGoal=anchor;
    if(target){
      const dTarget=dist(comp,target);
      if(def.role==='melee'&&dTarget>38){
        moveGoal=target;
      }else if(def.role==='ranged'&&dTarget>def.range*.85){
        moveGoal=target;
      }else if(def.role==='support'&&dTarget>95&&dist(p,target)<190){
        moveGoal=target;
      }else if(def.role==='fixer'&&dTarget>def.range*.88){
        moveGoal=target;
      }else if((def.role==='earth'||def.role==='druid')&&dTarget>def.range*.8){
        moveGoal=target;
      }
    }

    const dAnchor=dist(comp,anchor);
    if(dist(comp,p)>230){
      // Tether back to Kaldreth if separated around a wall
      moveGoal=p;
    }
    const dGoal=dist(comp,moveGoal);
    if(dGoal>14){
      const dir=aim(comp,moveGoal);
      const spd=dAnchor>140?def.speed*1.18:def.speed;
      this.displace(comp,dir,Math.min(dGoal,spd*dt));
      comp.angle=dir;
      if(Math.abs(Math.cos(dir))>.1)comp.face=Math.cos(dir)<0?-1:1;
      comp.moving=true;
      comp.step+=dt*9;
    }else{
      comp.step=0;
    }

    // Soft separation from Kaldreth and other companions (never blocks Kaldreth)
    const dp=dist(comp,p);
    if(dp<20&&dp>0.1)this.displace(comp,aim(p,comp),Math.min(75*dt,22-dp));
    for(let other of this.companions){
      if(other!==comp){
        const dc=dist(comp,other);
        if(dc<24&&dc>0.1)this.displace(comp,aim(other,comp),48*dt);
      }
    }

    // Stone Ward (Ocosc): periodic damage reduction + Remove Curse cleanse
    if(def.role==='earth'&&comp.healCd<=0&&p.hp>0&&!this.ending&&this.active){
      if(typeof RPG5E!=='undefined'&&RPG5E.hasCompanionAbility(this.campaign,'ocosc','remove_curse')){
        this.cleanseConditions(['poisoned','frightened','slowed','burning']);
      }
      this.stoneWard=Math.max(this.stoneWard,4+lv*.5+upgRank*1.5);
      comp.healCd=Math.max(9,16-(lv-1)*.6-upgRank*1.2);
      comp.castFx=.55;
      this.sound('ward');
      this.word(p,'Stone Ward','#d9a066',1.1,56);
      this.scatter(p,14,[def.color,'#f0d0a0','#ffffff'],60,18);
    }

    // Regenerative Spores (One of Many): periodic heal
    if(def.role==='druid'&&comp.healCd<=0&&p.hp>0&&p.hp<=p.maxHp-2&&!this.ending){
      const mend=Math.min(p.maxHp-p.hp,1+(lv>=3?1:0)+upgRank);
      if(mend>0){
        p.hp+=mend;
        comp.healCd=Math.max(5.5,10-(lv-1)*.6-upgRank*1.2);
        comp.castFx=.55;
        this.flare=.32;
        this.sound('heal');
        this.word(p,'Spores +'+(mend/2)+'h',def.color,1.15,56);
        this.scatter(p,14,[def.color,'#96ffa5','#ffffff'],62,20);
      }
    }

    // Periodic mend for Thorne (support) & Cog (fixer)
    if((def.role==='support'||def.role==='fixer')&&comp.healCd<=0&&p.hp>0&&p.hp<=p.maxHp-2&&!this.ending){
      const mend=Math.min(p.maxHp-p.hp,(def.role==='fixer'?2:1)+(lv>=3?1:0)+upgRank);
      if(mend>0){
        p.hp+=mend;
        comp.healCd=Math.max(5.5,10.5-(lv-1)*.7-upgRank*1.2);
        comp.castFx=.55;
        this.flare=.32;
        this.sound('heal');
        this.word(p,(def.role==='fixer'?'Cog mend +':'Chord +')+(mend/2)+'h',def.color,1.15,56);
        this.scatter(p,14,[def.color,'#96ffa5','#ffffff'],62,20);
      }
    }

    // Combat ability on cooldown
    if(target&&comp.cd<=0&&this.active){
      const dTarget=dist(comp,target);
      const dir=aim(comp,target);
      if(def.role==='ranged'&&dTarget<=def.range&&this.clear(comp,target,3)){
        comp.cd=abilityCd;comp.castFx=.45;comp.atk=.25;comp.face=Math.cos(dir)<0?-1:1;
        this.bolts.push({
          x:comp.x+Math.cos(dir)*14,y:comp.y+Math.sin(dir)*14,
          vx:Math.cos(dir)*220,vy:Math.sin(dir)*220,life:1.35,
          friendly:true,color:def.boltColor,damage:abilityDmg,
          slow:1.6+lv*.35+upgRank*.5,source:def.name
        });
        this.sound('throw');
        this.scatter(comp,7,[def.color,'#ffffff'],54,18);
      }else if(def.role==='melee'&&dTarget<=def.range+12){
        comp.cd=abilityCd;comp.castFx=.45;comp.atk=.28;comp.face=Math.cos(dir)<0?-1:1;
        this.displace(comp,dir,16);
        this.hurtEnemy(target,abilityDmg,dir,145,.38+lv*.1+upgRank*.15,0);
        this.word(comp,'Flurry!',def.color,.7,42);
        this.scatter(target,12,[def.color,'#fff5b2'],90,22);
      }else if(def.role==='support'&&dTarget<=def.range){
        comp.cd=abilityCd;comp.castFx=.5;comp.atk=.25;
        this.waves.push({x:comp.x,y:comp.y-12,r:14,maxR:def.range+12,color:def.boltColor,life:.36,max:.36});
        let hitAny=false;
        for(let e of this.enemies){
          if(e.hp>0&&dist(comp,e)<=def.range+12&&this.clear(comp,e,3)){
            this.hurtEnemy(e,abilityDmg,aim(comp,e),150,.22,0);
            hitAny=true;
          }
        }
        if(hitAny){this.word(comp,'Thunderwave!',def.color,.8,44);this.sound('swing');}
      }else if(def.role==='fixer'&&dTarget<=def.range&&this.clear(comp,target,3)){
        comp.cd=abilityCd;comp.castFx=.45;comp.atk=.24;comp.face=Math.cos(dir)<0?-1:1;
        this.bolts.push({
          x:comp.x+Math.cos(dir)*14,y:comp.y+Math.sin(dir)*14,
          vx:Math.cos(dir)*240,vy:Math.sin(dir)*240,life:1.2,
          friendly:true,color:def.boltColor,damage:abilityDmg,slow:.6,source:def.name
        });
        this.sound('throw');
        this.scatter(comp,7,[def.color,'#ffe179'],55,18);
      }else if((def.role==='earth'||def.role==='druid')&&dTarget<=def.range){
        // Earth Tremor (stun AoE) / Spore Cloud (slow AoE)
        comp.cd=abilityCd;comp.castFx=.5;comp.atk=.25;
        const earth=def.role==='earth';
        this.waves.push({x:comp.x,y:comp.y-8,r:14,maxR:def.range+10,color:def.boltColor,life:.4,max:.4});
        let hitAny=false;
        for(let e of this.enemies){
          if(e.hp>0&&dist(comp,e)<=def.range+10&&this.clear(comp,e,3)){
            if(earth)this.hurtEnemy(e,abilityDmg,aim(comp,e),70,.7+lv*.12+upgRank*.25,0);
            else this.hurtEnemy(e,abilityDmg,aim(comp,e),30,0,2.2+lv*.3+upgRank*.6);
            hitAny=true;
          }
        }
        if(hitAny){this.word(comp,earth?'Earth Tremor!':'Spore Cloud!',def.color,.8,44);this.sound(earth?'tremor':'swing');}
      }
    }
  }

  player(dt,input){
    const p=this.p;
    if(p.downed){
      p.inv-=dt;p.moving=false;p.step=0;p.atk=0;p.buffer=0;
      this.slide(p,p.kx*dt,p.ky*dt);p.kx*=Math.exp(-10*dt);p.ky*=Math.exp(-10*dt);
      this.near=null;this.target=null;this.nearDoor=false;
      return;
    }
    p.inv-=dt;p.cd-=dt;p.atk=Math.max(0,p.atk-dt);
    p.riposte=Math.max(0,(p.riposte||0)-dt);
    for(const k of Object.keys(p.specialCds||{}))p.specialCds[k]=Math.max(0,p.specialCds[k]-dt);
    const stunned=p.conditions&&p.conditions.stunned>0;
    const slowed=p.conditions&&p.conditions.slowed>0;
    const dx=stunned?0:(input.dx||0),dy=stunned?0:(input.dy||0),mag=Math.hypot(dx,dy);
    p.moving=mag>.1;
    if(p.moving){
      const condSpd=slowed?0.68:1;
      const statSpd=(this.stats&&this.stats.speedMult)||1;
      let vel=dt*(p.atk>.12?91:147)*this.buffMult('haste','speedMult')*statSpd*condSpd/Math.max(1,mag);
      if(!p.atk){p.angle=Math.atan2(dy,dx);if(Math.abs(dx)>.1)p.face=Math.sign(dx);}
      this.slide(p,dx*vel,dy*vel);
      p.step+=dt*11;this.walkTimer-=dt;
      if(this.walkTimer<=0){this.sound('move');this.walkTimer=.285;}
    }else p.step=0;
    this.slide(p,p.kx*dt,p.ky*dt);p.kx*=Math.exp(-10*dt);p.ky*=Math.exp(-10*dt);
    this.near=this.boxes.find(b=>!b.opened&&(!b.hidden||b.revealed)&&dist(p,b)<=57&&this.clear(p,b))||null;
    this.target=null;let nearest=95;
    for(let e of this.enemies)if(e.hp>0){
      let d=dist(p,e);
      if(d<nearest&&this.clear(p,e)){nearest=d;this.target=e;}
    }
    for(let b of this.supply)if(!b.used&&dist(p,b)<29){
      this.sound('bag');b.used=true;
      const got=this.giveItem(b.item||'bandage',1,p,false);
      this.word(p,'+'+(got||'1 bandage'),'#fcf2cf',1,57);
      this.scatter(b,9,['#e9ead2','#a0f492'],44,12);
    }
    if(this.doorCooldown>0)this.doorCooldown=Math.max(0,this.doorCooldown-dt);
    this.nearDoor=Boolean(this.door)&&this.doorCooldown<=0&&dist(p,this.door)<=this.doorRange();
    this.nearSightDoor=(this.sightDoors||[]).find(d=>!d.opened&&this.doorDist(p,d)<=46)||null;
    if(input.use){
      if(this.tryReviveInteract()){
        // revived / started field revive on a downed companion
      }else if(this.tryInteract5e()){
        // handled sight-blocking door or trap disarm
      }else if(this.nearDoor&&!(this.near&&!this.target)&&!this.nearAnomaly){
        this.doorRequest=this.tryEnterDoor();
      }else if(!this.loot()&&!this.nearDoor)this.note('Move closer to a chest, door, or trap',1.2);
      else if(!this.near)this.loot();
    }
    if(input.special&&!stunned)this.useSpecialAttack(input.special);
    if(input.heal)this.useItem('bandage');
    if(input.item)this.useItem(input.item);
    if(input.tap)p.buffer=.147;else p.buffer-=dt;
    if((input.attack||p.buffer>0)&&p.cd<=0){
      this.swing(input.angle);p.buffer=0;
    }
    if(p.atk>.047&&p.atk<.228)this.slash();
  }

  enemy(e,dt){
    if(this.isInsideClosedRoom(e))return;
    if(e.isBoss)return this.bossAI(e,dt);
    if(e.healer)return this.menderAI(e,dt);
    let p=this.p;
    const focus=this.foeTargetFor(e);
    if(focus!==p)p=focus;
    let d=dist(e,p),a=aim(e,p),los=d<320&&this.clear(e,p,4);
    const ranged=e.style==='ranged',swarm=e.style==='swarm',heavy=e.type==='tough'||e.type==='bone'||e.type==='ooze';
    e.cd-=dt;e.atk-=dt;e.flash-=dt;e.stun-=dt;e.slow=Math.max(0,(e.slow||0)-dt);e.visible-=dt;e.dodgeCd=Math.max(0,(e.dodgeCd||0)-dt);
    e.moving=false;
    this.slide(e,e.kx*dt,e.ky*dt);e.kx*=Math.exp(-9*dt);e.ky*=Math.exp(-9*dt);
    if(e.stun>0&&!(heavy&&e.wind>0))return;
    // Sneaky mob: stays hidden until spotted by Perception or close ambush
    if(e.sneaky&&!e.revealed){
      const othersLeft=this.goalEnemies().some(o=>o!==e&&o.hp>0);
      if(d<58||!othersLeft){e.revealed=true;e.wake=d<58;this.word(e,d<58?'Ambush!':'Lurker Revealed!','#ff6b6b',1.2,52);this.sound('warn');}
      else return;
    }
    if(this.active&&los&&d<e.aggro&&this.t>1.85)e.wake=true;
    if(!los||d>320)e.wake=false;
    if(e.isNamed&&!e.namedSpoke&&e.wake&&d<260){
      e.namedSpoke=true;
      if(typeof AI!=='undefined'&&AI.showNamedMob)AI.showNamedMob(this.level,e);
    }
    if(e.wind>0){
      e.wind-=dt;
      if(e.wind<=0){
        e.atk=.28;e.cd=e.reload/(this.diff.aiAggro>1.1?1.12:1);
        if(ranged){
          let x=e.x+Math.cos(e.angle)*15,y=e.y+Math.sin(e.angle)*15;
          this.bolts.push({x,y,vx:Math.cos(e.angle)*150,vy:Math.sin(e.angle)*150,life:2.17,friendly:false,power:e.power||2,attacker:e});
          this.sound('throw');
        }else{
          this.displace(e,e.angle,swarm?18:10);d=dist(e,p);
          const before=aim(e,p);
          if(d<(swarm?47:55)&&this.clear(e,p)&&Math.abs(turn(e.angle,before))<1.68)this.hitFoeTarget(e,p,e.power,e.angle,false);
          else this.sound('swing');
        }
      }return;
    }
    if(e.atk>.1)return;
    const slowMult=e.slow>0?0.55:1;
    // Telegraphed swing dodge for cunning/tactical mobs
    if(e.wake&&e.tactics&&e.tactics!=='mindless'&&p.atk>.15&&d<86&&e.dodgeCd<=0){
      const chance=(this.diff.dodgeChance||.2)*(e.tactics==='tactical'?1.15:.75);
      e.dodgeCd=3.6;
      if(Math.random()<chance){
        const side=a+(Math.random()<.5?1.35:-1.35);
        this.displace(e,side,28);
        this.word(e,'Sidestep!','#ffd166',.7,42);
        return;
      }
    }
    if(e.wake){
      e.angle=a;if(Math.abs(Math.cos(a))>.1)e.face=Math.cos(a)<0?-1:1;
      if(d<e.range&&e.cd<=0){
        e.wind=e.cast;e.visible=1.7;this.sound(swarm?'rat':'warn');return;
      }
      let speed=0,dir=a;
      if(e.tactics==='tactical'||e.tactics==='cunning'){
        const lowHp=e.hp<=e.max*0.35;
        const ally=lowHp?this.enemies.find(o=>o!==e&&o.hp>o.max*0.5&&dist(e,o)<220):null;
        if(lowHp&&ally&&d<140){
          // Wounded tactical retreat toward healthy ally
          dir=aim(e,ally);speed=e.spd*0.85*slowMult;
        }else if(ranged){
          // Ranged kiting & perpendicular strafing
          if(d<e.range*0.62){dir=a+Math.PI+(e.flankSlot>0?0.35:-0.35);speed=e.spd*0.78*slowMult;}
          else if(d>e.range*0.95){dir=a;speed=e.spd*slowMult;}
          else{dir=a+(Math.sin(this.t*1.7+e.seed)>0?Math.PI/2:-Math.PI/2);speed=e.spd*0.58*slowMult;}
        }else{
          // Flanking & surround spacing behind/beside Kaldreth's facing
          const flankAng=p.angle+Math.PI+e.flankSlot*0.78;
          const fx=p.x+Math.cos(flankAng)*Math.max(36,e.range*0.72);
          const fy=p.y+Math.sin(flankAng)*Math.max(36,e.range*0.72);
          if(d>e.range*0.72){dir=aim(e,{x:fx,y:fy});speed=e.spd*slowMult;}
          else if(d<(swarm?24:30)){dir=a+Math.PI;speed=e.spd*0.55*slowMult;}
        }
      }else{
        if(d>e.range*.75)speed=e.spd*slowMult;
        else if(ranged&&d<96)speed=-31*slowMult;
        else if(d<(swarm?24:30))speed=-e.spd*.6*slowMult;
        if(speed)dir=a+(swarm?.16*Math.sin(this.t*6+e.seed):0);
      }
      if(speed){
        this.displace(e,dir,dt*speed);e.moving=true;
      }
    }else{
      let to={x:e.homeX+Math.cos(this.t*.72+e.seed)*22,y:e.homeY+Math.sin(this.t*.87+e.seed)*12};
      if(dist(e,to)>7){let dir=aim(e,to);this.displace(e,dir,Math.min(21,dist(e,to)*.65)*dt*slowMult);e.moving=true;e.face=Math.cos(dir)<0?-1:1;}
    }
    if(e.moving)e.step+=dt*(swarm?13:7);
    if(dist(p,e)<22)this.displace(e,a,-Math.min(94*dt,23-dist(p,e)));
    for(let other of this.enemies)if(other!==e&&other.hp>0&&dist(e,other)<35)this.displace(e,aim(e,other),-36*dt);
  }

  applyLevelVictoryRewards(){
    if(this.levelRewardsApplied)return;
    this.levelRewardsApplied=true;
    const c=this.campaign;
    const lvl=this.level;
    this.awardXp(lvl.clearBonusXp||50,this.p);
    c.coins=this.p.gold;
    c.cloth=this.p.cloth;
    c.totalKills=(c.totalKills||0)+this.p.kills;
    c.totalLooted=(c.totalLooted||0)+this.p.looted;
    c.totalTime=Math.round(((c.totalTime||0)+this.t)*100)/100;
    if(!c.completedLevels.includes(lvl.id))c.completedLevels.push(lvl.id);
    this.saveCompVitals();

    const m=Levels.getManifest();
    const totalLevels=(m&&m.levels&&m.levels.length)||4;
    if(lvl.order>=c.unlockedLevels&&c.unlockedLevels<totalLevels){
      c.unlockedLevels=Math.min(totalLevels,lvl.order+1);
    }
    if(lvl.recruitsCompanion&&!c.recruitedCompanions.includes(lvl.recruitsCompanion)){
      c.recruitedCompanions.push(lvl.recruitsCompanion);
      this.newlyRecruited=Levels.getCompanionDef(lvl.recruitsCompanion);
      if(c.activeCompanions.length<c.maxCompanionSlots){
        c.activeCompanions.push(lvl.recruitsCompanion);
      }
    }
    if(lvl.tavern){
      if(!c.unlockedTaverns.some((t)=>t.id===lvl.tavern.id)){
        c.unlockedTaverns.push(lvl.tavern);
        this.newlyUnlockedTavern=lvl.tavern;
      }
      c.latestTavern=lvl.tavern;
    }
    Levels.saveLocalCampaign(c,null);
  }

  update(dt,input={}){
    this.t+=dt;this.shake=Math.max(0,this.shake-dt*25);this.heat=Math.max(0,this.heat-dt);this.flare=Math.max(0,this.flare-dt);
    for(let s of this.particles){s.x+=s.vx*dt;s.y+=s.vy*dt;s.vy+=165*dt;s.life-=dt;}
    this.particles=this.particles.filter(s=>s.life>0);
    for(let v of this.words){v.y-=dt*23;v.life-=dt;}this.words=this.words.filter(v=>v.life>0);
    for(let w of this.waves){w.life-=dt;w.r=w.maxR*(1-w.life/w.max);}this.waves=this.waves.filter(w=>w.life>0);
    this.stoneWard=Math.max(0,(this.stoneWard||0)-dt);
    if(this.ending){
      this.ending-=dt;if(this.ending<=0)this.ready=true;
      return;
    }
    if(input.dx||input.dy||input.use||input.attack||input.tap)this.active=true;
    for(const k of Object.keys(this.buffs)){
      if(this.buffs[k]>0){this.buffs[k]=Math.max(0,this.buffs[k]-dt);if(k==='ward'&&this.buffs[k]===0)this.p.shield=0;}
    }
    this.player(dt,input);
    const p=this.p;
    for(let comp of this.companions){this.updateCompanion(comp,dt);if(!this.p.downed)this.companionHealAI(comp,dt);}
    if(this.secUnit)this.updateSecUnit(dt);
    this.updatePartyVitals(dt);
    this.updatePlayerDowned(dt);
    this.updateConditions(dt);
    this.updateTrapsAndDoors(dt);
    this.updateMap1Progression(dt,input);
    for(let e of this.enemies)if(e.hp>0||(e.kind==='rat_king'&&e.rkMode==='death'))this.enemy(e,dt);
    this.updateRift(dt);
    this.updateHazards(dt);
    for(let f of this.bolts){
      f.x+=f.vx*dt;f.y+=f.vy*dt;f.life-=dt;
      if(this.blocked(f.x,f.y,2)){f.life=0;}
      else if(f.friendly){
        for(let e of this.enemies){
          if(e.hp>0&&dist(f,e)<22){
            this.hurtEnemy(e,f.damage||1,Math.atan2(f.vy,f.vx),95,0,f.slow||0);
            f.life=0;break;
          }
        }
}else if(this.boltHitsCompanion(f)){
        f.life=0;
      }else if(dist(f,p)<21){
        this.damage(f.power||2,Math.atan2(f.vy,f.vx),false,f.attacker||null);f.life=0;
      }
      if(f.life<=0){
        const cols=f.friendly?[f.color||'#72f3ff','#ffffff']:['#fc8134','#fdda57','#fd4938'];
        this.scatter(f,12,cols,90,20);
      }
    }
    this.bolts=this.bolts.filter(f=>f.life>0);
    const reqChests=this.requiredChestCount(),reqLooted=this.requiredLooted();
    const totalGoal=this.goalEnemyCount()+reqChests;
    if(p.hp&&this.goalKills()===this.goalEnemyCount()&&reqLooted>=reqChests){
      this.finish='won';this.ending=1.15;this.applyLevelVictoryRewards();
    }else if(!this.hinted&&reqLooted+this.goalKills()>=Math.max(3,totalGoal-3)){
      this.note('Check the map for what’s left',2.5);this.hinted=true;
    }
  }


  pushRoll(res){
    if(!res)return;
    this.rollEvents.push({text:res.text,ok:res.ok,nat20:res.nat20,nat1:res.nat1,t:this.t});
    if(this.rollEvents.length>6)this.rollEvents.shift();
  }

  refreshStats(){
    if(typeof RPG5E==='undefined')return;
    RPG5E.ensureRpg(this.campaign);
    this.stats=RPG5E.getStats(this.campaign);
    const upgrades=this.campaign.upgrades||{};
    const prevMax=this.p.maxHp;
    this.p.maxHp=12+(upgrades.planar_ward||0)*2+(this.stats.maxHpBonus||0);
    if(this.p.maxHp>prevMax)this.p.hp=Math.min(this.p.maxHp,this.p.hp+(this.p.maxHp-prevMax));
    this.p.damage=1+(upgrades.whetstone||0)+(this.stats.dmgBonus||0);
  }

  initRpgFeatures(levelData){
    if(typeof RPG5E==='undefined')return;
    const order=levelData.order||1;
    // 1) Designate one Named Story Mob per map (prefer a non-boss, non-temporary enemy)
    let named=this.enemies.find(e=>e.isNamed&&!e.isBoss);
    if(!named){
      const cands=this.enemies.filter(e=>!e.isBoss&&!e.temporary&&!e.healer);
      if(cands.length){
        named=cands[Math.floor(cands.length/2)];
        const nd=RPG5E.getNamedMobDef(order);
        named.isNamed=true;named.name=nd.name;named.namedRole=nd.role;named.storyTag=nd.storyTag;
        named.tactics='tactical';
        named.hp=Math.max(named.hp+2,Math.round(named.hp*1.35));named.max=named.hp;
        named.worth+=2;named.xp+=15;
      }
    }
    if(named&&typeof AI!=='undefined'&&AI.prefetchNamedMob)AI.prefetchNamedMob(levelData,named);

    // 2) Sneaky ambusher mob (1 per map with >=5 non-boss mobs, if none declared)
    if(!this.enemies.some(e=>e.sneaky)){
      const sCand=this.enemies.find(e=>!e.isBoss&&!e.isNamed&&!e.temporary&&dist(e,this.p)>180);
      if(sCand&&this.enemies.length>=5){sCand.sneaky=true;sCand.revealed=false;sCand.sneakyChecked=false;}
    }
    for(const e of this.enemies){
      if(e.sneaky&&typeof AI!=='undefined'&&AI.prefetchPerceptionClue)AI.prefetchPerceptionClue(levelData,'sneaky',e.name);
    }

    // 3) Trapped & hidden chests (deterministic defaults if not declared in JSON)
    if(this.boxes.length>=2&&!this.boxes.some(b=>b.trapped)){
      const tc=this.boxes[this.boxes.length-1];
      tc.trapped=true;tc.trapDc=12+Math.floor(order/6);
    }
    if(order>=2&&this.boxes.length>=4&&!this.boxes.some(b=>b.hidden)){
      const hc=this.boxes[Math.floor(this.boxes.length/2)];
      if(!hc.trapped){hc.hidden=true;hc.optional=true;hc.revealed=false;hc.hideDc=12+Math.floor(order/6);}
    }

    // 4) Area traps (declarative or deterministic safe placement near mid-map chests)
    if(Array.isArray(levelData.traps)&&levelData.traps.length){
      this.traps=levelData.traps.map((tr,i)=>({
        id:i,x:tr.x,y:tr.y,kind:tr.kind||'dart',dc:tr.dc||12,
        spotted:false,checked:false,disarmed:false,triggered:false
      }));
    }else if(this.boxes.length>=1){
      const kinds=['dart','poison_gas','spike'];
      const b0=this.boxes[0];
      const tx=Math.round((this.p.x*0.35+b0.x*0.65));
      const ty=Math.round((this.p.y*0.35+b0.y*0.65));
      if(!this.blocked(tx,ty,16)&&dist({x:tx,y:ty},this.p)>90){
        this.traps.push({id:0,x:tx,y:ty,kind:kinds[order%kinds.length],dc:12+Math.floor(order/6),spotted:false,checked:false,disarmed:false,triggered:false});
      }
    }

    // 5) Real walled-off sight-blocking doors (strictly data-driven from levelData.sightDoors)
    if(Array.isArray(levelData.sightDoors)&&levelData.sightDoors.length){
      this.sightDoors=levelData.sightDoors.map((sd,i)=>({
        id:String(sd.id??('door-'+i)),
        name:sd.name||'Heavy Door',
        x:sd.x,y:sd.y,w:sd.w||40,h:sd.h||48,
        cx:sd.x+(sd.w||40)/2,cy:sd.y+(sd.h||48)/2,
        orientation:sd.orientation==='horizontal'?'horizontal':'vertical',
        room:sd.room?{x:sd.room.x,y:sd.room.y,w:sd.room.w,h:sd.room.h}:null,
        opened:false,shroudAlpha:1,clueChecked:false,clueShown:false,
        clueTarget:sd.clueTarget||'the chamber beyond',dc:sd.dc||11
      }));
    }else{
      this.sightDoors=[];
    }
    for(const sd of this.sightDoors){
      if(typeof AI!=='undefined'&&AI.prefetchPerceptionClue)AI.prefetchPerceptionClue(levelData,'door',sd.clueTarget);
    }
  }

  isShrouded(x,y){
    for(let i=0;i<this.sightDoors.length;i++){
      const sd=this.sightDoors[i];
      if(!sd.opened&&sd.room&&x>=sd.room.x&&x<=sd.room.x+sd.room.w&&y>=sd.room.y&&y<=sd.room.y+sd.room.h)return true;
    }
    return false;
  }

  isInsideClosedRoom(u){
    return Boolean(u&&this.isShrouded(u.x,u.y));
  }

  syncSecUnit(){
    const hasCog=(this.campaign.activeCompanions||[]).includes('cog');
    if(!hasCog){this.secUnit=null;return;}
    const cog=this.companions.find(c=>c.id==='cog');
    const anchor=cog||this.p;
    if(!this.secUnit){
      this.secUnit={
        isSec:true,
        x:anchor.x+24,y:anchor.y+12,r:10,angle:0,face:1,step:0,moving:false,
        rendCd:0.5,deflectCd:0,fx:0,rendFx:0,rendAngle:0
      };
    }
  }

  // mod26: SecUnit steers toward a goal on its own, sliding along walls and closed doors and
  // sidestepping when the direct line is blocked (never clips through solids or sight doors).
  secSteer(su,goal,speed,dt){
    const dg=dist(su,goal);
    if(dg<3)return;
    const step=Math.min(dg,speed*dt);
    let dir=aim(su,goal);
    const probe=Math.max(step,12);
    if(this.blocked(su.x+Math.cos(dir)*probe,su.y+Math.sin(dir)*probe,su.r)||!this.clear(su,goal,su.r)){
      let best=null,bestScore=Infinity;
      for(const off of [.55,-.55,1.05,-1.05,1.57,-1.57,2.1,-2.1,2.6,-2.6]){
        const a2=dir+off,tx=su.x+Math.cos(a2)*probe,ty=su.y+Math.sin(a2)*probe;
        if(this.blocked(tx,ty,su.r))continue;
        const score=Math.hypot(goal.x-tx,goal.y-ty)+Math.abs(off)*6;
        if(score<bestScore){bestScore=score;best=a2;}
      }
      if(best===null)return;
      dir=best;
    }
    this.displace(su,dir,step);
    su.angle=dir;if(Math.abs(Math.cos(dir))>.1)su.face=Math.cos(dir)<0?-1:1;
    su.moving=true;su.step+=dt*10;
  }

  updateSecUnit(dt){
    const su=this.secUnit;if(!su)return;
    if(su.offline){su.moving=false;return;}
    const p=this.p;
    const cog=this.companions.find(c=>c.id==='cog')||null;
    su.rendCd=Math.max(0,su.rendCd-dt);
    su.deflectCd=Math.max(0,su.deflectCd-dt);
    su.fx=Math.max(0,su.fx-dt);
    su.rendFx=Math.max(0,su.rendFx-dt);
    su.moving=false;

    const hasJolt=typeof RPG5E!=='undefined'&&RPG5E.hasCompanionAbility(this.campaign,'cog','arcane_jolt');
    const hasGenius=typeof RPG5E!=='undefined'&&RPG5E.hasCompanionAbility(this.campaign,'cog','flash_of_genius');
    const visible=(e)=>e.hp>0&&!(e.sneaky&&!e.revealed)&&!this.isShrouded(e.x,e.y);
    // Allies SecUnit protects: Kaldreth plus active companions (Cog included, but never as an anchor).
    const allies=[p,...this.companions.filter(c=>!c.downed)];
    const fighting=this.inCombat()||this.enemies.some(e=>visible(e)&&(dist(e,p)<300||dist(e,su)<260));

    // Loose leash to the PARTY (Kaldreth), not to Cog: lets SecUnit roam the fight freely.
    const leash=fighting?400:300;
    if(dist(su,p)>leash){this.secSteer(su,p,230,dt);return;}

    // 1) Deflect Attack: intercept threats against Kaldreth or a nearby ally SecUnit can reach.
    if(su.deflectCd<=0){
      const threatBolt=this.bolts.find(b=>!b.friendly&&dist(b,p)<64&&dist(su,b)<170);
      if(threatBolt){
        const ip={x:p.x+(threatBolt.x-p.x)*0.55,y:p.y+(threatBolt.y-p.y)*0.55};
        if(dist(su,threatBolt)>46&&dist(su,ip)>30){this.secSteer(su,ip,260,dt);}
        if(dist(su,threatBolt)<=60||dist(su,p)<=48){
          threatBolt.life=0;
          su.deflectCd=hasGenius?2.6:3.8;su.fx=.45;
          this.sound('ward');
          this.word(su,'SecUnit Deflect!','#5ce1e6',1.15,48);
          this.waves.push({x:su.x,y:su.y-8,r:8,maxR:44,life:.24,max:.24,color:'#5ce1e6'});
          this.scatter(su,12,['#5ce1e6','#ffffff','#72f3ff'],85,18);
          return;
        }
      }
      // Deflect imminent melee windup against Kaldreth or an adjacent ally (within 5 ft of SecUnit)
      const threatMob=this.enemies.find(e=>visible(e)&&!e.isBoss&&e.wind>0&&e.wind<.22&&allies.some(a=>dist(e,a)<70&&dist(su,a)<60)&&dist(su,e)<90);
      if(threatMob){
        threatMob.wind=0;threatMob.cd=threatMob.reload*0.85;threatMob.stun=Math.max(threatMob.stun,.35);
        su.deflectCd=hasGenius?2.6:3.8;su.fx=.45;
        this.sound('ward');
        this.word(su,'Deflect Attack!','#5ce1e6',1.15,48);
        this.waves.push({x:threatMob.x,y:threatMob.y-10,r:8,maxR:48,life:.26,max:.26,color:'#5ce1e6'});
        return;
      }
    }

    if(fighting){
      // 2) Body-block: if an enemy is closing on a wounded / squishy ally, stand between them.
      let guard=null,gScore=Infinity;
      for(const a of allies){
        const maxHp=a.maxHp||a.max||1;
        const frail=(a.hp<maxHp*.6?0.6:1)*(a!==p&&a.def&&(a.def.role==='support'||a.def.role==='fixer'||a.def.role==='ranged')?.85:1);
        for(const e of this.enemies){
          if(!visible(e))continue;
          const d=dist(e,a);
          if(d<130&&d*frail<gScore&&dist(e,su)<420){gScore=d*frail;guard={ally:a,enemy:e};}
        }
      }
      // 3) Otherwise pick the enemy most threatening to the party (independent of Cog's position).
      let target=null,best=Infinity;
      for(const e of this.enemies){
        if(!visible(e))continue;
        let threat=Infinity;for(const a of allies)threat=Math.min(threat,dist(e,a));
        if(threat>420&&dist(e,su)>300)continue;
        const score=threat*.6+dist(su,e)*.4;
        if(score<best){best=score;target=e;}
      }
      if(guard&&guard.enemy!==target&&dist(su,guard.ally)>40&&dist(guard.enemy,guard.ally)<90){
        const gx=guard.ally.x+(guard.enemy.x-guard.ally.x)*.5,gy=guard.ally.y+(guard.enemy.y-guard.ally.y)*.5;
        this.secSteer(su,{x:gx,y:gy},200,dt);
        target=guard.enemy;
        if(dist(su,target)>36)return;
      }
      if(target){
        const dtgt=dist(su,target);
        const dir=aim(su,target);
        if(dtgt>34){
          this.secSteer(su,target,190,dt);
        }else{
          su.angle=dir;if(Math.abs(Math.cos(dir))>.1)su.face=Math.cos(dir)<0?-1:1;
          if(su.rendCd<=0){
            const rendDmg=this.dmgMult(2+Math.floor((p.partyLevel||1)/4)+(hasJolt?2:0));
            su.rendCd=2.1;su.rendFx=.34;su.rendAngle=dir;
            this.hurtEnemy(target,rendDmg,dir,135,hasJolt?.45:0);
            if(hasJolt)this.arcaneJoltHeal();
            this.word(target,hasJolt?'Arcane Force Rend!':'Force Rend!','#5ce1e6',.95,52);
            this.scatter(target,12,['#5ce1e6','#72f3ff','#ffffff'],95,20);
          }
        }
      }else{
        // Combat lull: prowl a forward guard spot ahead of Kaldreth, not beside Cog.
        const fa=p.angle||0;
        this.secSteer(su,{x:p.x+Math.cos(fa)*64,y:p.y+Math.sin(fa)*54},120,dt);
      }
    }else{
      // Out of combat: take point ahead of Kaldreth on the flank opposite Cog.
      const fa=p.angle||0;
      let side=1;
      if(cog){const lat=(cog.x-p.x)*Math.cos(fa+Math.PI/2)+(cog.y-p.y)*Math.sin(fa+Math.PI/2);side=lat>0?-1:1;}
      // Try point ahead, then the other flank, then side / rear guard spots; take the first open one.
      const at=(fwd,lat)=>({x:p.x+Math.cos(fa)*fwd+Math.cos(fa+Math.PI/2)*lat,y:p.y+Math.sin(fa)*fwd*.86+Math.sin(fa+Math.PI/2)*lat*.88});
      const cands=[at(72,side*34),at(72,-side*34),at(30,side*64),at(30,-side*64),at(-50,side*56),at(-50,-side*56),at(44,0)];
      let goal=cands.find(c=>!this.blocked(c.x,c.y,su.r)&&this.clear(p,c,su.r))||cands.find(c=>!this.blocked(c.x,c.y,su.r))||{x:p.x,y:p.y};
      if(dist(su,goal)>12)this.secSteer(su,goal,dist(su,p)>150?190:135,dt);
    }

    // Soft separation so SecUnit never stacks on top of Cog or Kaldreth.
    for(const o of [cog,p]){
      if(!o)continue;
      const d=dist(su,o);
      if(d<18&&d>.1)this.displace(su,aim(o,su),Math.min(60*dt,18-d));
    }
  }

  useSpecialAttack(attackId){
    if(typeof RPG5E==='undefined')return false;
    const p=this.p;
    const def=RPG5E.getAttackDef(attackId);
    if(!def||p.partyLevel<def.level)return false;
    if((p.specialCds[attackId]||0)>0)return false;
    const cd=def.cd*((this.stats&&this.stats.cdMult)||1);
    p.specialCds[attackId]=cd;
    p.atk=.28;p.hit=new Set();p.attackAngle=this.target?aim(p,this.target):p.angle;p.angle=p.attackAngle;
    p.face=Math.cos(p.angle)<0?-1:1;
    const baseDmg=this.dmgMult(p.damage);
    const stag=(this.stats&&this.stats.staggerMult)||1;

    if(attackId==='cleave'){
      this.sound('swing');this.shake=3;
      this.waves.push({x:p.x,y:p.y-10,r:14,maxR:96,life:.32,max:.32,color:def.color});
      this.word(p,'Sweeping Cleave!',def.color,1.0,62);
      for(const e of this.enemies)if(e.hp>0&&dist(p,e)<=96&&this.clear(p,e))this.hurtEnemy(e,baseDmg+1,aim(p,e),165*stag);
    }else if(attackId==='lunge'){
      this.sound('swing');this.shake=2.5;
      const dir=p.attackAngle;
      for(let s=0;s<6;s++)this.displace(p,dir,15);
      this.scatter(p,14,[def.color,'#ffffff'],100,20);
      this.word(p,'Lunging Thrust!',def.color,1.0,62);
      for(const e of this.enemies)if(e.hp>0&&dist(p,e)<=88&&this.clear(p,e))this.hurtEnemy(e,baseDmg+2,dir,145*stag);
    }else if(attackId==='trip'){
      this.sound('tremor');this.shake=3.5;
      this.waves.push({x:p.x,y:p.y-6,r:12,maxR:86,life:.3,max:.3,color:def.color});
      this.word(p,'Trip Strike!',def.color,1.0,62);
      for(const e of this.enemies)if(e.hp>0&&dist(p,e)<=86&&this.clear(p,e))this.hurtEnemy(e,baseDmg+1,aim(p,e),130*stag,1.6,2.2);
    }else if(attackId==='riposte'){
      p.riposte=1.8;
      this.sound('ward');
      this.word(p,'Riposte Guard!',def.color,1.1,64);
      this.scatter(p,12,[def.color,'#ffffff'],70,22);
    }else if(attackId==='pommel'){
      this.sound('hit');this.shake=4;
      this.word(p,'Concussive Pommel!',def.color,1.0,62);
      for(const e of this.enemies)if(e.hp>0&&dist(p,e)<=82&&this.clear(p,e)){
        if(e.wind>0){e.wind=0;e.cd=e.reload;}
        this.hurtEnemy(e,baseDmg+2,aim(p,e),180*stag,1.1);
      }
    }else if(attackId==='godblade_surge'){
      this.sound('heal');this.shake=5;this.flare=.6;
      this.waves.push({x:p.x,y:p.y-12,r:16,maxR:138,life:.42,max:.42,color:def.color});
      this.scatter(p,28,[def.color,'#72f3ff','#ffffff'],130,24);
      this.word(p,'GODBLADE SURGE!',def.color,1.4,70);
      this.cleanseConditions(['poisoned','stunned','frightened','slowed','burning']);
      p.hp=Math.min(p.maxHp,p.hp+4);
      for(const c of this.companions){
        if(dist(p,c)>138)continue;
        if(c.downed)this.reviveCompanion(c,Math.max(1,Math.round(c.maxHp*.3)),'Godblade Surge');
        else this.healCompanion(c,3,'Godblade Surge');
      }
      if(this.secUnit&&dist(p,this.secUnit)<=138){if(this.secUnit.offline&&!this.secLockedInCombat(this.secUnit))this.reviveCompanion(this.secUnit,Math.round(this.secUnit.maxHp*.3),'Godblade Surge');else this.healCompanion(this.secUnit,3,'Godblade Surge');}
      for(const e of this.enemies)if(e.hp>0&&dist(p,e)<=138&&this.clear(p,e))this.hurtEnemy(e,baseDmg+3,aim(p,e),190*stag,1.3,1.8);
    }
    return true;
  }

  applyCondition(condId,dcOverride,saveOverride){
    if(typeof RPG5E==='undefined')return;
    const def=RPG5E.CONDITIONS[condId];
    if(!def)return;
    const save=saveOverride||def.save;
    const dc=dcOverride||def.dc;
    const roll=RPG5E.rollCheck(this.campaign,save,dc,save+' Save');
    this.pushRoll(roll);
    if(roll.ok){
      this.word(this.p,'Saved vs '+def.label,'#96ffa5',1.0,76);
      return;
    }
    this.p.conditions[condId]=Math.max(this.p.conditions[condId]||0,def.dur);
    if(def.tickEvery>0)this.p.condTicks[condId]=def.tickEvery;
    this.word(this.p,def.label+'!',def.color,1.15,78);
    this.scatter(this.p,10,[def.color,'#ffffff'],65,22);
  }

  cleanseConditions(list){
    const c=this.p.conditions;if(!c)return;
    let cleared=false;
    for(const k of list){if(c[k]>0){c[k]=0;cleared=true;}}
    if(cleared)this.word(this.p,'Cleansed!','#96ffa5',.95,74);
  }

  updateConditions(dt){
    if(typeof RPG5E==='undefined'||!this.p.conditions)return;
    const p=this.p;
    for(const [k,rem] of Object.entries(p.conditions)){
      if(rem<=0)continue;
      p.conditions[k]=Math.max(0,rem-dt);
      const def=RPG5E.CONDITIONS[k];
      if(def&&def.tickEvery>0){
        p.condTicks[k]=(p.condTicks[k]||def.tickEvery)-dt;
        if(p.condTicks[k]<=0&&p.hp>1){
          p.condTicks[k]=def.tickEvery;
          p.hp=Math.max(1,p.hp-1);
          this.word(p,'-½h ('+def.label+')',def.color,.9,68);
          this.scatter(p,6,[def.color],50,20);
        }
      }
    }
  }

  triggerTrapEffect(src,label,dc,saveKind,condId,dmg){
    if(typeof Telemetry!=='undefined')Telemetry.crumb('trap',label,{dc,save:saveKind,cond:condId});
    if(typeof RPG5E==='undefined')return;
    const roll=RPG5E.rollCheck(this.campaign,saveKind,dc,saveKind+' Save');
    this.pushRoll(roll);
    this.sound('tremor');
    this.scatter(src,16,['#ff8a3d','#ffe066','#ff4d4d'],95,18);
    if(roll.ok){
      this.word(this.p,label+' Dodged!','#96ffa5',1.2,74);
    }else{
      this.word(src,label+'!','#ff6b6b',1.2,52);
      this.damage(Math.max(1,Math.round(dmg*(this.diff.dmgMult||1))),aim(src,this.p));
      if(condId)this.applyCondition(condId,dc);
    }
    this.aoeCompanions(src.x,src.y,64,Math.max(1,Math.round(dmg*(this.diff.dmgMult||1))));
  }

  updateTrapsAndDoors(dt){
    if(typeof RPG5E==='undefined'||!this.active)return;
    const p=this.p;
    // 1) Passive Perception vs floor traps
    for(const tr of this.traps){
      if(tr.disarmed||tr.triggered)continue;
      const d=dist(p,tr);
      if(!tr.checked&&d<96){
        tr.checked=true;
        const roll=RPG5E.rollCheck(this.campaign,'perception',tr.dc,'Perception');
        this.pushRoll(roll);
        if(roll.ok){
          tr.spotted=true;
          this.word(tr,'Trap Spotted! [E]','#ffe066',1.5,42);
          this.note('Trap spotted! Press E nearby to Disable Trap.',2.2);
        }
      }
      if(d<22&&!tr.disarmed&&!tr.triggered){
        tr.triggered=true;tr.spotted=true;
        const cond=tr.kind==='poison_gas'?'poisoned':(tr.kind==='spike'?'slowed':null);
        const save=tr.kind==='poison_gas'?'CON':'DEX';
        this.triggerTrapEffect(tr,tr.kind==='poison_gas'?'Poison Gas Trap':'Floor Trap',tr.dc,save,cond,2);
      }
    }
    // 2) Passive Perception vs trapped & hidden chests
    for(const b of this.boxes){
      if(b.opened)continue;
      const d=dist(p,b);
      if(this.isShrouded(b.x,b.y))continue;
      if(b.trapped&&!b.trapDisarmed&&!b.trapChecked&&d<92){
        b.trapChecked=true;
        const roll=RPG5E.rollCheck(this.campaign,'perception',b.trapDc||12,'Perception');
        this.pushRoll(roll);
        if(roll.ok){
          b.trapSpotted=true;
          this.word(b,'Trapped Chest! [E]','#ff9e57',1.5,52);
          this.note('Trapped chest spotted! Press E nearby to Disable Trap.',2.2);
        }
      }
      if(b.hidden&&!b.revealed&&d<40){
        b.revealed=true;
        this.word(b,'Hidden Stash Found!','#72f3ff',1.5,54);
        this.scatter(b,14,['#72f3ff','#ffe179'],80,18);
      }else if(b.hidden&&!b.revealed&&!b.hiddenChecked&&d<105){
        b.hiddenChecked=true;
        const roll=RPG5E.rollCheck(this.campaign,'perception',b.hideDc||12,'Perception');
        this.pushRoll(roll);
        if(roll.ok){
          b.revealed=true;
          this.word(b,'Hidden Stash Found!','#72f3ff',1.5,54);
          this.scatter(b,14,['#72f3ff','#ffe179'],80,18);
        }
      }
    }
    // 3) Passive Perception vs sneaky mobs -> reveals + AI smell/hearing clue!
    for(const e of this.enemies){
      if(e.hp<=0||!e.sneaky||e.revealed||e.sneakyChecked)continue;
      if(dist(p,e)<112&&this.clear(p,e,4)){
        e.sneakyChecked=true;
        const roll=RPG5E.rollCheck(this.campaign,'perception',12,'Perception');
        this.pushRoll(roll);
        if(roll.ok){
          e.revealed=true;
          this.word(e,'Spotted in Shadows!','#72f3ff',1.4,54);
          if(typeof AI!=='undefined'&&AI.showPerceptionClue)AI.showPerceptionClue(this.level,'sneaky',e.name);
        }
      }
    }
    // 4) Smoothly fade opened shrouds (~0.35s) & run Passive Perception at closed dungeon doors -> AI smell/hearing clue
    for(const sd of this.sightDoors){
      if(sd.opened){if(sd.shroudAlpha>0)sd.shroudAlpha=Math.max(0,sd.shroudAlpha-dt/0.35);continue;}
      if(sd.clueChecked)continue;
      if(this.doorDist(p,sd)<88){
        sd.clueChecked=true;
        const roll=RPG5E.rollCheck(this.campaign,'perception',sd.dc||11,'Perception');
        this.pushRoll(roll);
        if(roll.ok){
          sd.clueShown=true;
          this.word({x:sd.cx,y:sd.cy},'Sensed Beyond Door!','#74ec9a',1.4,56);
          if(typeof AI!=='undefined'&&AI.showPerceptionClue)AI.showPerceptionClue(this.level,'door',sd.clueTarget);
        }
      }
    }
  }

  tryInteract5e(){
    if(typeof RPG5E==='undefined')return false;
    const p=this.p;
    // Open nearby closed sight-blocking door
    const sd=this.sightDoors.find(d=>!d.opened&&this.doorDist(p,d)<=48);
    if(sd){
      sd.opened=true;
      this.sound('chest');
      this.word({x:sd.cx,y:sd.cy},(sd.name||'Door')+' Opened!','#ffe179',1.2,52);
      this.scatter({x:sd.cx,y:sd.cy},14,['#ffe179','#d9a066'],75,20);
      return true;
    }
    // Disable spotted floor trap
    const tr=this.traps.find(t=>t.spotted&&!t.disarmed&&!t.triggered&&dist(p,t)<=64);
    if(tr){
      const roll=RPG5E.rollCheck(this.campaign,'disableTrap',tr.dc,'Disable Trap');
      this.pushRoll(roll);
      if(roll.ok){
        tr.disarmed=true;
        this.sound('chest');
        this.awardXp(25,tr);
        this.word(tr,'Disarmed! +25 XP','#96ffa5',1.3,46);
      }else{
        tr.triggered=true;
        const cond=tr.kind==='poison_gas'?'poisoned':(tr.kind==='spike'?'slowed':null);
        this.triggerTrapEffect(tr,'Trap Sprung',tr.dc,tr.kind==='poison_gas'?'CON':'DEX',cond,2);
      }
      return true;
    }
    // Disable spotted trapped chest before looting
    const tb=this.boxes.find(b=>!b.opened&&b.trapped&&b.trapSpotted&&!b.trapDisarmed&&dist(p,b)<=62);
    if(tb){
      const roll=RPG5E.rollCheck(this.campaign,'disableTrap',tb.trapDc||12,'Disable Trap');
      this.pushRoll(roll);
      tb.trapDisarmed=true;
      if(roll.ok){
        this.sound('chest');
        this.awardXp(25,tb);
        this.word(tb,'Trap Disarmed! +25 XP','#96ffa5',1.3,54);
      }else{
        this.triggerTrapEffect(tb,'Trapped Chest',tb.trapDc||12,'DEX','poisoned',2);
      }
      return true;
    }
    return false;
  }


  /* ===================== mod17: companion HP, downed state, death saves, healing & revival ===================== */
  // Tuning (class-appropriate base HP + growth per Character Level). Difficulty scales companion HP inversely to foe damage.
  compHpCfg(){return {
    base:{dargath:[12,1.0],ocosc:[13,1.0],kaedryn:[9,.8],thorne:[10,.9],cog:[10,.9],'one-of-many':[11,.9],secunit:[11,1.0]},
    diffMult:{story:1.25,standard:1,planar:.85},
    bandageRevive:.5,fieldRevive:.2,abilityRevive:.3,mapAdvance:.4,
    deathSaveEvery:3.0,fieldCdCombat:12,fieldCdCalm:2,fieldChannel:1.5,reviveRange:58
  };}
  compName(u){return u&&u.isSec?'SecUnit':(u&&u.def?u.def.name:'Companion');}
  compShort(u){if(u.isSec)return 'SecUnit';const n=u.def.name;return n==='Thorne Thunderhoof'?'Thorne':n==='One of Many'?'Many':n==='Cog & SecUnit'?'Cog':n;}
  isDown(u){return Boolean(u&&(u.downed||u.offline));}
  companionMaxHp(id){
    const cfg=this.compHpCfg(),b=cfg.base[id]||[10,.9];
    const lv=this.p.partyLevel||Levels.getPartyLevel(this.campaign.xp||0)||1;
    const def=id==='secunit'?null:Levels.getCompanionDef(id);
    const rank=def&&this.campaign.upgrades?(this.campaign.upgrades[def.upgradeId]||0):0;
    const dm=cfg.diffMult[(this.diff&&this.diff.id)||'standard']||1;
    return Math.max(4,Math.round((b[0]+Math.floor((lv-1)*b[1])+rank)*dm));
  }
  // Vitals persist in campaign.compHp = {id:[hp, state]} (state 0 up, 1 downed, 2 stabilized, 3 critical). Missing = full HP.
  vitalsOf(id){const v=this.campaign.compHp;return v&&Array.isArray(v[id])?v[id]:null;}
  saveCompVitals(){
    const c=this.campaign;if(!c.compHp||typeof c.compHp!=='object')c.compHp={};
    for(const comp of this.companions)c.compHp[comp.id]=[Math.max(0,comp.hp|0),comp.critical?3:comp.stabilized?2:comp.downed?1:0];
    if(this.secUnit)c.compHp.secunit=[Math.max(0,this.secUnit.hp|0),this.secUnit.offline?1:0];
    this.vitalsDirty=false;
  }
  initCompHp(u,id){
    u.maxHp=this.companionMaxHp(id);
    const v=this.vitalsOf(id);
    u.hp=v?limit(Math.round(v[0]),0,u.maxHp):u.maxHp;
    const st=v?v[1]:0;
    if(u.isSec){u.offline=u.hp<=0;u.downed=false;}
    else{u.downed=u.hp<=0||st>0;if(u.downed)u.hp=0;u.stabilized=u.downed&&st===2;u.critical=u.downed&&st===3;}
    u.dsS=0;u.dsF=0;u.dsT=this.compHpCfg().deathSaveEvery;u.inv=0;u.temp=0;u.flash=0;u.hitTaken=false;
  }
  refreshCompMax(){
    const fix=(u,id)=>{const m=this.companionMaxHp(id);if(m!==u.maxHp){const wasFull=u.hp>=u.maxHp;u.maxHp=m;u.hp=wasFull?m:Math.min(u.hp,m);this.vitalsDirty=true;}};
    for(const comp of this.companions)fix(comp,comp.id);
    if(this.secUnit)fix(this.secUnit,'secunit');
  }
  initPartyVitals(fresh){
    if(!this.campaign.compHp||typeof this.campaign.compHp!=='object')this.campaign.compHp={};
    this.vitalsMap=(this.level&&this.level.id)||'';
    this.fieldCd=0;this.reviveChannel=null;this.compHealCd={};this.vitalsDirty=false;
    for(const comp of this.companions)this.initCompHp(comp,comp.id);
    if(this.secUnit)this.initCompHp(this.secUnit,'secunit');
    if(fresh)this.mapAdvanceRevive();
  }
  // New map: downed companions rise at partial HP; critically downed rise at low HP (never soft-locked).
  mapAdvanceRevive(){
    const cfg=this.compHpCfg();let any=false;
    for(const comp of this.companions){
      if(!comp.downed)continue;
      const frac=comp.critical?.25:cfg.mapAdvance;
      comp.hp=Math.max(1,Math.round(comp.maxHp*frac));comp.downed=comp.stabilized=comp.critical=false;comp.dsS=comp.dsF=0;any=true;
      this.word(comp,this.compName(comp)+' is back up','#96ffa5',1.6,60);
    }
    if(this.secUnit&&this.secUnit.offline){this.secUnit.offline=false;this.secUnit.hp=Math.max(1,Math.round(this.secUnit.maxHp*cfg.mapAdvance));any=true;}
    if(any)this.saveCompVitals();
  }
  // Tavern / Camp rest: everyone (including benched companions and SecUnit) returns to full HP.
  restParty(reason){
    this.campaign.compHp={};
    for(const comp of this.companions){comp.maxHp=this.companionMaxHp(comp.id);comp.hp=comp.maxHp;comp.downed=comp.stabilized=comp.critical=false;comp.dsS=comp.dsF=0;comp.temp=0;}
    if(this.secUnit){this.secUnit.maxHp=this.companionMaxHp('secunit');this.secUnit.hp=this.secUnit.maxHp;this.secUnit.offline=false;}
    this.vitalsDirty=false;
    if(reason)this.note(reason,2.2);
  }
  partyUnits(includeDown){
    const out=[];
    for(const c of this.companions)if(includeDown||!c.downed)out.push(c);
    if(this.secUnit&&(includeDown||!this.secUnit.offline))out.push(this.secUnit);
    return out;
  }
  downedNear(range){
    let best=null,bd=range??this.compHpCfg().reviveRange;
    for(const c of this.companions){if(!c.downed)continue;const d=dist(this.p,c);if(d<=bd){bd=d;best=c;}}
    return best;
  }

  // ---- damage to companions / SecUnit ----
  damageCompanion(u,n,a,attacker,isAoe){
    if(!u||this.ending)return false;
    n=Math.max(0,Math.round(n));if(n<=0)return false;
    if(this.isDown(u)){
      // 5e: damage to a downed companion costs a death save (2 on a crit-sized hit). Never permanent.
      if(!u.isSec&&u.downed&&!u.stabilized&&!u.critical){this.deathSaveFail(u,n>=3?2:1);}
      return false;
    }
    if(u.inv>0)return false;
    u.inv=.6;
    if(!u.isSec&&u.id==='kaedryn'&&u.hp<=u.maxHp*.45&&Math.random()<(u.lowDodge||.5)){
      u.inv=.9;this.word(u,'Uncanny Dodge!','#b48cff',.9,48);this.scatter(u,8,['#b48cff','#ffffff'],70,16);
      this.displace(u,a+Math.PI,26);return false;
    }
    if(!u.isSec&&u.id==='dargath'&&u.patientT>0)n=Math.max(1,Math.ceil(n/2));
    if(u.isSec&&n>1)n-=0; // SecUnit takes full hits; its deflect chip is applied in deflectStrike
    if(u.temp>0){const soak=Math.min(u.temp,n);u.temp-=soak;n-=soak;this.word(u,'Rally -'+soak,'#ffe179',.7,46);if(n<=0)return false;}
    u.hp=Math.max(0,u.hp-n);u.flash=.18;this.lastCombatT=this.t;this.vitalsDirty=true;
    this.word(u,'-'+n,'#ff8a80',.8,44);
    this.scatter(u,8,['#f46e5c','#ffdca0','#d03139'],60,18);
    if(a!==undefined)this.displace(u,a,10);
    if(u.hp<=0)this.downCompanion(u);
    return true;
  }
  downCompanion(u){
    if(typeof Telemetry!=='undefined')Telemetry.crumb('combat_down',(u.isSec?'SecUnit':u.id)+' downed');
    u.hp=0;this.vitalsDirty=true;
    if(u.isSec){
      u.offline=true;u.repairT=0;
      this.word(u,'SecUnit OFFLINE','#ff9e57',1.6,50);
      this.note('SecUnit is offline! Cog will repair it out of combat, or rest at a tavern/camp.',2.6);
      this.scatter(u,18,['#ffd166','#5ce1e6','#ffffff'],110,16);this.sound('warn');
      this.saveCompVitals();return;
    }
    u.downed=true;u.stabilized=false;u.critical=false;u.dsS=0;u.dsF=0;u.dsT=this.compHpCfg().deathSaveEvery;u.moving=false;
    this.word(u,this.compName(u)+' is DOWN!','#ff6b6b',1.8,58);
    this.pushRoll({text:this.compName(u)+' falls to 0 HP · death saves begin',ok:false});
    this.sound('hurt');this.scatter(u,16,['#ff6b6b','#ffd166','#ffffff'],90,14);
    this.saveCompVitals();
  }
  deathSaveFail(u,n){
    u.dsF+=n;this.vitalsDirty=true;
    if(u.dsF>=3)this.criticalDown(u);
    else this.pushRoll({text:this.compName(u)+' Death Save failure ('+u.dsF+'/3) · damage while down',ok:false});
  }
  criticalDown(u){
    u.critical=true;u.stabilized=false;u.dsF=3;this.vitalsDirty=true;
    this.pushRoll({text:this.compName(u)+' is Critically Downed · needs healing or rest',ok:false});
    this.word(u,'Critically Downed','#ff6b6b',1.6,58);this.saveCompVitals();
  }
  rollDeathSave(u){
    const d20=1+Math.floor(Math.random()*20);
    const insp=this.companions.some(c=>c.id==='thorne'&&!c.downed&&typeof RPG5E!=='undefined'&&RPG5E.hasCompanionAbility(this.campaign,'thorne','bardic_inspiration'))?2:0;
    const total=d20+insp,name=this.compName(u);
    if(d20===20){this.reviveCompanion(u,1,'Death Save nat 20');this.pushRoll({text:name+' Death Save 20! Rallies at 1 HP',ok:true,nat20:true});return;}
    if(total>=10){
      u.dsS++;this.pushRoll({text:name+' Death Save '+total+(insp?' (incl. +2 Inspiration)':'')+' ✓ ('+u.dsS+'/3)',ok:true});
      if(u.dsS>=3){u.stabilized=true;this.word(u,'Stabilized','#96ffa5',1.4,56);this.saveCompVitals();
        if(!this.inCombat())this.reviveCompanion(u,1,'Stabilized');}
    }else{
      u.dsF+=d20===1?2:1;this.pushRoll({text:name+' Death Save '+total+' ✗ ('+Math.min(3,u.dsF)+'/3)',ok:false,nat1:d20===1});
      if(u.dsF>=3)this.criticalDown(u);
    }
    this.vitalsDirty=true;
  }
  updatePartyVitals(dt){
    this.refreshCompMax();
    this.fieldCd=Math.max(0,(this.fieldCd||0)-dt);
    const combat=this.inCombat();
    const cfg=this.compHpCfg();
    for(const u of [...this.companions,...(this.secUnit?[this.secUnit]:[])]){
      u.inv=Math.max(0,(u.inv||0)-dt);u.flash=Math.max(0,(u.flash||0)-dt);
    }
    for(const comp of this.companions){
      if(!comp.downed)continue;
      if(comp.stabilized&&!combat){this.reviveCompanion(comp,1,'Stabilized');continue;}
      if(comp.stabilized||comp.critical)continue;
      comp.dsT-=dt;
      if(comp.dsT<=0){comp.dsT=combat?cfg.deathSaveEvery:cfg.deathSaveEvery*1.6;this.rollDeathSave(comp);}
    }
    // SecUnit out-of-combat auto repair is handled by Cog in companionHealAI
    // Field revive channel
    const rc=this.reviveChannel;
    if(rc){
      const tgt=rc.target;
      if(!tgt.downed||dist(this.p,tgt)>cfg.reviveRange+14||this.p.hp<=0){this.reviveChannel=null;}
      else{rc.t+=dt;if(rc.t>=cfg.fieldChannel){this.reviveChannel=null;this.reviveCompanion(tgt,Math.max(1,Math.round(tgt.maxHp*cfg.fieldRevive)),'Field Revive');
        this.fieldCd=combat?cfg.fieldCdCombat:cfg.fieldCdCalm;}}
    }
    if(this.vitalsDirty){this.vitSaveT=(this.vitSaveT||0)+dt;if(this.vitSaveT>1.5){this.vitSaveT=0;this.saveCompVitals();}}
  }
  // mod21: broken SecUnit can't be repaired by anyone (not even Cog's 1-minute Mending) until combat ends.
  secLockedInCombat(u){return Boolean(u&&u.isSec&&u.offline&&this.inCombat());}
  secLockMsg(){const m="Broken scrap — SecUnit can't be repaired until combat ends (1-min Mending)!";this.note(m,2);if(this.secUnit)this.word(this.secUnit,'No repairs in combat!','#ffbe7a',1.4,40);this.sound('warn');}
  reviveCompanion(u,hp,source){
    if(typeof Telemetry!=='undefined')Telemetry.crumb('revive',(u.isSec?'SecUnit':u.id)+' revived',{hp,source});
    if(!u)return false;
    if(this.secLockedInCombat(u))return false;
    if(u.isSec){u.offline=false;}
    else if(!u.downed&&u.hp>0)return false;
    u.downed=false;u.stabilized=false;u.critical=false;u.dsS=u.dsF=0;u.inv=1.0;
    u.hp=Math.max(1,Math.min(u.maxHp,Math.round(hp)));
    this.word(u,(u.isSec?'SecUnit online! ':'Revived! ')+'+'+u.hp,'#96ffa5',1.5,58);
    this.note(this.compName(u)+(u.isSec?' is back online':' is back on their feet')+' ('+source+', '+u.hp+'/'+u.maxHp+' HP).',2.2);
    this.sound('heal');this.scatter(u,18,['#96ffa5','#ffe179','#ffffff'],80,16);
    this.waves.push({x:u.x,y:u.y-8,r:8,maxR:40,life:.4,max:.4,color:'#96ffa5'});
    this.saveCompVitals();return true;
  }
  healCompanion(u,amount,source,allowRevive,reviveFrac){
    if(!u||amount<=0&&!allowRevive)return 0;
    if(this.isDown(u)){
      if(!allowRevive)return 0;
      const frac=reviveFrac??this.compHpCfg().abilityRevive;
      this.reviveCompanion(u,Math.max(amount,Math.round(u.maxHp*frac)),source);return u.hp;
    }
    const gain=Math.min(u.maxHp-u.hp,Math.round(amount));
    if(gain<=0)return 0;
    u.hp+=gain;this.vitalsDirty=true;
    this.word(u,'+'+gain+' HP','#96ffa5',1,46);
    this.scatter(u,8,['#96ffa5','#ffffff'],55,16);
    return gain;
  }
  lowestAlly(filter){
    let best=null,br=2;
    const consider=(u,ratio,down)=>{if(filter&&!filter(u))return;const r=down?-1:ratio;if(r<br&&(down||ratio<1)){br=r;best=u;}};
    const p=this.p;if(p.hp>0)consider(p,p.hp/p.maxHp,false);
    for(const c of this.companions)consider(c,c.hp/Math.max(1,c.maxHp),c.downed);
    return best;
  }

  // ---- enemy targeting of companions ----
  foeTargetFor(e){
    if(!e.focusRef||e.focusT===undefined){e.focusRef=null;e.focusT=0;}
    e.focusT-=1/90;
    const cur=e.focusRef;
    if(cur&&(cur!==this.p)&&(this.isDown(cur)||!this.partyUnits(false).includes(cur)||dist(e,cur)>300)){e.focusRef=null;}
    if(e.focusT>0&&e.focusRef)return e.focusRef;
    e.focusT=1.1+Math.random()*.6;
    const dp=dist(e,this.p);
    let pick=this.p;
    const smart=e.tactics==='tactical'||e.tactics==='cunning'||e.isNamed;
    let best=null,bs=1e9;
    for(const u of this.partyUnits(false)){
      if(u.isSec&&u.offline)continue;
      const d=dist(e,u);
      if(d>230||!this.clear(e,u,3))continue;
      let score=d;
      if(smart&&!u.isSec&&u.hp<u.maxHp*.5)score*=.6; // pressure wounded companions
      if(u.isSec&&dist(u,this.p)<120)score*=.8; // SecUnit tanks aggro near the party
      if(score<bs){bs=score;best=u;}
    }
    if(best&&(bs<dp*.8||(smart&&bs<dp)))pick=best;
    else if(best&&!smart&&bs<dp*.7)pick=best;
    e.focusRef=pick;
    return pick;
  }
  hitFoeTarget(e,tgt,n,a,psychic){
    if(!tgt||tgt===this.p)return this.damage(n,a,psychic,e);
    return this.damageCompanion(tgt,n,a,e,false);
  }
  aoeCompanions(x,y,r,n,skip){
    const src={x,y};
    for(const u of this.partyUnits(true)){
      if(u===skip)continue;
      if(dist(src,u)<=r)this.damageCompanion(u,n,aim(src,u),null,true);
    }
  }
  boltHitsCompanion(f){
    for(const u of this.partyUnits(false)){
      if(dist(f,u)<(u.r||9)+10){
        if(u.isSec&&this.secUnit===u&&u.deflectCd<=0&&(dist(u,this.p)<150)){ /* normal hit still lands on SecUnit body */ }
        this.damageCompanion(u,f.power||2,Math.atan2(f.vy,f.vx),f.attacker||null,false);
        return true;
      }
    }
    return false;
  }

  // ---- healing interactions: bandage, chips, field revive ----
  bandageTo(u){
    const p=this.p;
    if(this.secLockedInCombat(u)){this.secLockMsg();return false;}
    if(p.cloth<=0){this.note('No bandages left: find one in a chest or buy at a tavern',1.8);this.sound('warn');return false;}
    if(this.isDown(u)){
      p.cloth--;this.campaign.cloth=p.cloth;
      this.reviveCompanion(u,Math.max(1,Math.round(u.maxHp*this.compHpCfg().bandageRevive)),'Bandage');
      return true;
    }
    if(u.hp>=u.maxHp){this.note(this.compName(u)+' is already at full HP',1.4);return false;}
    p.cloth--;this.campaign.cloth=p.cloth;
    const amt=4+(this.stats&&this.stats.healBonus||0);
    this.healCompanion(u,amt,'Bandage');
    this.sound('heal');this.note('Bandage shared with '+this.compName(u)+'.',1.6);
    return true;
  }
  // Tap on a HUD companion chip: revive if down, otherwise share a bandage with that companion.
  chipHeal(id){
    if(this.ending||this.p.hp<=0)return false;
    const u=id==='secunit'?this.secUnit:this.companions.find(c=>c.id===id);
    if(!u)return false;
    if(u.isSec){
      if(this.secLockedInCombat(u)){this.secLockMsg();return false;}
      if(!u.offline&&u.hp>=u.maxHp){this.note('SecUnit is at full HP',1.2);return false;}
      if(this.p.cloth<=0){this.note('Cog repairs SecUnit; no bandage needed',1.4);return false;}
      // bandages can patch SecUnit too
      this.p.cloth--;this.campaign.cloth=this.p.cloth;
      if(u.offline)this.reviveCompanion(u,Math.max(1,Math.round(u.maxHp*.5)),'Field patch');
      else this.healCompanion(u,4,'Bandage');
      this.sound('heal');return true;
    }
    return this.bandageTo(u);
  }
  startFieldRevive(u){
    const cfg=this.compHpCfg();
    if(this.fieldCd>0){this.note('Field Revive ready in '+Math.ceil(this.fieldCd)+'s',1.2);this.sound('warn');return false;}
    this.reviveChannel={target:u,t:0};
    this.note('Stabilizing '+this.compName(u)+'… stay close!',1.4);
    return true;
  }
  tryReviveInteract(){
    const u=this.downedNear();
    if(!u)return false;
    if(this.p.cloth>0)return this.bandageTo(u);
    return this.startFieldRevive(u);
  }
  rallyCompanions(amount,radius,stabilizeAdjacent){
    let n=0;
    for(const c of this.companions){
      const d=dist(this.p,c);
      if(c.downed){
        if(stabilizeAdjacent&&d<=70){this.reviveCompanion(c,1,'Second Wind Mastery');n++;}
        continue;
      }
      if(d<=radius){
        const g=this.healCompanion(c,amount,'Rallying Presence');
        c.temp=Math.max(c.temp||0,1);n++;
      }
    }
    if(this.secUnit&&!this.secUnit.offline&&dist(this.p,this.secUnit)<=radius){this.healCompanion(this.secUnit,amount,'Rallying Presence');}
    if(n>0){this.word(this.p,'Rallying Presence!','#ffe179',1.1,84);this.waves.push({x:this.p.x,y:this.p.y-8,r:10,maxR:radius,life:.4,max:.4,color:'#ffe179'});}
  }

  // ---- companion healing / revive AI (runs after normal companion update) ----
  companionHealAI(comp,dt){
    const p=this.p,def=comp.def,role=def.role;
    const lv=p.partyLevel||1;
    const has=(id)=>typeof RPG5E!=='undefined'&&RPG5E.hasCompanionAbility(this.campaign,comp.id,id);
    comp.aidCd=Math.max(0,(comp.aidCd||0)-dt);
    comp.selfCd=Math.max(0,(comp.selfCd||0)-dt);
    comp.patientT=Math.max(0,(comp.patientT||0)-dt);
    if(comp.downed||this.ending||p.hp<=0)return;
    const others=this.companions.filter(c=>c!==comp);
    const downedAlly=this.companions.find(c=>c.downed);

    if(role==='earth'){ // Ocosc: Healing Word revives at range; Cure Wounds tops up the wounded
      if(comp.aidCd<=0){
        if(downedAlly&&dist(comp,downedAlly)<260){
          comp.aidCd=Math.max(7,12-(lv-1)*.25);comp.castFx=.6;
          this.reviveCompanion(downedAlly,Math.max(1,Math.round(downedAlly.maxHp*.3)),'Healing Word');
          this.word(comp,'Healing Word!','#d9a066',1.1,52);
        }else{
          const t=this.lowestAlly(u=>!u.isSec);
          if(t&&(t===p?p.hp<=p.maxHp*.6:t.hp<=t.maxHp*.6)&&dist(comp,t)<200){
            comp.aidCd=Math.max(6,10-(lv-1)*.25);comp.castFx=.6;
            const amt=2+(lv>=5?1:0)+(has('guided_stone')?1:0);
            if(t===p){const g=Math.min(p.maxHp-p.hp,amt);p.hp+=g;this.word(p,'Cure Wounds +'+(g/2)+'h','#d9a066',1.1,56);}
            else this.healCompanion(t,amt,'Cure Wounds');
            this.sound('heal');
          }
        }
      }
    }else if(role==='support'){ // Thorne: Healing Word is the only heal/revive spell (in or out of combat); Song of Rest only tops up the party out of combat
      if(comp.aidCd<=0){
        const song=has('song_of_rest');
        if(downedAlly&&dist(comp,downedAlly)<220){
          comp.aidCd=song?8:11;comp.castFx=.6;
          this.reviveCompanion(downedAlly,Math.max(1,Math.round(downedAlly.maxHp*(song?.4:.25))),'Healing Word');
          this.word(comp,'Healing Word!','#7ae582',1.1,52);
        }else if(!this.inCombat()){
          const hurt=this.companions.filter(c=>!c.downed&&c.hp<c.maxHp);
          const pHurt=p.hp<p.maxHp;
          if(hurt.length||pHurt){
            comp.aidCd=song?7:10;comp.castFx=.6;
            const amt=song?3:2,lbl=song?'Song of Rest':'Healing Word';
            for(const c of hurt)this.healCompanion(c,amt,lbl);
            if(pHurt){const g=Math.min(p.maxHp-p.hp,amt);p.hp+=g;this.word(p,lbl+' +'+(g/2)+'h','#7ae582',1.1,56);}
            this.sound('heal');this.word(comp,lbl,'#7ae582',1,50);
          }
        }
      }
    }else if(role==='druid'){ // One of Many: Goodberry / Symbiotic Balm
      if(comp.aidCd<=0){
        if(downedAlly&&dist(comp,downedAlly)<90){
          comp.aidCd=12;comp.castFx=.6;
          downedAlly.stabilized=true;this.reviveCompanion(downedAlly,1,'Goodberry');
          this.word(comp,'Goodberry!','#8fe3c0',1.1,52);
        }else{
          const t=this.lowestAlly(u=>!u.isSec&&u!==comp);
          const selfLow=comp.hp<comp.maxHp*.8;
          if((t&&(t===p?p.hp<=p.maxHp-2:t.hp<=t.maxHp*.7))||selfLow){
            comp.aidCd=has('symbiotic_mend')?5:7;comp.castFx=.5;
            if(selfLow)this.healCompanion(comp,1,'Symbiotic Balm');
            if(t){if(t===p){if(p.hp<p.maxHp){p.hp++;this.word(p,'Goodberry +½h','#8fe3c0',.9,56);}}else this.healCompanion(t,has('symbiotic_mend')?2:1,'Goodberry');}
            this.sound('heal');
          }
        }
      }
    }else if(role==='fixer'){ // Cog: Mending / Repair on SecUnit
      const su=this.secUnit;
      // mod21: Mending takes 1 minute in 5e, so Cog only mends SecUnit out of combat.
      if(su&&comp.aidCd<=0&&(su.offline||su.hp<su.maxHp)&&!this.inCombat()){
        const combat=false;
        if(su.offline){
          su.repairT=(su.repairT||0)+0; // progress below
        }
        if(!combat||dist(comp,su)<150){
          comp.aidCd=su.offline?(combat?6:3):5;
          comp.castFx=.5;
          if(su.offline){
            su.repairProg=(su.repairProg||0)+1;
            const need=combat?2:1;
            if(su.repairProg>=need){su.repairProg=0;this.reviveCompanion(su,Math.max(1,Math.round(su.maxHp*.5)),'Cog Mending');this.word(comp,'Mending!','#5ce1e6',1,50);}
            else this.word(su,'Repairing…','#5ce1e6',.9,46);
          }else this.healCompanion(su,2+(has('arcane_jolt')?1:0),'Mending');
          this.sound('heal');
        }
      }
    }else if(role==='melee'){ // Dar'gath: Patient Defense / Wholeness of Body
      if(comp.hp<=comp.maxHp*.45&&comp.selfCd<=0){
        comp.selfCd=14;comp.patientT=4;comp.castFx=.5;
        this.healCompanion(comp,Math.max(2,Math.round(comp.maxHp*.2)),'Wholeness of Body');
        this.word(comp,'Patient Defense','#ffd166',1,50);
      }
    }else if(role==='ranged'){ // Kaedryn: Shadow Step away when low
      comp.lowDodge=.5;
      if(comp.hp<=comp.maxHp*.35&&comp.selfCd<=0){
        const foe=this.enemies.find(e=>e.hp>0&&dist(comp,e)<110);
        if(foe){comp.selfCd=6;this.displace(comp,aim(foe,comp),54);this.word(comp,'Shadow Step','#b48cff',.9,48);comp.inv=Math.max(comp.inv,.8);}
      }
    }
  }
  // Cog's Arcane Jolt: SecUnit strikes mend the lowest-HP ally.
  arcaneJoltHeal(){
    const cog=this.companions.find(c=>c.id==='cog');if(!cog||cog.downed)return;
    cog.joltCd=Math.max(0,(cog.joltCd||0)-0);
    if((cog.joltCd||0)>this.t)return;
    const t=this.lowestAlly(u=>!this.isDown(u));
    if(!t)return;
    cog.joltCd=this.t+5;
    if(t===this.p){if(this.p.hp<this.p.maxHp){this.p.hp++;this.word(this.p,'Arcane Jolt +½h','#5ce1e6',.9,56);}}
    else this.healCompanion(t,2,'Arcane Jolt');
  }


  /* ===================== mod19: Kaldreth downed at 0 HP & companion rescue ===================== */
  playerDownCfg(){return {deathSaveEvery:3.0,iframes:1.2,bandageRevive:.45,reachDist:34,stuckAfter:.7};}
  isHealerRole(comp){const r=comp&&comp.def&&comp.def.role;return r==='earth'||r==='support'||r==='druid';}
  healerSpellName(comp){
    const has=(id)=>typeof RPG5E!=='undefined'&&RPG5E.hasCompanionAbility(this.campaign,comp.id,id);
    if(comp.def.role==='support')return 'Healing Word'; // Song of Rest never revives
    if(comp.def.role==='druid')return 'Goodberry';
    return 'Healing Word';
  }
  standingCompanions(){return this.companions.filter(c=>!c.downed);}
  // Who could save Kaldreth: a standing healer companion (even while its heal cooldown ticks), or any standing companion while bandages remain.
  playerRescuers(){
    const standing=this.standingCompanions();
    const healers=standing.filter(c=>this.isHealerRole(c));
    const bandage=this.p.cloth>0?standing:[];
    return {standing,healers,bandage,any:healers.length>0||bandage.length>0};
  }
  rescuePlan(){
    const r=this.playerRescuers();
    if(!r.any)return null;
    const ready=r.healers.filter(c=>(c.aidCd||0)<=0.05).sort((a,b)=>dist(a,this.p)-dist(b,this.p));
    if(ready.length)return {mode:'spell',comp:ready[0]};
    if(r.bandage.length){
      const c=r.bandage.slice().sort((a,b)=>dist(a,this.p)-dist(b,this.p))[0];
      return {mode:'bandage',comp:c};
    }
    const waiting=r.healers.slice().sort((a,b)=>(a.aidCd||0)-(b.aidCd||0))[0];
    return {mode:'wait',comp:waiting};
  }
  rescueText(plan){
    if(!plan)return '';
    const n=this.compName(plan.comp);
    if(plan.mode==='spell')return n+' is casting '+this.healerSpellName(plan.comp)+'...';
    if(plan.mode==='bandage')return n+' rushing with a Bandage...';
    return n+' is preparing '+this.healerSpellName(plan.comp)+'...';
  }
  tryDownPlayer(){
    const p=this.p;
    if(this.ending)return false;
    const r=this.playerRescuers();
    if(!r.any)return false;
    p.hp=0;p.downed=true;p.dsS=0;p.dsF=0;p.dsT=this.playerDownCfg().deathSaveEvery;p.downT=0;
    p.moving=false;p.atk=0;p.buffer=0;p.kx=0;p.ky=0;
    this.reviveChannel=null;
    const plan=this.rescuePlan();
    this.playerRescue=plan;
    this.word(p,'Kaldreth is DOWN!','#ff6b6b',1.8,62);
    this.pushRoll({text:'Kaldreth falls to 0 HP · death saves begin',ok:false});
    this.note('Kaldreth is DOWN! '+(plan?this.rescueText(plan):''),3.2);
    this.sound('hurt');
    this.scatter(p,18,['#ff6b6b','#ffd166','#ffffff'],90,14);
    return true;
  }
  defeatNow(reason){
    const p=this.p;
    if(this.ending)return;
    p.hp=0;p.downed=false;
    this.finish='lost';this.ending=.94;
    if(reason)this.note(reason,2);
  }
  revivePlayer(hp,source,byName){
    if(typeof Telemetry!=='undefined')Telemetry.crumb('revive','Kaldreth revived',{hp,source,by:byName});
    const p=this.p;
    p.downed=false;p.dsS=0;p.dsF=0;
    p.hp=Math.max(1,Math.min(p.maxHp,Math.round(hp)));
    p.inv=Math.max(p.inv||0,this.playerDownCfg().iframes);
    this.playerRescue=null;
    const msg=(byName?byName+' ':'')+source+'! Kaldreth '+(byName?'is back up':'rallies')+'!';
    this.word(p,'Revived! +'+p.hp,'#96ffa5',1.6,60);
    this.pushRoll({text:msg+' ('+p.hp+'/'+p.maxHp+' HP)',ok:true});
    this.note(msg,2.4);
    this.sound('heal');this.flare=.5;
    this.scatter(p,22,['#96ffa5','#ffe179','#ffffff'],90,18);
    this.waves.push({x:p.x,y:p.y-8,r:8,maxR:52,life:.45,max:.45,color:'#96ffa5'});
  }
  rollPlayerDeathSave(){
    const p=this.p;
    const d20=1+Math.floor(Math.random()*20);
    const insp=this.companions.some(c=>c.id==='thorne'&&!c.downed&&typeof RPG5E!=='undefined'&&RPG5E.hasCompanionAbility(this.campaign,'thorne','bardic_inspiration'))?2:0;
    const total=d20+insp;
    if(d20===20){this.pushRoll({text:'Kaldreth Death Save 20! Self-revive at 1 HP',ok:true,nat20:true});this.revivePlayer(1,'Death Save nat 20','');return;}
    if(total>=10){
      p.dsS++;this.pushRoll({text:'Kaldreth Death Save '+total+(insp?' (incl. +2 Inspiration)':'')+' ✓ ('+p.dsS+'/3)',ok:true});
    }else{
      p.dsF+=d20===1?2:1;this.pushRoll({text:'Kaldreth Death Save '+total+' ✗ ('+Math.min(3,p.dsF)+'/3)',ok:false,nat1:d20===1});
      if(p.dsF>=3)this.defeatNow('Kaldreth failed three death saves.');
    }
  }
  hitDownedPlayer(n){
    const p=this.p;
    if(!p.downed||this.ending)return;
    if(p.inv>0)return;
    p.inv=.6;
    p.dsF+=n>=3?2:1;this.lastCombatT=this.t;
    this.word(p,'Hit while down!','#ff6b6b',1,56);
    this.scatter(p,8,['#f46e5c','#d03139'],60,12);
    if(p.dsF>=3){this.pushRoll({text:'Kaldreth Death Save failure · damage while down (3/3)',ok:false});this.defeatNow('Kaldreth failed three death saves.');}
    else this.pushRoll({text:'Kaldreth Death Save failure ('+p.dsF+'/3) · damage while down',ok:false});
  }
  updatePlayerDowned(dt){
    const p=this.p;
    if(!p.downed||this.ending)return;
    p.downT=(p.downT||0)+dt;
    // Nobody left who can save him -> defeat right away.
    if(!this.playerRescuers().any){this.defeatNow('No companion is left standing to revive Kaldreth.');return;}
    p.dsT-=dt;
    if(p.dsT<=0){p.dsT=this.playerDownCfg().deathSaveEvery;this.rollPlayerDeathSave();if(!p.downed||this.ending)return;}
    const plan=this.rescuePlan();
    this.playerRescue=plan;
    if(!plan)return;
    const comp=plan.comp;
    if(plan.mode==='spell'){
      const druid=comp.def.role==='druid';
      const range=druid?90:260;
      if(dist(comp,p)<=range&&(!druid||true)){
        comp.aidCd=comp.def.role==='druid'?9:comp.def.role==='support'?10:9;
        comp.castFx=.6;
        const frac=comp.def.role==='support'?.3:comp.def.role==='druid'?.25:.35;
        const spell=this.healerSpellName(comp);
        this.revivePlayer(Math.max(1,Math.round(p.maxHp*frac)),'casts '+spell,this.compName(comp));
        this.waves.push({x:comp.x,y:comp.y-10,r:8,maxR:40,life:.35,max:.35,color:comp.def.color});
      }
    }else if(plan.mode==='bandage'){
      if(dist(comp,p)<=this.playerDownCfg().reachDist&&this.p.cloth>0){
        this.p.cloth--;this.campaign.cloth=this.p.cloth;
        comp.castFx=.5;
        this.revivePlayer(Math.max(1,Math.round(p.maxHp*this.playerDownCfg().bandageRevive)),'applies a Bandage',this.compName(comp));
      }
    }
  }
  // Movement override for the rescuer while Kaldreth is down. Returns true if it handled movement.
  rescueMove(comp,dt){
    const p=this.p;
    if(!p.downed)return false;
    const plan=this.playerRescue;
    if(!plan||plan.comp!==comp)return false;
    let goalDist=null;
    if(plan.mode==='bandage')goalDist=this.playerDownCfg().reachDist-8;
    else if(plan.mode==='spell'&&comp.def.role==='druid')goalDist=70;
    else return false; // ranged healers cast from where they stand; waiting healers keep fighting
    const d=dist(comp,p);
    comp.moving=false;
    if(d>goalDist){
      const dir=aim(comp,p);
      const spd=(comp.def.speed||145)*1.15*dt;
      const bx=comp.x,by=comp.y;
      this.displace(comp,dir,Math.min(spd,d-goalDist+2));
      const moved=Math.hypot(comp.x-bx,comp.y-by);
      if(moved<spd*.35){
        // gentle unstuck: sidestep around terrain, and if still stuck, nudge toward Kaldreth
        comp.stuckT=(comp.stuckT||0)+dt;
        const side=comp.stuckSide||(comp.stuckSide=Math.random()<.5?1:-1);
        this.displace(comp,dir+side*1.25,spd*1.1);
        if(comp.stuckT>this.playerDownCfg().stuckAfter*3&&!this.blocked(p.x,p.y,9)){
          // last resort nudge: step partway toward Kaldreth if the spot is walkable
          const nx=comp.x+(p.x-comp.x)*.25,ny=comp.y+(p.y-comp.y)*.25;
          if(!this.blocked(nx,ny,9)){comp.x=nx;comp.y=ny;}
          comp.stuckT=0;comp.stuckSide=-side;
        }
      }else comp.stuckT=0;
      comp.angle=dir;if(Math.abs(Math.cos(dir))>.1)comp.face=Math.cos(dir)<0?-1:1;
      comp.moving=true;comp.step+=dt*10;
    }
    return true;
  }

  serialize(){
    this.saveCompVitals();
    this.campaign.coins=this.p.gold;
    this.campaign.xp=this.p.xp;
    this.campaign.partyLevel=this.p.partyLevel;
    this.campaign.cloth=this.p.cloth;
    return {
      version:2,
      levelId:this.level.id,
      levelIndex:Math.max(0,(this.level.order||1)-1),
      t:Math.round(this.t*100)/100,
      active:Boolean(this.active),
      low:Boolean(this.low),
      campaign:JSON.parse(JSON.stringify(this.campaign)),
      p:{
        x:Math.round(this.p.x*100)/100,
        y:Math.round(this.p.y*100)/100,
        hp:this.p.hp,
        maxHp:this.p.maxHp,
        cloth:this.p.cloth,
        gold:this.p.gold,
        xp:this.p.xp,
        kills:this.p.kills,
        looted:this.p.looted,
        angle:Math.round(this.p.angle*1000)/1000,
        face:this.p.face===-1?-1:1,
        downed:Boolean(this.p.downed),dsS:this.p.dsS||0,dsF:this.p.dsF||0
      },
      rift:{done:Boolean(this.riftDone),playTime:Math.round((this.playTime||0)*100)/100},
      compPos:this.companions.map(c=>({id:c.id,x:Math.round(c.x*100)/100,y:Math.round(c.y*100)/100})),
      enemies:this.enemies.filter(e=>!e.temporary).map(e=>({
        id:e.id,type:e.type,
        x:Math.round(e.x*100)/100,y:Math.round(e.y*100)/100,
        hp:e.hp,wake:Boolean(e.wake),face:e.face===-1?-1:1
      })),
      boxes:this.boxes.map(b=>({opened:Boolean(b.opened)})),
      supply:this.supply.map(s=>({used:Boolean(s.used)})),
      openedDoors:this.sightDoors.filter(d=>d.opened).map(d=>d.id)
    };
  }

  restore(snap){
    if(!snap||(snap.version!==1&&snap.version!==2)||!snap.p)return false;
    this.t=snap.t||0;
    this.active=Boolean(snap.active);
    this.low=Boolean(snap.low);
    this.shake=0;this.heat=0;this.flare=0;this.finish='';this.ending=0;this.ready=false;
    Object.assign(this.p,{
      x:snap.p.x,y:snap.p.y,
      hp:Math.min(this.p.maxHp,snap.p.hp),
      cloth:snap.p.cloth,
      gold:snap.p.gold,
      xp:snap.p.xp??this.p.xp,
      partyLevel:Levels.getPartyLevel(snap.p.xp??this.p.xp),
      kills:snap.p.kills,looted:snap.p.looted,
      angle:snap.p.angle,face:snap.p.face===-1?-1:1,
      step:0,moving:false,inv:.75,cd:0,atk:0,kx:0,ky:0,buffer:0
    });
    this.enemies=this.enemies.filter(e=>!e.temporary);this.anomaly=null;
    if(snap.rift&&typeof snap.rift==='object'){
      this.riftDone=Boolean(snap.rift.done);
      this.playTime=Math.max(0,Number(snap.rift.playTime)||0);
    }
    if(Array.isArray(snap.enemies)&&snap.enemies.length===this.enemies.length){
      snap.enemies.forEach((se,i)=>{
        const e=this.enemies[i];
        e.x=se.x;e.y=se.y;e.hp=se.hp;e.wake=Boolean(se.wake);e.face=se.face===-1?-1:1;
        e.atk=0;e.cd=.6;e.wind=0;e.stun=0;e.slow=0;e.flash=0;e.kx=0;e.ky=0;e.visible=0;
      });
    }
    if(this.boss){
      this.boss.phaseIdx=this.phaseFor(this.boss);this.boss.act=null;this.boss.bossCd=1.6;this.boss.inv=0;
      if(this.boss.hp<this.boss.max)this.boss.wake=true;
    }
    this.hazards=[];
    if(Array.isArray(snap.boxes)&&snap.boxes.length===this.boxes.length){
      snap.boxes.forEach((sb,i)=>{this.boxes[i].opened=Boolean(sb.opened);});
    }
    if(Array.isArray(snap.supply)&&snap.supply.length===this.supply.length){
      snap.supply.forEach((ss,i)=>{this.supply[i].used=Boolean(ss.used);});
    }
    if(Array.isArray(snap.openedDoors)&&this.sightDoors.length){
      const openedSet=new Set(snap.openedDoors.map(String));
      for(const sd of this.sightDoors){
        if(openedSet.has(sd.id)){sd.opened=true;sd.shroudAlpha=0;sd.clueChecked=true;}
      }
    }
    // Restore companion vitals exactly as saved (undoes the constructor's new-map revival).
    if(snap.campaign&&snap.campaign.compHp&&typeof snap.campaign.compHp==='object')this.campaign.compHp=Levels.normalizeCampaign(Object.assign({},this.campaign,{compHp:snap.campaign.compHp})).compHp;
    for(const comp of this.companions)this.initCompHp(comp,comp.id);
    if(this.secUnit)this.initCompHp(this.secUnit,'secunit');
    const savedPos=Array.isArray(snap.compPos)?snap.compPos:[];
    for(const cp of savedPos){const comp=this.companions.find(c=>c.id===cp.id);if(comp&&typeof cp.x==='number'&&typeof cp.y==='number'&&!this.blocked(cp.x,cp.y,9)){comp.x=cp.x;comp.y=cp.y;}}
    for(let comp of this.companions){
      if(savedPos.some(cp=>cp.id===comp.id&&!this.blocked(cp.x,cp.y,9)))continue;
      comp.x=this.p.x+(comp.slotIdx===0?-26:26);
      comp.y=this.p.y+(comp.slotIdx===0?16:-16);
      if(this.blocked(comp.x,comp.y,9)){comp.x=this.p.x;comp.y=this.p.y;}
    }
    this.bolts=[];this.particles=[];this.words=[];this.waves=[];this.near=null;this.target=null;
    // mod19: resume a downed Kaldreth only if someone can still save him.
    this.p.downed=false;this.playerRescue=null;
    if(snap.p.downed===true&&this.p.hp<=0){
      this.p.hp=0;this.p.downed=true;
      this.p.dsS=Math.max(0,Math.min(2,snap.p.dsS|0));this.p.dsF=Math.max(0,Math.min(2,snap.p.dsF|0));
      this.p.dsT=this.playerDownCfg().deathSaveEvery;
      if(!this.playerRescuers().any){this.p.downed=false;this.finish='lost';this.ending=.2;}
    }else if(this.p.hp<=0){this.p.hp=1;}
    return true;
  }
}
