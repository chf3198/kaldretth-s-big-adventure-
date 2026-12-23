/* A 16-bar score for three low strings, a pulse bass, bells and a distant drum. */
const Score=(()=>{
  let ctx,mix,music,delay,hiss,beat=0,next=0,muted=false,playing=false,dim=false,filter;
  const hz=n=>440*Math.pow(2,(n-69)/12);
  const changes=[
    [38,45,53,57],[38,45,52,57],[34,41,50,53],[34,41,48,53],
    [31,38,46,50],[31,38,46,53],[33,40,49,52],[33,40,49,55],
    [38,45,53,57],[36,43,52,55],[34,41,50,53],[32,39,48,51],
    [31,38,46,53],[34,41,50,53],[33,40,49,55],[33,40,49,52]
  ];
  const melody=[[74,0,72,69],[65,0,64,0],[62,69,0,65],[60,0,0,0],[67,0,65,62],[70,0,0,65],[64,0,61,0],[57,0,0,0],[74,0,77,76],[72,0,0,67],[70,0,65,0],[63,0,60,0],[62,67,0,70],[74,0,69,0],[64,0,61,0],[57,0,0,0]];
  function tone(t,f,dur,vol,type='sine',atk=.012,end=0,target=mix,wet=0){
    if(!ctx||!f)return;
    let osc=ctx.createOscillator(),g=ctx.createGain();
    osc.type=type;osc.frequency.setValueAtTime(f,t);
    if(end)osc.frequency.exponentialRampToValueAtTime(end,t+dur);
    g.gain.setValueAtTime(.00001,t);g.gain.linearRampToValueAtTime(vol,t+atk);
    if(dur>3)g.gain.linearRampToValueAtTime(vol*.62,t+dur*.64);
    g.gain.exponentialRampToValueAtTime(.00001,t+dur);
    osc.connect(g);g.connect(target);
    if(wet){const send=ctx.createGain();send.gain.value=wet;g.connect(send);send.connect(delay)}
    osc.start(t);osc.stop(t+dur+.03);
  }
  function noise(t,dur,vol,low,high,dest=mix){
    let s=ctx.createBufferSource(),b=ctx.createBiquadFilter(),g=ctx.createGain();
    s.buffer=hiss;b.type='bandpass';b.Q.value=.74;b.frequency.setValueAtTime(low,t);
    b.frequency.exponentialRampToValueAtTime(high,t+dur);
    g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(vol,t+.018);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
    s.connect(b);b.connect(g);g.connect(dest);s.start(t,Math.random()*.6);s.stop(t+dur)
  }
  function sequence(){
    if(!ctx||!playing||ctx.state!=='running')return;
    if(next<ctx.currentTime-.2)next=ctx.currentTime+.04;
    while(next<ctx.currentTime+.36){
      const bar=(beat>>3)%16,i=beat%8,notes=changes[bar],t=next;
      if(i===0){
        for(let k=0;k<4;k++){
          const f=hz(notes[k]);
          tone(t,f,5.8,.043,'triangle',.78,0,filter);
          tone(t,f*1.006,5.2,.016,'sawtooth',.95,0,filter)
        }
        tone(t,hz(notes[0]-12),4.8,.115,'sine',.24,0,music);
        tone(t,104,.85,.18,'sine',.01,35,music);noise(t,.65,.087,148,56,music)
      }
      if(i===4||i===7&&bar%2)tone(t,89,.61,.12,'sine',.01,39,music);
      if(i%2===0){
        const n=melody[bar][i/2];
        if(n){
          tone(t,hz(n),2.6,.05,'sine',.03,0,music,.4);
          tone(t,hz(n)*2.01,1.37,.017,'sine',.018,0,music,.6);
          tone(t,hz(n)*3.96,.6,.006,'triangle',.011,0,music,.32)
        }
      }
      if(i!==4&&i!==7)tone(t,hz(notes[[0,1,2,1,3,2,1,2][i]]),.77,.027,'square',.065,0,filter,.07);
      next+=.43;beat++;
    }
  }
  function unlock(){
    if(!ctx)try{
      ctx=new(window.AudioContext||window.webkitAudioContext)();
      const limiter=ctx.createDynamicsCompressor();limiter.threshold.value=-16;limiter.knee.value=12;limiter.ratio.value=4;
      mix=ctx.createGain();mix.gain.value=muted?0:.67;mix.connect(limiter);limiter.connect(ctx.destination);
      music=ctx.createGain();music.gain.value=.73;music.connect(mix);
      filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=455;filter.Q.value=.4;filter.connect(music);
      delay=ctx.createDelay(2);delay.delayTime.value=.645;let back=ctx.createGain();back.gain.value=.37;delay.connect(back);back.connect(delay);delay.connect(music);
      hiss=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);let d=hiss.getChannelData(0);
      for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
      setInterval(sequence,85);
    }catch(e){ctx=null;return}
    if(ctx.state==='suspended')ctx.resume().then(sequence).catch(()=>{});
  }
  function fx(name){
    if(!ctx||muted)return;
    let t=ctx.currentTime;
    const n=(f,d,v,type,end,off=0)=>tone(t+off,f,d,v,type,.007,end);
    switch(name){
      case 'move':noise(t,.095,.052,200,72);break;
      case 'swing':noise(t,.25,.39,3600,210);n(400,.15,.059,'triangle',76);break;
      case 'hit':noise(t,.17,.43,1200,84);n(179,.24,.24,'sine',34);n(983,.2,.07,'triangle',685);break;
      case 'hurt':noise(t,.33,.38,380,68);n(156,.4,.13,'sawtooth',47);n(83,.5,.18,'sine',28);break;
      case 'rat':n(1410,.17,.047,'triangle',580);n(1780,.13,.05,'triangle',680,.087);break;
      case 'throw':noise(t,.5,.24,450,2100);n(244,.38,.075,'triangle',800);break;
      case 'warn':n(126,.26,.12,'triangle',203);noise(t,.21,.105,130,430);break;
      case 'coin':n(880,.25,.085,'sine');n(1320,.34,.081,'sine',0,.075);break;
      case 'chest':noise(t,.27,.18,170,77);[62,69,74,77].forEach((m,i)=>n(hz(m),.65,.098,'triangle',0,.082*i));break;
      case 'heal':[65,69,72,77].forEach((m,i)=>n(hz(m),.75,.1,'sine',0,.08*i));break;
      case 'bag':n(470,.17,.08,'triangle');n(627,.27,.08,'triangle',0,.09);break;
      case 'fail':[50,45,41,38].forEach((m,i)=>n(hz(m),1.54,.13,'triangle',0,i*.22));break;
      case 'win':[50,57,62,65,69,74].forEach((m,i)=>n(hz(m),1.7,.10,'triangle',0,i*.14));break;
      case 'start':noise(t,.48,.28,1800,6700);[293.66,440,880].forEach((f,i)=>n(f,1,.08,'sine',0,i*.055));break;
      case 'menu':n(390,.16,.08,'triangle',511);break;
      // Map-wide planar rift hint: bright rising bell fanfare with echoes, unmistakable over the music
      case 'anomaly':[76,83,88,83,88,91].forEach((m,i)=>{n(hz(m),.9,.16,'triangle',0,i*.11);n(hz(m)*2,.5,.05,'sine',0,i*.11+.02);});noise(t,.7,.08,2400,7000);break;
      case 'secret':[72,79,84,91,96].forEach((m,i)=>{n(hz(m),1.1,.15,'sine',0,i*.13);n(hz(m)*3,.35,.03,'triangle',0,i*.13+.03);});n(hz(60),1.6,.07,'triangle',0,.65);break;
      case 'slot':[60,64,67,72,76,79,84].forEach((m,i)=>{n(hz(m),1.2,.12,'triangle',0,i*.09);n(hz(m+12),.7,.04,'sine',0,i*.09);});break;
      case 'vanish':noise(t,.6,.16,1800,200);[79,74,69].forEach((m,i)=>n(hz(m),.5,.06,'sine',0,i*.1));break;
      case 'door':noise(t,.3,.16,240,90);n(196,.35,.07,'triangle',147);break;
      case 'tremor':noise(t,.45,.4,160,40);n(70,.5,.2,'sine',30);break;
      case 'buff':noise(t,.35,.1,900,5200);[67,72,76,84].forEach((m,i)=>{n(hz(m),.55,.1,'triangle',0,i*.06);n(hz(m)*2,.3,.03,'sine',0,i*.06);});break;
      case 'sting':noise(t,1.1,.22,90,2400);n(hz(38),1.9,.2,'sawtooth',hz(36));n(hz(45),1.9,.12,'sawtooth',hz(43));n(hz(50),1.6,.1,'square',0,.0);[62,61,58,57].forEach((m,i)=>n(hz(m),.5,.12,'triangle',0,.5+i*.24));n(60,1.6,.34,'sine',28,.05);break;
      case 'phase':noise(t,.6,.25,3000,120);n(hz(36),.9,.2,'sawtooth',hz(31));n(hz(55),.5,.1,'square',hz(48),.1);n(70,.7,.3,'sine',28);break;
      case 'bossdown':noise(t,.9,.3,2800,90);[50,57,62,66,69,74,78].forEach((m,i)=>n(hz(m),1.9,.1,'triangle',0,.15+i*.12));n(hz(38),1.8,.2,'sine',0,.1);break;
      case 'ward':[55,62,67].forEach((m,i)=>n(hz(m),.6,.07,'triangle',0,i*.06));break;
    }
  }
  function start(){unlock();playing=true;dim=false;if(ctx){music.gain.setTargetAtTime(.73,ctx.currentTime,.12);next=ctx.currentTime+.04;beat=0;sequence()}}
  function damp(quiet){dim=quiet;if(ctx)music.gain.setTargetAtTime(dim?.24:.73,ctx.currentTime,.12)}
  function mute(value){muted=value;unlock();if(ctx)mix.gain.setTargetAtTime(muted?0:.67,ctx.currentTime,.03)}
  function suspend(){if(ctx&&ctx.state==='running')ctx.suspend().catch(()=>{})}
  return{fx,unlock,start,mute,damp,suspend}
})();
