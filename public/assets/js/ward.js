'use strict';
const tau=Math.PI*2,dist=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y),aim=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x),limit=(v,l,r)=>Math.max(l,Math.min(r,v)),rand=(a,b)=>a+Math.random()*(b-a),turn=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));

// Active level geometry hook so scene.js rain splashes & legacy callers can still check blocked()
let activeBlockedFn = () => false;
function blocked(x,y,r){return activeBlockedFn(x,y,r);}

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

    const upgrades=this.campaign.upgrades||{};
    const maxHp=12+(upgrades.planar_ward||0)*2;
    const swordDamage=1+(upgrades.whetstone||0);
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
      inv:0,cd:0,atk:0,kx:0,ky:0,buffer:0
    };

    this.enemies=(levelData.enemies||[]).map((entry,id)=>{
      const def=Levels.getEnemyDef(levelData,entry.type);
      const hp=entry.hp??def.hp;
      return {
        type:entry.type,id,
        name:entry.name||def.name,
        sprite:entry.sprite||def.sprite||entry.type,
        style:entry.style||def.style||'melee',
        hp,max:hp,
        range:entry.range??def.range,
        aggro:entry.aggro??def.aggro,
        spd:entry.spd??def.spd,
        reload:entry.reload??def.reload,
        cast:entry.cast??def.cast,
        power:entry.power??def.power,
        temporary:Boolean(entry.temporary),
        r:entry.r??def.r??12,
        worth:entry.worth??def.worth??4,
        xp:entry.xp??def.xp??18,
        x:entry.x,y:entry.y,homeX:entry.x,homeY:entry.y,
        seed:rand(0,tau),angle:0,face:id%2?-1:1,
        step:0,moving:false,wake:false,atk:0,cd:.45,wind:0,stun:0,slow:0,flash:0,kx:0,ky:0,visible:0
      };
    });

    this.boxes=(levelData.chests||[]).map((c)=>({
      x:c.x,y:c.y,gold:c.gold||15,xp:c.xp||15,trinket:c.trinket||null,opened:false
    }));
    this.supply=(levelData.supplies||[]).map((s)=>({x:s.x,y:s.y,used:false}));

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

    // In-map tavern / camp door (maps 3-28)
    this.door=levelData.door&&typeof levelData.door.x==='number'?levelData.door:null;
    this.nearDoor=false;
    this.lastCombatT=-999;
    this.stoneWard=0;

    // Map 17+ planar rift challenge for the 2nd companion slot
    const man=Levels.getManifest()||{};
    this.slotCfg=man.slotChallenge||null;
    this.anomaly=null;
    this.riftDone=false;
    this.riftActiveTime=0;
    this.riftSchedule=null;
    if(this.slotCfg&&(levelData.order||1)>=(this.slotCfg.firstMap||17)&&!(this.campaign.maxCompanionSlots>=2)){
      const d=this.slotCfg.delaySeconds||[12,28];
      this.riftSchedule=rand(d[0],d[1]);
      this.playTime=0;
    }
    this.playTime=0;
  }

  goalEnemies(){return this.enemies.filter(e=>!e.temporary);}
  goalKills(){return this.enemies.filter(e=>!e.temporary&&e.hp<=0).length;}
  goalEnemyCount(){return this.goalEnemies().length;}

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
    if(!this.door||!this.nearDoor||this.ending)return null;
    if(this.inCombat()){
      this.note('Cannot enter while in combat!',2.2);
      this.sound('warn');
      return 'combat';
    }
    return 'entered';
  }

  // Rebuild the active companions after a tavern/camp switch without touching the live map.
  syncCompanions(){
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
    return false;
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
      this.sound('heal');
      this.word(this.p,'PARTY LV '+newLv+'!','#72f3ff',1.6,66);
      this.scatter(this.p,24,['#72f3ff','#ffe179','#ffffff'],105,24);
      this.note('Party Level '+newLv+'! Companion abilities enhanced!',2.6);
    }
  }

  loot(){
    if(this.nearAnomaly&&(!(this.near&&!this.near.opened)||dist(this.p,this.anomaly)<=dist(this.p,this.near)))return this.openReliquary();
    let b=this.near;if(!b||b.opened)return false;
    b.opened=true;this.near=null;
    this.p.looted++;this.p.gold+=b.gold;this.p.runGold+=b.gold;this.p.cloth++;
    this.campaign.coins=this.p.gold;this.campaign.cloth=this.p.cloth;
    this.awardXp(b.xp||15,b);
    let extra='';
    if(b.trinket){
      const m=Levels.getManifest();
      const tDef=m&&m.trinkets&&m.trinkets[b.trinket];
      this.campaign.trinkets[b.trinket]=(this.campaign.trinkets[b.trinket]||0)+1;
      if(tDef)extra='  +'+tDef.name;
    }
    this.sound('chest');
    this.word(b,'+'+b.gold+'c  +'+(b.xp||15)+' XP'+extra,'#ffdb72',1.55,Math.max(43,b.y-this.p.y+68));
    this.scatter(b,20,['#ffe179','#fffdd6','#e47b26'],95,20);
    return true;
  }

  heal(){
    const p=this.p;
    if(this.ending||p.hp<=0)return;
    if(p.hp>=p.maxHp)return this.note('Already at full health');
    if(p.cloth<=0)return this.note('Find a bandage in a chest or buy at a tavern');
    let gain=Math.min(p.maxHp-p.hp,4);p.hp+=gain;p.cloth--;this.campaign.cloth=p.cloth;this.flare=.5;
    this.sound('heal');this.word(p,'+'+(gain/2)+' '+(gain===2?'heart':'hearts'),'#96ffa5',1,52);
    this.scatter(p,20,['#74ec9a','#a0ff79','#f1ffd6'],70,18);
  }

  word(u,msg,color,life=1,h=45){this.words.push({x:u.x,y:u.y-h,msg,color,life,max:life});}

  scatter(u,n,colors,speed,up){
    for(let i=0;i<n;i++){
      let a=rand(0,tau),v=rand(speed*.24,speed),life=rand(.17,.56);
      this.particles.push({x:u.x+rand(-5,5),y:u.y-up+rand(-5,5),vx:Math.cos(a)*v,vy:Math.sin(a)*v-42,life,max:life,col:colors[i%colors.length],size:Math.random()<.26?4:2});
    }
  }

  damage(n,a){
    let p=this.p;
    if(p.inv>0||p.hp<=0||this.ending)return;
    this.lastCombatT=this.t;
    if(this.stoneWard>0&&n>1){
      n=Math.max(1,n-1);
      this.word(p,'Stone Ward','#d9a066',.8,70);
    }
    p.hp=Math.max(0,p.hp-n);p.inv=1.06;p.kx=159*Math.cos(a);p.ky=159*Math.sin(a);this.shake=4;this.heat=.36;
    this.scatter(p,11,['#f46e5c','#ffdca0','#d03139'],69,21);this.sound('hurt');
    if(!p.hp){this.finish='lost';this.ending=.94;}
    else if(p.hp<=Math.ceil(p.maxHp/2)&&p.cloth&&!this.low){this.low=true;this.note('Use a bandage to heal',2);}
  }

  hurtEnemy(e,dmg,dir,knock=123,stunExtra=0,slowExtra=0){
    if(e.hp<=0)return;
    e.hp-=dmg;e.flash=.128;
    this.lastCombatT=this.t;
    const isHeavy=e.type==='tough'||e.type==='bone'||e.type==='ooze';
    e.stun=Math.max(e.stun,(isHeavy?.15:.25)+stunExtra);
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
    }
  }

  swing(angle){
    const p=this.p;
    if(this.near&&!this.target){this.loot();p.cd=.32;return;}
    p.atk=.275;p.cd=.401;p.hit=new Set();p.attackAngle=this.target?aim(p,this.target):angle??p.angle;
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
      this.hurtEnemy(e,p.damage,dir,123);
    }
  }

  updateCompanion(comp,dt){
    const p=this.p,def=comp.def;
    comp.cd=Math.max(0,comp.cd-dt);
    comp.healCd=Math.max(0,comp.healCd-dt);
    comp.castFx=Math.max(0,comp.castFx-dt);
    comp.atk=Math.max(0,comp.atk-dt);
    comp.moving=false;

    const lv=p.partyLevel||1;
    const upgRank=(this.campaign.upgrades&&this.campaign.upgrades[def.upgradeId])||0;
    const abilityDmg=def.baseDamage+Math.floor((lv-1)/2)+upgRank;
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

    // Stone Ward (Ocosc): periodic damage reduction on Kaldreth
    if(def.role==='earth'&&comp.healCd<=0&&p.hp>0&&!this.ending&&this.active){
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
    p.inv-=dt;p.cd-=dt;p.atk=Math.max(0,p.atk-dt);
    const dx=input.dx||0,dy=input.dy||0,mag=Math.hypot(dx,dy);
    p.moving=mag>.1;
    if(p.moving){
      let vel=dt*(p.atk>.12?91:147)/Math.max(1,mag);
      if(!p.atk){p.angle=Math.atan2(dy,dx);if(Math.abs(dx)>.1)p.face=Math.sign(dx);}
      this.slide(p,dx*vel,dy*vel);
      p.step+=dt*11;this.walkTimer-=dt;
      if(this.walkTimer<=0){this.sound('move');this.walkTimer=.285;}
    }else p.step=0;
    this.slide(p,p.kx*dt,p.ky*dt);p.kx*=Math.exp(-10*dt);p.ky*=Math.exp(-10*dt);
    this.near=this.boxes.find(b=>!b.opened&&dist(p,b)<=57&&this.clear(p,b))||null;
    this.target=null;let nearest=95;
    for(let e of this.enemies)if(e.hp>0){
      let d=dist(p,e);
      if(d<nearest&&this.clear(p,e)){nearest=d;this.target=e;}
    }
    for(let b of this.supply)if(!b.used&&dist(p,b)<29){
      this.sound('bag');b.used=true;p.cloth++;this.campaign.cloth=p.cloth;
      this.word(p,'+1 bandage','#fcf2cf',1,57);
      this.scatter(b,9,['#e9ead2','#a0f492'],44,12);
    }
    this.nearDoor=Boolean(this.door)&&dist(p,this.door)<=this.doorRange();
    if(input.use){
      if(this.nearDoor&&!(this.near&&!this.target)&&!this.nearAnomaly){
        this.doorRequest=this.tryEnterDoor();
      }else if(!this.loot()&&!this.nearDoor)this.note('Move closer to a chest',1.2);
      else if(!this.near)this.loot();
    }
    if(input.heal)this.heal();
    if(input.tap)p.buffer=.147;else p.buffer-=dt;
    if((input.attack||p.buffer>0)&&p.cd<=0){
      this.swing(input.angle);p.buffer=0;
    }
    if(p.atk>.047&&p.atk<.228)this.slash();
  }

  enemy(e,dt){
    let p=this.p;
    let d=dist(e,p),a=aim(e,p),los=d<320&&this.clear(e,p,4);
    const ranged=e.style==='ranged',swarm=e.style==='swarm',heavy=e.type==='tough'||e.type==='bone'||e.type==='ooze';
    e.cd-=dt;e.atk-=dt;e.flash-=dt;e.stun-=dt;e.slow=Math.max(0,(e.slow||0)-dt);e.visible-=dt;
    e.moving=false;
    this.slide(e,e.kx*dt,e.ky*dt);e.kx*=Math.exp(-9*dt);e.ky*=Math.exp(-9*dt);
    if(e.stun>0&&!(heavy&&e.wind>0))return;
    if(this.active&&los&&d<e.aggro&&this.t>1.85)e.wake=true;
    if(!los||d>304)e.wake=false;
    if(e.wind>0){
      e.wind-=dt;
      if(e.wind<=0){
        e.atk=.28;e.cd=e.reload;
        if(ranged){
          let x=e.x+Math.cos(e.angle)*15,y=e.y+Math.sin(e.angle)*15;
          this.bolts.push({x,y,vx:Math.cos(e.angle)*145,vy:Math.sin(e.angle)*145,life:2.17,friendly:false,power:e.power||2});
          this.sound('throw');
        }else{
          this.displace(e,e.angle,swarm?18:10);d=dist(e,p);
          const before=aim(e,p);
          if(d<(swarm?47:55)&&this.clear(e,p)&&Math.abs(turn(e.angle,before))<1.68)this.damage(e.power,e.angle);
          else this.sound('swing');
        }
      }return;
    }
    if(e.atk>.1)return;
    const slowMult=e.slow>0?0.55:1;
    if(e.wake){
      e.angle=a;if(Math.abs(Math.cos(a))>.1)e.face=Math.cos(a)<0?-1:1;
      if(d<e.range&&e.cd<=0){
        e.wind=e.cast;e.visible=1.7;this.sound(swarm?'rat':'warn');return;
      }
      let speed=0;
      if(d>e.range*.75)speed=e.spd*slowMult;
      else if(ranged&&d<96)speed=-31*slowMult;
      else if(d<(swarm?24:30))speed=-e.spd*.6*slowMult;
      if(speed){
        let dir=a+(swarm?.16*Math.sin(this.t*6+e.seed):0);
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
    this.player(dt,input);
    const p=this.p;
    for(let comp of this.companions)this.updateCompanion(comp,dt);
    for(let e of this.enemies)if(e.hp>0)this.enemy(e,dt);
    this.updateRift(dt);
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
      }else if(dist(f,p)<21){
        this.damage(f.power||2,Math.atan2(f.vy,f.vx));f.life=0;
      }
      if(f.life<=0){
        const cols=f.friendly?[f.color||'#72f3ff','#ffffff']:['#fc8134','#fdda57','#fd4938'];
        this.scatter(f,12,cols,90,20);
      }
    }
    this.bolts=this.bolts.filter(f=>f.life>0);
    const totalGoal=this.goalEnemyCount()+this.boxes.length;
    if(p.hp&&this.goalKills()===this.goalEnemyCount()&&p.looted===this.boxes.length){
      this.finish='won';this.ending=1.15;this.applyLevelVictoryRewards();
    }else if(!this.hinted&&p.looted+p.kills>=Math.max(3,totalGoal-3)){
      this.note('Check the map for what’s left',2.5);this.hinted=true;
    }
  }

  serialize(){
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
        face:this.p.face===-1?-1:1
      },
      rift:{done:Boolean(this.riftDone),playTime:Math.round((this.playTime||0)*100)/100},
      enemies:this.enemies.filter(e=>!e.temporary).map(e=>({
        id:e.id,type:e.type,
        x:Math.round(e.x*100)/100,y:Math.round(e.y*100)/100,
        hp:e.hp,wake:Boolean(e.wake),face:e.face===-1?-1:1
      })),
      boxes:this.boxes.map(b=>({opened:Boolean(b.opened)})),
      supply:this.supply.map(s=>({used:Boolean(s.used)}))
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
    if(Array.isArray(snap.boxes)&&snap.boxes.length===this.boxes.length){
      snap.boxes.forEach((sb,i)=>{this.boxes[i].opened=Boolean(sb.opened);});
    }
    if(Array.isArray(snap.supply)&&snap.supply.length===this.supply.length){
      snap.supply.forEach((ss,i)=>{this.supply[i].used=Boolean(ss.used);});
    }
    for(let comp of this.companions){
      comp.x=this.p.x+(comp.slotIdx===0?-26:26);
      comp.y=this.p.y+(comp.slotIdx===0?16:-16);
      if(this.blocked(comp.x,comp.y,9)){comp.x=this.p.x;comp.y=this.p.y;}
    }
    this.bolts=[];this.particles=[];this.words=[];this.waves=[];this.near=null;this.target=null;
    return true;
  }
}
