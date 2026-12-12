const stepSound=(()=>{
  const button=document.getElementById('step-sound');
  const status=document.getElementById('sound-status');
  const AudioContext=window.AudioContext||window.webkitAudioContext;
  let context,bus,texture;
  let enabled=false,request=0,lastStep=-Infinity;

  function initialize(){
    context=new AudioContext();
    bus=context.createGain();
    bus.gain.value=0;
    bus.connect(context.destination);
    texture=context.createBuffer(1,Math.ceil(context.sampleRate*.25),context.sampleRate);
    const data=texture.getChannelData(0);
    let seed=907;
    for(let i=0;i<data.length;i++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      data[i]=seed/2147483648-1;
    }
  }

  async function toggle(){
    const revision=++request;
    enabled=!enabled;
    button.setAttribute('aria-pressed',String(enabled));
    status.textContent='';
    if(!enabled){
      bus?.gain.setTargetAtTime(0,context.currentTime,.008);
      return;
    }
    try{
      if(!context)initialize();
      if(context.state!=='running')await context.resume();
      if(revision!==request)return;
      bus.gain.setTargetAtTime(.62,context.currentTime,.008);
      lastStep=-Infinity;
    }catch{
      if(revision!==request)return;
      enabled=false;
      button.setAttribute('aria-pressed','false');
      status.textContent='Звук недоступен. Можно повторить попытку.';
    }
  }

  function envelope(source,at,length,volume){
    const gain=context.createGain();
    gain.gain.setValueAtTime(.0001,at);
    gain.gain.exponentialRampToValueAtTime(volume,at+.006);
    gain.gain.exponentialRampToValueAtTime(.0001,at+length);
    source.connect(gain);
    gain.connect(bus);
  }

  function noise(at,length,frequency,volume,offset=0){
    const source=context.createBufferSource();
    source.buffer=texture;
    const filter=context.createBiquadFilter();
    filter.type='bandpass';
    filter.frequency.value=frequency;
    filter.Q.value=.75;
    source.connect(filter);
    envelope(filter,at,length,volume);
    source.start(at,offset,length);
  }

  function thud(at,length,from,to,volume){
    const source=context.createOscillator();
    source.frequency.setValueAtTime(from,at);
    source.frequency.exponentialRampToValueAtTime(to,at+length);
    envelope(source,at,length,volume);
    source.start(at);
    source.stop(at+length);
  }

  function play(contact,lens,snow){
    if(!enabled||context?.state!=='running'||contact.up||document.hidden)return;
    const now=context.currentTime;
    if(now-lastStep<.085)return;
    lastStep=now;
    const at=now+.004;
    const boot=contact.who==='hand'&&lens==='boot';
    const level=boot?1:.66;
    const density=Math.min(1,contact.total/7);
    thud(at,.075,boot?135:185,boot?53:92,level*.12);
    if(contact.puddle>.2){
      const splashFrequency=720+Math.min(585,contact.puddle*135);
      noise(at,.14,splashFrequency,.37*level);
      noise(at+.037,.09,1490,.19*level,.11);
    }else if(contact.dom){
      noise(at,.065,boot?2350:1700,level*(.22+.15*density));
      noise(at+.027,.047,boot?3100:2430,level*(.12+.14*density),.12);
      noise(at+.051,.058,boot?1850:1300,.11*level,.16);
    }else{
      noise(at,snow ? .115 : .064,snow ? 1020 : 510,level*(snow ? .26 : .14));
    }
    if(!boot&&contact.newly.length)thud(at+.052,.09,490,300,.055);
  }

  if(AudioContext)button.addEventListener('click',toggle);
  else{
    button.disabled=true;
    status.textContent='В этом браузере звук шагов недоступен.';
  }
  return {play};
})();
