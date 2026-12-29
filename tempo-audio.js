// Music starts only after a user gesture. Preferences stay on this device.
(() => {
  const defaults={musicVolume:0.35,effectsVolume:0.45,effects:true,autoWorkout:false,track:0};
  let prefs={...defaults};
  try{prefs={...defaults,...JSON.parse(localStorage.getItem('tempo-audio')||'{}')}}catch{}
  const music=new Audio();music.preload='none';
  let tracks=[],context=null,musicGain=null,fxGain=null,fxBuffer=null,source=null,manual=false,autoPlaying=false,lastPhase='',lastCount='';
  const cacheName='tempo-music-v1';
  const save=()=>{try{localStorage.setItem('tempo-audio',JSON.stringify(prefs))}catch{}};
  const clamp=x=>Math.max(0,Math.min(1,Number(x)||0));
  function volumes(){
    if(musicGain){music.volume=1;musicGain.gain.value=clamp(prefs.musicVolume)}
    else music.volume=clamp(prefs.musicVolume);
    if(fxGain)fxGain.gain.value=clamp(prefs.effectsVolume);
  }
  function unlock(){
    try{
      if(!context){
        const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
        context=new AC();musicGain=context.createGain();fxGain=context.createGain();
        context.createMediaElementSource(music).connect(musicGain).connect(context.destination);
        fxGain.connect(context.destination);volumes();
        fetch('./assets/audio/ui/chime.wav').then(r=>r.arrayBuffer()).then(b=>context.decodeAudioData(b)).then(b=>fxBuffer=b).catch(()=>{});
      }
      if(context.state==='suspended')context.resume().catch(()=>{});
    }catch{volumes()}
  }
  document.addEventListener('pointerdown',unlock,{capture:true,passive:true});
  document.addEventListener('keydown',unlock,{capture:true});
  function cue(kind){
    if(!prefs.effects||!fxBuffer||!context||context.state!=='running')return;
    const patterns={tick:[1.25],start:[0.85,1.08],rest:[0.70],complete:[0.82,1,1.22]};
    const rates=patterns[kind]||[];const now=context.currentTime;
    rates.forEach((rate,i)=>{
      const s=context.createBufferSource(),g=context.createGain();
      s.buffer=fxBuffer;s.playbackRate.value=rate;
      const start=now+i*.20,duration=kind==='tick'?.14:kind==='rest'?.75:.32;
      g.gain.setValueAtTime(.001,start);
      g.gain.exponentialRampToValueAtTime(.75,start+.012);
      g.gain.exponentialRampToValueAtTime(.001,start+duration);
      s.connect(g).connect(fxGain);s.start(start,.045);s.stop(start+duration);
    });
  }
  function updateButtons(){
    document.querySelectorAll('[data-audio-play]').forEach(b=>b.textContent=music.paused?'▶ Играть':'Ⅱ Пауза');
    const label=document.querySelector('[data-audio-title]');
    if(label)label.textContent=tracks[prefs.track]?.title||'Музыка';
  }
  function start(index=prefs.track,isAuto=false){
    if(!tracks.length)return;
    unlock();prefs.track=(Number(index)+tracks.length)%tracks.length;
    const t=tracks[prefs.track];if(!t)return;
    if(!music.src||!music.src.endsWith(t.src))music.src='./'+t.src;
    save();autoPlaying=isAuto;volumes();
    music.play().catch(()=>{updateButtons();if(typeof toast==='function')toast('Нажми «Играть», чтобы включить музыку.')});
    updateButtons();
  }
  function pause(){music.pause();autoPlaying=false;updateButtons()}
  music.addEventListener('play',updateButtons);
  music.addEventListener('pause',updateButtons);
  music.addEventListener('ended',()=>start(prefs.track+1,autoPlaying));
  music.addEventListener('error',()=>{updateButtons();if(typeof toast==='function')toast('Трек недоступен. Проверь интернет или выбери сохранённый трек.')});
  fetch('./tempo-playlist.json').then(r=>r.json()).then(t=>{tracks=t;if(!tracks[prefs.track])prefs.track=0;updateButtons()}).catch(()=>{});
  const slider=(key,label)=>'<label class="audio-slider">'+label+' <output data-audio-output="'+key+'">'+Math.round(clamp(prefs[key])*100)+'%</output><input type="range" min="0" max="100" value="'+Math.round(clamp(prefs[key])*100)+'" data-audio-pref="'+key+'"></label>';
  function audioSettings(){
    return '<section class="section card"><h2>Музыка и звуки</h2><p class="muted">22 инструментальных трека и сигналы этапов.</p>'+
      '<div class="row"><button class="primary" data-audio-open>Открыть плеер</button></div>'+
      slider('musicVolume','Громкость музыки')+
      '<label class="audio-check"><input type="checkbox" data-audio-pref="autoWorkout" '+(prefs.autoWorkout?'checked':'')+'> Музыка при старте тренировки</label>'+
      '<label class="audio-check"><input type="checkbox" data-audio-pref="effects" '+(prefs.effects?'checked':'')+'> Сигналы этапов</label>'+
      slider('effectsVolume','Громкость сигналов')+
      '<p class="note">Сигналы отмечают отсчёт, старт, отдых и завершение. Музыка включается после касания экрана.</p></section>';
  }
  function player(){
    if(typeof showModal!=='function')return;
    showModal('<p class="eyebrow">ЗВУКОВОЕ ОФОРМЛЕНИЕ</p><h2>Плеер «Темп»</h2>'+
      '<p data-audio-title>'+esc(tracks[prefs.track]?.title||'Музыка')+'</p>'+
      '<label>Трек<select data-audio-track>'+tracks.map((t,i)=>'<option value="'+i+'" '+(i===prefs.track?'selected':'')+'>'+esc(t.title)+' · '+esc(t.author)+'</option>').join('')+'</select></label>'+
      '<div class="row"><button class="secondary" data-audio-prev aria-label="Предыдущий трек">⏮</button>'+
      '<button class="primary" data-audio-play>'+(music.paused?'▶ Играть':'Ⅱ Пауза')+'</button>'+
      '<button class="secondary" data-audio-next aria-label="Следующий трек">⏭</button></div>'+
      slider('musicVolume','Громкость музыки')+
      '<div class="row"><button class="secondary" data-audio-save>Сохранить текущий трек офлайн</button></div>'+
      '<p class="note" data-audio-status>Для первого воспроизведения нужен интернет.</p>');
  }
  window.audioSettings=audioSettings;
  document.addEventListener('input',e=>{
    const key=e.target.dataset.audioPref;if(!key||!Object.hasOwn(defaults,key))return;
    prefs[key]=e.target.type==='checkbox'?e.target.checked:clamp(Number(e.target.value)/100);
    document.querySelectorAll('[data-audio-output="'+key+'"]').forEach(o=>o.textContent=Math.round(prefs[key]*100)+'%');
    volumes();save();
  });
  document.addEventListener('change',e=>{
    if(e.target.matches('[data-audio-track]')){
      const wasPlaying=!music.paused;const n=Number(e.target.value);
      if(wasPlaying)start(n);else{prefs.track=n;music.removeAttribute('src');music.load();save();updateButtons()}
    }
  });
  document.addEventListener('click',async e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.matches('[data-audio-open]')){player();return}
    if(b.matches('[data-audio-play]')){music.paused?start():pause();return}
    if(b.matches('[data-audio-prev],[data-audio-next]')){start(prefs.track+(b.hasAttribute('data-audio-next')?1:-1));player();return}
    if(b.matches('[data-audio-save]')){
      const status=document.querySelector('[data-audio-status]');
      try{
        const t=tracks[prefs.track];if(!t)throw Error();
        if(status)status.textContent='Сохраняем трек…';
        const response=await fetch('./'+t.src);if(!response.ok||response.status!==200)throw Error();
        await (await caches.open(cacheName)).put('./'+t.src,response);
        if(status)status.textContent='Трек сохранён для офлайн-прослушивания.';
      }catch{if(status)status.textContent='Не удалось сохранить. Проверь сеть и свободное место.'}
    }
  });
  // Capture the initiating gesture before the workout changes screens.
  document.addEventListener('click',e=>{
    if(prefs.autoWorkout&&music.paused&&e.target.closest('[data-action="start"],[data-action="start-calm"],[data-action="start-custom"],[data-action="resume"]'))start(prefs.track,true);
  },true);
  window.audioRender=(screen,active)=>{
    const nav=document.querySelector('.workout-nav');
    if(screen==='session'&&nav&&!nav.querySelector('[data-audio-open]')){
      const b=document.createElement('button');b.className='secondary end-session audio-toggle';
      b.dataset.audioOpen='';b.setAttribute('aria-label','Музыка');b.textContent='♫';nav.prepend(b);
    }
    const phase=screen==='session'&&active?(active.readyAt?'ready':active.stage==='rest'?'rest':'work'):'outside';
    if(phase!==lastPhase){
      if(phase==='rest')cue('rest');
      else if(phase==='work'&&(lastPhase==='ready'||lastPhase==='rest'))cue('start');
      else if(phase==='outside'&&lastPhase!=='outside'&&screen==='calendar'){cue('complete');if(autoPlaying)pause()}
      lastPhase=phase;lastCount='';
    }
  };
  setInterval(()=>{
    const el=document.querySelector('#ready-count');if(!el){lastCount='';return}
    if(el.textContent!==lastCount){lastCount=el.textContent;cue('tick')}
  },100);
  document.addEventListener('DOMContentLoaded',()=>{
    const menu=document.querySelector('#menu-toggle');if(!menu)return;
    const b=document.createElement('button');b.className='menu-toggle audio-toggle';b.dataset.audioOpen='';b.setAttribute('aria-label','Музыка');b.textContent='♫';menu.before(b);
  });
})();
