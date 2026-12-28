'use strict';
const $=s=>document.querySelector(s), main=$('#main');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const uid=()=>crypto.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
const navs=[['home','Главная'],['plans','Планы'],['library','Библиотека'],['calendar','Календарь'],['settings','Настройки']];
const letters=['А','Б','В'], keys={'А':'a','Б':'b','В':'v'}, titles={'А':'Грудь и плечи','Б':'Спина и руки','В':'Ноги и верх тела'};
const cover={'А':'assets/tempo/plan-1.jpg','Б':'assets/tempo/plan-2.jpg','В':'assets/tempo/plan-3.jpg'};
const calmCover={yoga:'assets/tempo/yoga.jpg',shoulders:'assets/tempo/shoulders.jpg',legs:'assets/tempo/legs.jpg'};
let program,visuals,muscles,db,state,screen='home',duration='30',filter='',groupFilter='',equipmentFilter='',monthOffset=0,selectedPlan=null,frameIndex=0,installEvent=null,clockId=null,offlineReady=false;
const fresh=()=>({version:1,revision:0,queue:'А',history:[],custom:[],active:null});
function openDb(){return new Promise((resolve,reject)=>{const r=indexedDB.open('training-pwa-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('state');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('База занята другой вкладкой'));});}
function read(){return new Promise((resolve,reject)=>{const r=db.transaction('state').objectStore('state').get('main');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});}
function persist(){return new Promise((resolve,reject)=>{
 const t=db.transaction('state','readwrite'),store=t.objectStore('state'),r=store.get('main');let revision;
 r.onsuccess=()=>{const current=r.result?.revision||0;if(current!==(state.revision||0)){t.abort();return}
  revision=current+1;store.put({...structuredClone(state),revision},'main')};
 t.oncomplete=()=>{state.revision=revision;resolve()};t.onerror=()=>reject(t.error);t.onabort=()=>reject(Error('conflict or storage failure'));
});}
let writeChain=Promise.resolve();
function save(){const job=writeChain.then(async()=>{try{await persist();return true}catch(e){
 const current=await read().catch(()=>null);if(current){state=current;render()}
 toast('Не удалось сохранить. Возможно, данные изменились в другой вкладке.');return false}});
 writeChain=job.catch(()=>false);return job;}
function toast(s){$('#toast').textContent=s;clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('#toast').textContent='',4500)}
function button(text,action,value='',cls='secondary'){return '<button class="'+cls+'" data-action="'+action+'" data-value="'+esc(value)+'">'+esc(text)+'</button>'}
function pic(src,cls='exercise',alt=''){return '<img class="'+cls+'" src="./'+esc(src.replace(/^\//,''))+'" alt="'+esc(alt)+'" loading="lazy">'}
function heading(k,t,desc=''){return '<div class="intro"><p class="eyebrow">'+esc(k)+'</p><h1>'+esc(t)+'</h1><p class="muted">'+esc(desc)+'</p></div>'}
function section(t,body){return '<section class="section"><div class="section-head"><h2>'+esc(t)+'</h2></div>'+body+'</section>'}
function rowsFor(l,d){return program.variants[keys[l]+'-'+d]||[]}
function exName(id){return program.exercise_texts[id]?.name||id}
function art(id){return visuals.items.find(x=>x.id===id)}
function coverCard(title,src,sub,action,value){return '<article class="cover">'+pic(src,'','')+'<div class="cover-copy"><p class="eyebrow">'+esc(sub)+'</p><h3>'+esc(title)+'</h3>'+button('Открыть',action,value)+'</div></article>'}
function durationButtons(){return ['15','30','full'].map(d=>button(d==='full'?'45–60 минут':d+' минут','duration',d,'choice '+(duration===d?'selected':''))).join('')}
function home(){
 const l=state.queue, active=state.active;
 return heading('ЛИЧНЫЙ ПЛАН','Сегодня','Выбери длительность занятия.')+
 '<article class="hero">'+pic(cover[l],'','Обложка плана '+l)+'<div class="hero-copy"><p class="eyebrow">СИЛОВАЯ · БЛИЖАЙШИЙ ПЛАН</p><h2>'+l+' · '+titles[l]+'</h2><p class="muted">Дома · очередь А → Б → В</p><div class="row">'+durationButtons()+'</div><div class="row">'+(active?button('Продолжить занятие','resume','','primary'):button('Начать тренировку','start',l,'primary'))+button('Состав и карта','plan',l)+'</div></div></article>'+
 section('План в движении','<div class="rail">'+letters.map(x=>coverCard(x+' · '+titles[x],cover[x],'СИЛОВОЙ ПЛАН','plan',x)).join('')+'</div>')+
 section('Размяться или восстановиться','<div class="rail">'+program.calm_programs.map(x=>coverCard(x.name,calmCover[x.id],Math.round(x.duration_seconds/60)+' минут','calm',x.id)).join('')+'</div>');
}
function mapHtml(ids=[],back=false){
 const src=back?'assets/muscle-map/male-back.svg':'assets/muscle-map/male-front.svg';
 return '<div class="map" data-map="'+esc(ids.join(','))+'">'+pic(src,'body-map',back?'Вид сзади':'Вид спереди')+'</div><p class="note">'+esc(ids.map(x=>muscles.groups[x]?.name||x).join(' · ')||'Группы указаны ориентировочно.')+'</p>';
}
function plans(){
 return heading('КАТАЛОГ','Планы тренировок','Выбирай готовый план или собери свой.')+
 '<div class="row">'+durationButtons()+button('Создать свой план','builder')+'</div><div class="grid">'+
 letters.map(x=>coverCard(x+' · '+titles[x],cover[x],'СИЛОВОЙ ПЛАН','plan',x)).join('')+
 program.calm_programs.map(x=>coverCard(x.name,calmCover[x.id],'СПОКОЙНЫЙ КОМПЛЕКС','calm',x.id)).join('')+
 state.custom.map(x=>'<article class="card"><h3>'+esc(x.name)+'</h3><div class="row">'+button('Открыть','custom',x.id)+button('Удалить','delete-custom',x.id)+'</div></article>').join('')+'</div>';
}
function library(){
 const q=filter.toLocaleLowerCase('ru');
 const allRows=Object.values(program.variants).flat();
 const entries=visuals.items.filter(x=>{
  if(!(x.name+' '+x.id).toLocaleLowerCase('ru').includes(q))return false;
  const g=muscles.exercises[x.id];
  if(groupFilter&&![...(g?.primary||[]),...(g?.supporting||[])].some(id=>muscles.groups[id]?.family===groupFilter))return false;
  const row=allRows.find(r=>r.exercise_id===x.id);
  if(equipmentFilter==='dumbbells'&&!row?.dumbbells)return false;
  if(equipmentFilter==='body'&&(!row||row.dumbbells))return false;
  return true;
 });
 return heading('БИБЛИОТЕКА','Упражнения','Статичные кадры начала и конца. Техника и инвентарь — в карточке.')+
 '<div class="toolbar"><input id="search" aria-label="Поиск упражнения" placeholder="Поиск упражнения" value="'+esc(filter)+'">'+
 '<select id="group-filter" aria-label="Группа мышц"><option value="">Все мышцы</option>'+Object.entries({chest:'Грудь',shoulders:'Плечи',arms:'Руки',back:'Спина',core:'Корпус',legs:'Ноги'}).map(([v,n])=>'<option value="'+v+'" '+(v===groupFilter?'selected':'')+'>'+n+'</option>').join('')+'</select>'+
 '<select id="equipment-filter" aria-label="Инвентарь"><option value="">Весь инвентарь</option><option value="dumbbells" '+(equipmentFilter==='dumbbells'?'selected':'')+'>Гантели</option><option value="body" '+(equipmentFilter==='body'?'selected':'')+'>Без гантелей</option></select></div><div class="grid" id="lib-grid">'+
 entries.map(x=>'<article class="card">'+(x.frames[0]?pic(x.frames[0].src,'exercise',x.name):'')+'<h3>'+esc(x.name)+'</h3><p class="muted">'+esc(program.exercise_texts[x.id]?.technique||'Спокойный комплекс · инструкция в карточке')+'</p>'+button('Открыть кадры','exercise',x.id)+'</article>').join('')+'</div>';
}
function showModal(html){$('#modal-content').innerHTML=html;if(!$('#modal').open)$('#modal').showModal();highlightMaps($('#modal-content'))}
function highlightMaps(root){
 root.querySelectorAll('[data-map]').forEach(async box=>{
  const ids=(box.dataset.map||'').split(',');
  const image=box.querySelector('img');if(!image)return;
  try{const response=await fetch(image.src);const svg=await response.text();if(!svg.startsWith('<svg'))return;
   const doc=new DOMParser().parseFromString(svg,'image/svg+xml'),el=doc.documentElement;
   const style=doc.createElementNS('http://www.w3.org/2000/svg','style');style.textContent='.body-outline{fill:#344553;stroke:#718494;stroke-width:1}.body-seam{fill:none;stroke:#718494;stroke-width:1}.muscle-shape{fill:#465867;stroke:#263541;stroke-width:1}.muscle-region.active .muscle-shape{fill:#ee5964}';
   el.prepend(style);el.querySelectorAll('[data-region]').forEach(g=>g.classList.toggle('active',ids.includes(g.getAttribute('data-region'))));el.setAttribute('height','200');el.setAttribute('width','120');image.replaceWith(document.importNode(el,true));
  }catch{}
 });
}
function exerciseModal(id,index=0){
 const entry=art(id);if(!entry)return;
 const info=program.exercise_texts[id]||program.calm_programs.flatMap(p=>p.steps).find(x=>x.id===id)||{};
 const groups=muscles.exercises[id];const frames=entry.frames||[];frameIndex=index;
 showModal('<p class="eyebrow">КАРТОЧКА УПРАЖНЕНИЯ</p><h2>'+esc(entry.name)+'</h2>'+
 (frames[index]?pic(frames[index].src,'frame',entry.name):'')+
 '<div class="row">'+frames.map((f,i)=>button(frames.length===1?'Удержание':i===0?'Начало':'Конец','frame',id+'|'+i,'choice '+(i===index?'selected':''))).join('')+'</div>'+
 '<p>'+esc(info.technique||info.text||'Сверь положение с описанием комплекса.')+'</p>'+
 (groups?muscleFigures(id):'<p class="note">Зоны для этого упражнения пока не указаны.</p>')+
 '<p class="note">Иллюстрация предварительная. Проверь технику и опоры перед выполнением.</p>');
}
function planModal(l){
 selectedPlan=l;const rows=rowsFor(l,duration),groups=[...new Set(rows.flatMap(r=>muscles.exercises[r.exercise_id]?.primary||[]))];
 showModal('<p class="eyebrow">СОСТАВ ПЛАНА</p><h2>'+esc(l+' · '+titles[l])+'</h2><div class="row">'+durationButtons()+'</div>'+
 mapHtml(groups)+'<div class="row">'+button('Вид спереди','plan-map','front')+button('Вид сзади','plan-map','back')+'</div>'+
 '<ol>'+rows.map(r=>'<li>'+esc(exName(r.exercise_id))+' · '+r.sets+' подход. · '+r.reps_or_seconds+'</li>').join('')+'</ol>'+
 '<div class="row">'+button('Начать этот план','start',l,'primary')+'</div><p class="note">Просмотр не меняет очередь.</p>');
}
function calmModal(id){
 const p=program.calm_programs.find(x=>x.id===id);if(!p)return;
 showModal('<p class="eyebrow">СПОКОЙНЫЙ КОМПЛЕКС · '+Math.round(p.duration_seconds/60)+' МИН</p><h2>'+esc(p.name)+'</h2>'+
 (calmCover[id]?pic(calmCover[id],'calm-cover',p.name):'')+
 '<div class="row">'+button('Начать комплекс','start-calm',id,'primary')+'</div>'+
 '<details class="calm-steps"><summary>Посмотреть '+p.steps.length+' шагов</summary><ol>'+p.steps.map(s=>'<li>'+esc(s.name)+' · '+Math.round(s.seconds/60*10)/10+' мин</li>').join('')+'</ol></details>');
}
function activeRows(a){
 const rows=a.kind==='custom'?(state.custom.find(x=>x.id===a.customId)?.rows||a.rows||[]):rowsFor(a.letter,a.duration);
 return rows.map((r,i)=>{const x=a.overrides?.[i];return x?{...r,exercise_id:x.id,weight_each_kg:x.weight_each_kg,dumbbells:x.dumbbells,reps_or_seconds:x.reps,text:x.text}:r});
}
function startStrength(l,customId=null){
 if(state.active){screen='session';$('#modal').close();render();toast('Продолжено незавершённое занятие');return}
 stepHistory=[];
 const custom=state.custom.find(x=>x.id===customId);
 state.active={id:uid(),kind:custom?'custom':'strength',letter:l||state.queue,customId,rows:custom?.rows||null,duration,stage:custom?'main':'warmup',step:0,row:0,set:0,sets:[],started:Date.now(),readyAt:Date.now()+3000};
 screen='session';$('#modal').close();render();
}
function startCalm(id){
 if(state.active){screen='session';$('#modal').close();render();toast('Продолжено незавершённое занятие');return}
 stepHistory=[];
 state.active={id:uid(),kind:'calm',programId:id,stage:'calm',step:0,started:Date.now(),sets:[],readyAt:Date.now()+3000};
 screen='session';$('#modal').close();render();
}
let sessionPose = {key:'', index:0};
let stepHistory=[];
function rememberStep(){
 const a=state.active;if(!a)return;
 const copy=structuredClone(a);
 if(copy.timerEnd){
  const left=Math.ceil((copy.timerEnd-Date.now())/1000);
  copy.timerRemaining=left>1?left:(copy.stage==='rest'?copy.restSeconds:timedSeconds(copy))||30;
  delete copy.timerEnd;copy.timerPaused=true;
 }
 delete copy.readyAt;
 stepHistory.push(copy);if(stepHistory.length>100)stepHistory.shift();
}
function previousStep(){
 if(screen!=='session'||!state.active||!stepHistory.length)return false;
 const previous=stepHistory.pop();
 if(previous.timerPaused&&previous.timerRemaining){previous.timerEnd=Date.now()+previous.timerRemaining*1000;delete previous.timerPaused;delete previous.timerRemaining}
 state.active=previous;save();render();toast('Предыдущий шаг');return true;
}
function techniqueText(step,a){
 return step.technique||step.text||step.text_by_duration?.[a.duration]||
  step.text_by_letter_and_duration?.[a.letter]?.[a.duration]||'';
}
// Static schematic for warm-up and cooldown steps without a matching illustration.
function stepDiagram(id){
 const poses={
  walk:[[112,38],[111,62],[109,111],[90,88],[74,101],[130,86],[141,67],[91,144],[72,170],[132,137],[151,158]],
  'shoulder-circles':[[112,38],[112,62],[112,111],[87,78],[89,95],[137,78],[135,95],[98,143],[94,173],[126,143],[130,173]],
  'standing-turns':[[112,38],[112,62],[112,111],[88,81],[104,87],[137,81],[120,87],[98,143],[94,173],[126,143],[130,173]],
  'bodyweight-squat':[[119,49],[111,69],[94,108],[132,82],[153,82],[129,76],[150,76],[127,117],[127,172],[110,119],[111,171]],
  'hip-hinge':[[151,47],[136,65],[94,100],[139,91],[140,116],[130,91],[132,116],[103,139],[101,173],[116,140],[119,173]],
  'chest-wall':[[106,38],[106,62],[106,111],[137,70],[163,70],[91,83],[95,101],[96,143],[91,173],[119,143],[125,173]],
  'calf-wall':[[128,39],[124,62],[104,110],[148,72],[166,68],[145,79],[166,74],[126,137],[137,173],[84,141],[65,173]],
  'quad-wall':[[116,38],[116,62],[116,111],[139,72],[164,69],[94,85],[91,126],[111,144],[110,173],[128,140],[105,153]]
 };
 const p=poses[id];if(!p)return '';
 const line=(a,b,w)=>'<path d="M'+p[a].join(' ')+' L'+p[b].join(' ')+'" stroke="#e1e9ef" stroke-width="'+w+'" stroke-linecap="round"/>';
 const wall=id.endsWith('-wall')?'<path d="M173 20 V177" stroke="#718494" stroke-width="4"/>':'';
 const cue=id==='shoulder-circles'?'<path d="M79 69 a13 13 0 1 1 5 20 M145 69 a13 13 0 1 1 5 20" fill="none" stroke="#ee5964" stroke-width="3"/>':
 id==='standing-turns'?'<path d="M78 56 Q112 40 148 56" fill="none" stroke="#ee5964" stroke-width="3"/>':'';
 return '<figure class="step-visual"><svg viewBox="0 0 220 190" role="img" aria-label="Схема положения">'+wall+
 '<path d="M45 178 H180" stroke="#536575" stroke-width="2"/>'+
 [[1,2,18],[1,3,10],[3,4,9],[1,5,10],[5,6,9],[2,7,13],[7,8,11],[2,9,13],[9,10,11]].map(x=>line(...x)).join('')+
 '<circle cx="'+p[0][0]+'" cy="'+p[0][1]+'" r="13" fill="#e1e9ef"/>'+cue+'</svg><figcaption>Схема положения</figcaption></figure>';
}
function sessionVisual(id,key){
 const content=sessionVisualContent(id,key);
 return content?'<div class="workout-media">'+content+'</div>':'';
}
function sessionVisualContent(id,key){
 const warmupArt={walk:'calm.shoulders.01','shoulder-circles':'calm.shoulders.02'};
 const frames=art(warmupArt[id]||id)?.frames||[];
 if(!frames.length)return stepDiagram(id);
 if(sessionPose.key!==key){sessionPose={key,index:0}}
 const index=Math.min(sessionPose.index,frames.length-1);
 return '<figure class="step-visual">'+pic(frames[index].src,'frame','Положение упражнения')+
 '<figcaption>Техника движения</figcaption></figure>'+
 (frames.length>1?'<div class="row pose-switch">'+frames.map((f,i)=>button(i===0?'Начало':i===1?'Конец':'Кадр '+(i+1),'session-pose',String(i),'choice '+(i===index?'selected':''))).join('')+'</div>':'');
}
let currentTechnique='';
function techniqueBlock(text){
 currentTechnique=text||'Следуй описанию упражнения в библиотеке.';
 const first=currentTechnique.match(/^.*?[.!?](?:\s|$)/)?.[0]?.trim()||currentTechnique;
 const brief=first.length>90?first.slice(0,87).replace(/\s+\S*$/,'')+'…':first;
 return '<section class="technique-block"><div><h3>Техника</h3><p>'+esc(brief)+'</p></div>'+
 '<button class="help-button" data-action="tech-help" aria-label="Полная техника выполнения">?</button></section>';
}
function session(){
 const a=state.active;if(!a)return heading('ЗАНЯТИЕ','Нет активного занятия')+button('На главную','nav','home');
 if(a.readyAt&&a.readyAt>Date.now())return '<div class="ready-screen" role="status"><p class="eyebrow">ПРИГОТОВЬСЯ</p><h1>Начинаем программу</h1><div id="ready-count" class="ready-count">'+Math.ceil((a.readyAt-Date.now())/1000)+'</div><p>Первый шаг уже готов</p>'+button('Начать сейчас','ready-skip','','primary')+'</div>';
 const calm=program.calm_programs.find(x=>x.id===a.programId);
 let muscleId=null,body='',title=a.kind==='calm'?calm?.name:a.kind==='custom'?'Свой план':a.letter+' · '+titles[a.letter];
 if(a.stage==='warmup'||a.stage==='cooldown'||a.stage==='calm'){
  const list=a.stage==='warmup'?program.warmup:a.stage==='cooldown'?program.cooldown:calm?.steps||[];
  const step=list[a.step];
  if(!step)return heading('ЗАНЯТИЕ',title||'Занятие')+button('Завершить','finish');
  const seconds=typeof step.seconds==='number'?step.seconds:step.seconds?.[a.duration]||60;
  const id=step.id==='rehearsal'?activeRows(a)[0]?.exercise_id:step.id; muscleId=id;
  body='<p class="eyebrow">'+(a.stage==='warmup'?'РАЗМИНКА':a.stage==='cooldown'?'ЗАВЕРШЕНИЕ':'КОМПЛЕКС')+' · '+(a.step+1)+' / '+list.length+'</p><h2>'+esc(step.name)+'</h2>'+
   sessionVisual(id,a.stage+'-'+a.step)+techniqueBlock(techniqueText(step,a))+
   '<p class="clock" id="clock" data-seconds="'+seconds+'">'+clockText(seconds)+'</p><div class="row">'+button(a.timerPaused?'Продолжить таймер':'Пауза','timer')+button('Следующий шаг','next','','primary')+'</div>';
 }else if(a.stage==='rest'){
  const rows=activeRows(a),r=rows[a.row],stage=a.restNextStage||'main';
  const list=stage==='warmup'?program.warmup:stage==='cooldown'?program.cooldown:stage==='calm'?calm?.steps:null;
  const step=list?.[a.step],id=step?(step.id==='rehearsal'?rows[0]?.exercise_id:step.id):r?.exercise_id;
  const nextName=step?.name||(id?exName(id):'Следующий шаг'),number=step?(a.step+1):(a.row+1),total=list?.length||rows.length;
  const remaining=a.timerEnd?Math.max(0,Math.ceil((a.timerEnd-Date.now())/1000)):a.restSeconds;
  body=(id?sessionVisual(id,'rest-'+a.row+'-'+a.set):'')+
   '<p class="eyebrow">ДАЛЕЕ · '+number+' / '+total+'</p><h2>'+esc(nextName)+'</h2>'+
   '<div class="rest-countdown"><p class="eyebrow">ОТДЫХ</p><p class="clock" id="clock" data-seconds="'+remaining+'" aria-label="Осталось времени">'+clockText(remaining)+'</p>'+
   button('Изменить время отдыха','rest-settings','','rest-adjust')+'</div>'+
   '<div class="row rest-actions">'+button('+20 с','rest-add')+button('Пропустить','next','','primary')+'</div>';
  muscleId=id;
 }else if(a.stage==='main'){
  const rows=activeRows(a),r=rows[a.row];if(!r)return heading('ЗАНЯТИЕ','Основная часть завершена')+button('Продолжить','next','','primary');
  const id=r.exercise_id,info=program.exercise_texts[id]||{}; muscleId=id;
  body='<p class="eyebrow">ОСНОВНАЯ ЧАСТЬ · '+(a.row+1)+' / '+rows.length+'</p><h2>'+esc(a.overrides?.[a.row]?.name||exName(id))+'</h2>'+
   sessionVisual(id,'main-'+a.row+'-'+id)+techniqueBlock(info.technique||r.text)+
   '<p class="note">Подход '+(a.set+1)+' из '+r.sets+' · '+r.reps_or_seconds+' повторов / секунд по плану</p>'+
   '<label>Вес одной гантели, кг<input id="weight" type="number" min="0" max="200" step="0.5" value="'+(r.weight_each_kg||0)+'"></label>'+
   (id==='plank'?'<div class="timed-strength"><p class="clock" id="clock" data-seconds="'+r.reps_or_seconds+'">'+clockText(r.reps_or_seconds)+'</p>'+button(a.timerPaused?'Продолжить таймер':'Пауза','timer')+'</div>':'')+
   '<div class="row session-actions">'+button('Подход выполнен','set','','primary')+button('Ещё','session-more',id)+'</div>';
 }
 if(muscleId&&muscles.exercises[muscleId])body+='<details class="session-muscles"><summary>'+muscleFigures(muscleId,true)+'<span>Какие мышцы работают</span></summary>'+muscleFigures(muscleId)+'</details>';
 const count=a.stage==='warmup'?program.warmup.length:a.stage==='cooldown'?program.cooldown.length:a.stage==='calm'?(calm?.steps.length||1):activeRows(a).length;
 const position=a.stage==='main'||a.stage==='rest'?(a.row||0):(a.step||0);
 const progress=Math.min(100,Math.max(0,(position+1)/Math.max(1,count)*100));
 return '<div class="focus workout-focus"><div class="workout-top"><div><p class="eyebrow">ТЕКУЩЕЕ ЗАНЯТИЕ</p><p class="workout-title">'+esc(title||'Тренировка')+'</p></div><div class="workout-nav">'+
 (stepHistory.length?button('←','previous','','secondary end-session'):'')+button('Завершить','finish-partial','','secondary end-session')+'</div></div><div class="workout-progress" role="progressbar" aria-label="Прогресс текущей части" aria-valuenow="'+Math.round(progress)+'" aria-valuemin="0" aria-valuemax="100"><i style="width:'+progress+'%"></i></div><article class="card workout-panel">'+body+'</article></div>';
}
function clockText(s){return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')}
function timer(){
 const el=$('#clock');if(!el)return;clearInterval(clockId);
 const a=state.active;if(!a)return;
 if(a.timerEnd){a.timerRemaining=Math.max(1,Math.ceil((a.timerEnd-Date.now())/1000));delete a.timerEnd;a.timerPaused=true}
 else{a.timerEnd=Date.now()+(a.timerRemaining||Number(el.dataset.seconds))*1000;delete a.timerPaused;delete a.timerRemaining}
 save();render();
}
function timedSeconds(a){
 if(!a)return 0;
 if(a.stage==='main'){const r=activeRows(a)[a.row];return r?.exercise_id==='plank'?Number(r.reps_or_seconds)||60:0}
 const list=a.stage==='warmup'?program.warmup:a.stage==='cooldown'?program.cooldown:a.stage==='calm'?program.calm_programs.find(x=>x.id===a.programId)?.steps:null;
 const step=list?.[a.step];return step?(typeof step.seconds==='number'?step.seconds:step.seconds?.[a.duration]||60):0;
}
function finishTimedStep(){
 const a=state.active;if(!a?.timerEnd||Date.now()<a.timerEnd)return;
 if(a.stage==='rest'){finishRestIfDue();return}
 if(a.stage==='main'&&activeRows(a)[a.row]?.exercise_id==='plank')advanceSet();
 else next();
 save();render();toast('Время упражнения истекло');
}
function prepareTiming(){
 const a=state.active;if(!a||a.readyAt||a.timerEnd||a.timerPaused||a.stage==='rest')return;
 const seconds=timedSeconds(a);if(seconds>0){a.timerEnd=Date.now()+seconds*1000;save()}
}
function next(){
 const a=state.active;if(!a)return;rememberStep();delete a.timerEnd;delete a.timerPaused;delete a.timerRemaining;
 if(a.stage==='rest'){a.stage=a.restNextStage||'main';delete a.restNextStage;return}
 if(a.stage==='warmup'){a.step++;if(a.step>=program.warmup.length){a.stage='main';a.step=0}return}
 if(a.stage==='cooldown'){a.step++;if(a.step>=Math.min(program.cooldown.length,a.duration==='full'?4:3))complete(false);return}
 if(a.stage==='calm'){a.step++;const p=program.calm_programs.find(x=>x.id===a.programId);if(a.step>=p.steps.length)complete(false);return}
 if(a.stage==='main'&&a.row>=activeRows(a).length){a.stage='cooldown';a.step=0}
}
function nextWithRest(){
 const a=state.active;if(!a)return;
 const previousStage=a.stage;
 next();
 if(state.active!==a||previousStage==='rest'||!['warmup','calm','cooldown'].includes(previousStage))return;
 a.restNextStage=a.stage;a.stage='rest';a.restSeconds=30;a.timerEnd=Date.now()+30000;
}
function adjustRest(seconds,add=false){
 const a=state.active;if(!a||a.stage!=='rest')return;
 const left=a.timerEnd?Math.max(0,Math.ceil((a.timerEnd-Date.now())/1000)):a.restSeconds;
 a.restSeconds=Math.max(1,Math.min(900,add?left+seconds:seconds));
 a.timerEnd=Date.now()+a.restSeconds*1000;
}
function finishRestIfDue(){
 const a=state.active;if(!a||a.stage!=='rest'||!a.timerEnd||Date.now()<a.timerEnd)return false;
 next();save();render();toast('Отдых завершён');return true;
}
function complete(partial){
 const a=state.active;if(!a)return;
 const p=program.calm_programs.find(x=>x.id===a.programId);
 state.history.unshift({id:a.id,date:today(),name:a.kind==='calm'?p?.name:a.kind==='custom'?(state.custom.find(x=>x.id===a.customId)?.name||'Свой план'):a.letter+' · '+titles[a.letter],kind:a.kind,partial,sets:a.sets.length,started:a.started,finished:Date.now()});
 partial=partial||!!a.skipped;
 state.history[0].partial=partial;
 if(a.kind==='strength'&&!partial&&a.letter===state.queue)state.queue=letters[(letters.indexOf(state.queue)+1)%3];
 state.active=null;screen='calendar';toast(partial?'Частичное занятие сохранено':'Занятие сохранено в календаре');
}
function advanceSet(skip=false){
 const a=state.active;if(!a||a.stage!=='main')return;const rows=activeRows(a),r=rows[a.row];if(!r)return;
 if(!skip){const w=Number($('#weight')?.value||0);if(!Number.isFinite(w)||w<0||w>200){toast('Проверь вес');return false}}
 rememberStep();
 delete a.timerEnd;delete a.timerPaused;delete a.timerRemaining;
 if(!skip){const w=Number($('#weight')?.value||0);if(!Number.isFinite(w)||w<0||w>200){toast('Проверь вес');return false}a.sets.push({row:a.row,set:a.set,weight:w});a.set++;}else {a.set=r.sets;a.skipped=true;}
 const rest=r.rest_seconds||60;
 if(a.set>=r.sets){a.row++;a.set=0}
 if(a.row>=rows.length){a.stage='cooldown';a.step=0}
 else if(!skip){a.stage='rest';a.restSeconds=rest;a.timerEnd=Date.now()+rest*1000}
 return true;
}
function calendar(){
 const current=new Date(),now=new Date(current.getFullYear(),current.getMonth()+monthOffset,1),y=now.getFullYear(),m=now.getMonth(),first=(new Date(y,m,1).getDay()-goalPrefs().weekStart+7)%7,days=new Date(y,m+1,0).getDate();
 const prefix=y+'-'+String(m+1).padStart(2,'0')+'-';
 const cells=Array.from({length:first},()=>'<div></div>').join('')+Array.from({length:days},(_,i)=>{
  const date=prefix+String(i+1).padStart(2,'0'),done=state.history.some(x=>x.date===date);
  return '<div class="day '+(done?'done':'')+'">'+(i+1)+(done?' · ●':'')+'</div>';
 }).join('');
 return heading('ИСТОРИЯ','Календарь','Занятия хранятся на этом устройстве.')+
 '<article class="card"><div class="row">'+button('←','month','-1')+'<h2>'+esc(now.toLocaleDateString('ru-RU',{month:'long',year:'numeric'}))+'</h2>'+button('→','month','1')+'</div><div class="calendar">'+Array.from({length:7},(_,i)=>['Вс','Пн','Вт','Ср','Чт','Пт','Сб'][(i+goalPrefs().weekStart)%7]).map(d=>'<div class="muted">'+d+'</div>').join('')+cells+'</div></article>'+
 section('Последние занятия',state.history.length?'<div class="grid">'+state.history.map(x=>'<article class="card"><p class="eyebrow">'+esc(x.date)+'</p><h3>'+esc(x.name)+'</h3><p class="muted">'+(x.partial?'Частично':'Завершено')+'</p></article>').join('')+'</div>':'<p class="muted">Пока нет записей. Заверши первое занятие.</p>');
}
function settings(){
 return heading('ЛИЧНОЕ ПРИЛОЖЕНИЕ','Настройки','Данные хранятся в браузере этого устройства.')+
 '<section class="section card"><h2>Установка</h2><p class="muted">Установи приложение через меню браузера. На iPhone открой Safari → Поделиться → На экран «Домой».</p>'+
 button('Установить приложение','install','','primary')+'<p class="note">Для установки нужен HTTPS или localhost. После первой полной загрузки доступны офлайн-материалы.</p></section>'+
 '<section class="section card"><h2>Резервная копия</h2><p class="muted">Перенеси файл на другое устройство или сохрани на компьютере.</p><div class="row">'+
 button('Скачать копию','export')+'<label class="secondary">Восстановить<input id="import-file" type="file" accept=".json,application/json"></label></div></section>'+
 '<section class="section card"><h2>Хранение</h2><p class="muted">Очистка данных браузера удалит локальную историю. Регулярно сохраняй копию.</p>'+button('Запросить постоянное хранение','persist-storage')+'</section>';
}
function builder(){
 const opts=Object.entries(program.exercise_texts).map(([id,x])=>'<option value="'+esc(id)+'">'+esc(x.name)+'</option>').join('');
 const line=()=>'<div class="builder-row card"><label>Упражнение<select class="build-ex">'+opts+'</select></label><div class="row"><label>Подходы<input class="build-sets" type="number" min="1" max="10" value="2"></label><label>Повторы / секунды<input class="build-reps" type="number" min="1" max="600" value="8"></label></div></div>';
 showModal('<h2>Свой план</h2><label>Название<input id="build-name" maxlength="80" placeholder="Например, короткая тренировка"></label><div id="build-rows">'+line()+'</div><div class="row">'+button('Добавить упражнение','build-add')+button('Сохранить план','build-save','','primary')+'</div>');
}
function closeMenu(){
 const nav=$('#nav'),toggle=$('#menu-toggle');nav.hidden=true;toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-label','Открыть меню');
}
$('#menu-toggle').addEventListener('click',()=>{
 const nav=$('#nav'),toggle=$('#menu-toggle'),open=nav.hidden;
 nav.hidden=!open;toggle.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-label',open?'Закрыть меню':'Открыть меню');
});
document.addEventListener('click',e=>{if(!e.target.closest('#nav,#menu-toggle'))closeMenu()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeMenu()});
function render(){
 clearInterval(clockId);
 if(screen==='session'&&state.active){
  const a=state.active;
  if(a.readyAt&&Date.now()>=a.readyAt){delete a.readyAt;save()}
  if(!a.readyAt)prepareTiming();
 }
 document.body.classList.toggle('in-session',screen==='session');
 $('#nav').innerHTML=navs.map(([id,n])=>'<button data-nav="'+id+'" class="'+(screen===id?'active':'')+'">'+n+'</button>').join('');
 $('#connection').textContent=!navigator.onLine?'Офлайн':offlineReady?'Готово офлайн':'Локальный профиль';
 const views={home,plans,library,calendar,settings,session};
 main.innerHTML=(views[screen]||home)();
 if(screen==='session'&&state.active?.readyAt){
  const end=state.active.readyAt,tick=()=>{const left=Math.max(0,Math.ceil((end-Date.now())/1000));if(!left){clearInterval(clockId);render()}else if($('#ready-count'))$('#ready-count').textContent=left};
  clockId=setInterval(tick,100);tick();return;
 }
 if(screen==='session'&&state.active?.timerPaused&&$('#clock'))$('#clock').textContent=clockText(state.active.timerRemaining||0);
 if(screen==='session'&&state.active?.timerEnd){const el=$('#clock');if(el){const end=state.active.timerEnd;const tick=()=>{el.textContent=clockText(Math.max(0,Math.ceil((end-Date.now())/1000)));if(Date.now()>=end){clearInterval(clockId);finishTimedStep()}};clockId=setInterval(tick,250);tick()}}
}
async function exportBackup(){
 const blob=new Blob([JSON.stringify({format:'training-pwa-backup',version:1,exported:new Date().toISOString(),data:state},null,2)],{type:'application/json'});
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='training-backup-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
function validBackup(b){
 if(b?.format!=='training-pwa-backup'||b.version!==1)return false;
 const d=b.data;return d?.version===1&&letters.includes(d.queue)&&Array.isArray(d.history)&&Array.isArray(d.custom)&&
  d.history.length<100000&&d.custom.length<1000&&d.custom.every(p=>typeof p.name==='string'&&Array.isArray(p.rows)&&p.rows.every(r=>!!program.exercise_texts[r.exercise_id]&&Number.isInteger(r.sets)&&r.sets>0&&r.sets<=10))&&
  (d.active===null||(typeof d.active?.id==='string'&&['strength','custom','calm'].includes(d.active.kind)&&['warmup','main','rest','cooldown','calm'].includes(d.active.stage)));
}
document.addEventListener('change',async e=>{
 if(e.target.id==='group-filter'||e.target.id==='equipment-filter'){
  groupFilter=$('#group-filter').value;equipmentFilter=$('#equipment-filter').value;render();return;
 }
 if(e.target.id!=='import-file')return;
 const file=e.target.files[0];if(!file)return;
 try{if(file.size>20_000_000)throw Error();const b=JSON.parse(await file.text());if(!validBackup(b))throw Error();
  if(!confirm('Заменить локальные данные содержимым резервной копии?'))return;
  const old=state;state={...b.data,revision:old.revision||0};if(!await save()){state=await read().catch(()=>old)||old;return}screen='calendar';render();toast('Копия восстановлена');
 }catch{toast('Файл резервной копии не распознан')}finally{e.target.value=''}
});
let busy=false;
document.addEventListener('click',async e=>{
 const nav=e.target.closest('[data-nav]');if(nav){closeMenu();screen=nav.dataset.nav;if($('#modal').open)$('#modal').close();render();window.scrollTo(0,0);return}
 if(e.target.id==='close-modal'){$('#modal').close();return}
 const b=e.target.closest('[data-action]');if(!b||busy)return;
 const action=b.dataset.action,v=b.dataset.value;let changed=false;
 busy=true;
 try{
  switch(action){
   case 'goal-settings':goalModal();break;
   case 'goal-save':{
    const days=Number(document.querySelector('input[name="goal-days"]:checked')?.value),weekStart=Number($('#goal-start').value);
    if(days>=1&&days<=7&&Number.isInteger(weekStart)&&weekStart>=0&&weekStart<=6){state.goal={days,weekStart};$('#modal').close();changed=true;toast('Цель сохранена')}
    break;
   }
   case 'duration':duration=v;if($('#modal').open&&selectedPlan)planModal(selectedPlan);else render();break;
   case 'nav':closeMenu();screen=v;render();break;
   case 'month':monthOffset=Math.max(-120,Math.min(120,monthOffset+Number(v)));render();break;
   case 'plan':planModal(v);break;
   case 'plan-map':{const rows=rowsFor(selectedPlan,duration),groups=[...new Set(rows.flatMap(r=>muscles.exercises[r.exercise_id]?.primary||[]))];const box=$('#modal-content .map');if(box){const temp=document.createElement('div');temp.innerHTML=mapHtml(groups,v==='back');box.replaceWith(temp.firstElementChild);highlightMaps($('#modal-content'));}break}
   case 'exercise':exerciseModal(v);break;
   case 'frame':{const [id,i]=v.split('|');exerciseModal(id,Number(i));break}
   case 'map-back':{const g=muscles.exercises[v];if(g){const box=$('#modal-content .map'),temp=document.createElement('div');temp.innerHTML=mapHtml([...g.primary,...g.supporting],true);box.replaceWith(temp.firstElementChild);highlightMaps($('#modal-content'));}break}
   case 'calm':calmModal(v);break;
   case 'start':startStrength(v);changed=true;break;
   case 'start-calm':startCalm(v);changed=true;break;
   case 'resume':screen='session';render();break;
   case 'timer':timer();break;
   case 'ready-skip':if(state.active){delete state.active.readyAt;changed=true}break;
   case 'previous':previousStep();break;
   case 'rest-add':adjustRest(20,true);changed=true;break;
   case 'rest-settings':showModal('<h2>Время отдыха</h2><div class="row">'+[30,60,90,120,180].map(n=>button(n+' с','rest-set',String(n))).join('')+'</div>');break;
   case 'rest-set':adjustRest(Number(v));$('#modal').close();changed=true;break;
   case 'tech-help':showModal('<p class="eyebrow">ПОДСКАЗКА</p><h2>Техника выполнения</h2><p class="help-text">'+esc(currentTechnique)+'</p>');break;
   case 'session-more':showModal('<h2>Действия с упражнением</h2><div class="row">'+button('Заменить','replace',v)+button('Пропустить упражнение','skip')+'</div>');break;
   case 'session-pose':sessionPose.index=Number(v);render();break;
   case 'next':nextWithRest();changed=true;break;
   case 'set':if(advanceSet()!==false)changed=true;break;
   case 'skip':if($('#modal').open)$('#modal').close();if(confirm('Пропустить оставшиеся подходы упражнения?')){advanceSet(true);changed=true}break;
   case 'finish-partial':if(confirm('Завершить занятие досрочно и сохранить его как частичное?')){complete(true);changed=true}break;
   case 'finish':complete(false);changed=true;break;
   case 'replace':{
    const choices=program.alternatives[v]?.replace||[];
    showModal('<h2>Замена упражнения</h2>'+(choices.length?choices.map((x,i)=>'<p>'+esc(x.name)+'</p>'+button('Выбрать','choose-replace',v+'|'+i)).join(''):'<p>Для этого упражнения замена не задана.</p>'));break;
   }
   case 'choose-replace':{
    const [id,i]=v.split('|'),choice=program.alternatives[id]?.replace?.[Number(i)],a=state.active;
    if(choice&&a){if(!a.overrides)a.overrides={};a.overrides[a.row]=choice;$('#modal').close();changed=true;}break;
   }
   case 'builder':builder();break;
   case 'build-add':{const rows=$('#build-rows'),copy=rows.firstElementChild.cloneNode(true);rows.append(copy);break}
   case 'build-save':{
    const name=$('#build-name').value.trim(),rows=[...document.querySelectorAll('.builder-row')].map(r=>({exercise_id:r.querySelector('.build-ex').value,sets:Number(r.querySelector('.build-sets').value),reps_or_seconds:Number(r.querySelector('.build-reps').value),weight_each_kg:0,rest_seconds:60}));
    if(!name||!rows.length||rows.length>30||rows.some(r=>!Number.isInteger(r.sets)||r.sets<1||r.sets>10||!Number.isInteger(r.reps_or_seconds)||r.reps_or_seconds<1||r.reps_or_seconds>600)){toast('Проверь название и параметры');break}
    state.custom.push({id:uid(),name,rows});$('#modal').close();screen='plans';changed=true;break;
   }
   case 'custom':{const p=state.custom.find(x=>x.id===v);if(p)showModal('<h2>'+esc(p.name)+'</h2><ol>'+p.rows.map(r=>'<li>'+esc(exName(r.exercise_id))+' · '+r.sets+'</li>').join('')+'</ol>'+button('Начать','start-custom',v,'primary'));break}
   case 'start-custom':startStrength(null,v);changed=true;break;
   case 'delete-custom':if(confirm('Удалить свой план?')){state.custom=state.custom.filter(x=>x.id!==v);changed=true}break;
   case 'export':await exportBackup();break;
   case 'install':if(installEvent){installEvent.prompt();await installEvent.userChoice;installEvent=null}else toast('Используй меню установки браузера. На iPhone — Поделиться → На экран «Домой».');break;
   case 'persist-storage':{const ok=await navigator.storage?.persist?.();toast(ok?'Постоянное хранение разрешено':'Браузер управляет хранением автоматически');break}
  }
  if(changed){await save();render();window.scrollTo(0,0)}
 }catch(err){console.error(err);toast('Не удалось выполнить действие')}
 finally{busy=false}
});
document.addEventListener('input',e=>{if(e.target.id==='search'){const pos=e.target.selectionStart;filter=e.target.value;main.innerHTML=library();const input=$('#search');input.focus();input.setSelectionRange(pos,pos)}});
let swipeStart=null;
document.addEventListener('touchstart',e=>{
 if(screen!=='session'||$('#modal').open||e.touches.length!==1||e.target.closest('input,select,textarea,button,summary')){swipeStart=null;return}
 const t=e.touches[0];swipeStart={x:t.clientX,y:t.clientY};
},{passive:true});
document.addEventListener('touchend',e=>{
 if(!swipeStart)return;const t=e.changedTouches[0],dx=t.clientX-swipeStart.x,dy=t.clientY-swipeStart.y;swipeStart=null;
 if(dx< -70&&Math.abs(dx)>Math.abs(dy)*1.6&&!$('#modal').open)previousStep();
},{passive:true});
document.addEventListener('touchcancel',()=>{swipeStart=null},{passive:true});
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e});
window.addEventListener('online',()=>{$('#connection').textContent='Локальный профиль'});
window.addEventListener('offline',()=>{$('#connection').textContent='Офлайн'});
async function init(){
 try{
  [program,visuals,muscles]=await Promise.all(['program.json','visuals.json','muscles.json'].map(async f=>{const r=await fetch('./'+f);if(!r.ok)throw Error(f);return r.json()}));
  db=await openDb();state=await read()||fresh();render();
  if('serviceWorker'in navigator&&isSecureContext){
   navigator.serviceWorker.register('./sw.js').then(reg=>{
    const watch=worker=>{if(!worker)return;worker.addEventListener('statechange',()=>{if(worker.state==='redundant'&&!offlineReady)toast('Не удалось загрузить офлайн-материалы. Проверь свободное место и сеть.')})};
    watch(reg.installing);reg.addEventListener('updatefound',()=>watch(reg.installing));
    return navigator.serviceWorker.ready;
   }).then(()=>{offlineReady=true;$('#connection').textContent=navigator.onLine?'Готово офлайн':'Офлайн'}).catch(()=>toast('Офлайн-режим недоступен'));
  }
 }catch(e){main.innerHTML='<h2>Не удалось открыть приложение</h2><p>Проверь доступ к локальному хранилищу и перезагрузи страницу.</p>';console.error(e)}
}
init();


function goalPrefs(){
 const g=state.goal||{};
 return {days:Number.isInteger(g.days)&&g.days>=1&&g.days<=7?g.days:3,
         weekStart:Number.isInteger(g.weekStart)&&g.weekStart>=0&&g.weekStart<=6?g.weekStart:1};
}
function tempoWeek(){
 const g=goalPrefs(),now=new Date(),start=new Date(now.getFullYear(),now.getMonth(),now.getDate()-(now.getDay()-g.weekStart+7)%7);
 const names=['Вс','Пн','Вт','Ср','Чт','Пт','Сб'];
 const dateKey=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
 const week=Array.from({length:7},(_,i)=>{const d=new Date(start);d.setDate(d.getDate()+i);return {n:names[d.getDay()],d,key:dateKey(d)}});
 const done=new Set(state.history.filter(x=>!x.partial&&week.some(d=>d.key===x.date)).map(x=>x.date)).size;
 return '<div class="tempo-week"><button class="tempo-goal-open" data-action="goal-settings" aria-label="Изменить цель на неделю"><b>Цель на неделю</b><span>'+done+' / '+g.days+' <i aria-hidden="true">✎</i></span></button><div class="tempo-days">'+
 week.map(d=>'<button data-nav="calendar" class="'+(d.key===today()?'today ':'')+(state.history.some(x=>x.date===d.key&&!x.partial)?'done':'')+'"><small>'+d.n+'</small><b>'+d.d.getDate()+'</b></button>').join('')+'</div></div>';
}
function goalModal(){
 const g=goalPrefs();
 showModal('<p class="eyebrow">НАСТРОЙКА</p><h2>Цель на неделю</h2><p class="muted">Выбери, сколько дней в неделю планируешь тренироваться. Несколько занятий за день считаются одним днём.</p>'+
 '<fieldset class="goal-field"><legend>Тренировочных дней</legend><div class="goal-options">'+
 Array.from({length:7},(_,i)=>'<label><input type="radio" name="goal-days" value="'+(i+1)+'" '+(g.days===i+1?'checked':'')+'><span>'+(i+1)+'</span></label>').join('')+'</div></fieldset>'+
 '<label class="goal-start">Первый день недели<select id="goal-start">'+['Воскресенье','Понедельник','Вторник','Среда','Четверг','Пятница','Суббота'].map((n,i)=>'<option value="'+i+'" '+(g.weekStart===i?'selected':'')+'>'+n+'</option>').join('')+'</select></label>'+
 '<div class="row">'+button('Сохранить','goal-save','','primary')+'</div>');
}
function home(){
 const l=state.queue,active=state.active;
 const first=Object.keys(program.exercise_texts).filter(id=>visuals.items.some(x=>x.id===id)).slice(0,5);
 const recommendations=first.map(id=>{const a=art(id);return '<button class="tempo-rec" data-action="exercise" data-value="'+esc(id)+'">'+
 (a?.frames?.[0]?pic(a.frames[0].src,'',''): '')+'<span><b>'+esc(exName(id))+'</b><small>Техника упражнения</small></span><i>›</i></button>'}).join('');
 return '<div class="tempo-home"><div class="intro"><p class="eyebrow">ДОМАШНИЕ ТРЕНИРОВКИ</p><h1>Сегодня</h1></div>'+
 '<button class="tempo-search" data-nav="library"><span aria-hidden="true">⌕</span> Найти упражнение</button>'+tempoWeek()+
 '<div class="section-head"><h2>Программы</h2>'+button('Все планы','nav','plans','link')+'</div>'+
 '<div class="tempo-carousel">'+letters.map(x=>'<article class="tempo-program" style="background-image:url('+cover[x]+')"><div><p class="eyebrow">ПЛАН '+x+' · СИЛОВАЯ</p><h3>'+titles[x]+'</h3><p>Дома · '+rowsFor(x,duration).length+' упражнений</p></div><div class="row">'+
 button(active&&x===l?'Продолжить':'Начать',''+(active&&x===l?'resume':'start'),x,'primary')+button('Подробнее','plan',x,'secondary')+'</div></article>').join('')+'</div>'+
 section('Размяться или восстановиться','<div class="rail">'+program.calm_programs.map(x=>coverCard(x.name,calmCover[x.id],Math.round(x.duration_seconds/60)+' минут','calm',x.id)).join('')+'</div>')+
 section('Упражнения','<div class="tempo-recs">'+recommendations+'</div>')+'</div>';
}

// Anatomical illustration overlays use the same coordinates as the two portraits.
const figurePaths={
 front:{
  chest:"M245 187 Q277 176 322 194 L322 264 Q281 278 246 254 Q230 233 245 187Z",
  "front-delts":"M185 200 Q202 179 242 187 Q231 209 242 250 Q213 273 184 253 Q173 230 185 200Z",
  "lateral-delts":"M179 202 Q193 187 207 190 Q194 213 202 250 Q180 266 171 247 Q165 226 179 202Z",
  biceps:"M185 260 Q211 252 228 269 Q226 302 205 341 Q189 354 176 339 Q172 311 185 260Z",
  forearms:"M175 330 Q191 343 203 339 Q191 383 159 436 L143 429 Q152 382 175 330Z",
  abs:"M278 265 Q302 271 324 267 L324 397 Q296 401 278 384 Q268 330 278 265Z",
  obliques:"M245 262 Q264 268 279 274 Q269 330 278 385 L259 403 Q240 368 239 327Z",
  quads:"M234 516 Q270 527 311 517 Q312 575 294 638 Q278 660 253 648 Q232 616 230 573Z",
  calves:"M251 697 Q274 708 294 692 Q293 743 277 807 L264 864 Q247 842 244 796 Q237 745 251 697Z"
 },
 back:{
  "rear-delts":"M180 199 Q203 180 239 188 L242 248 Q221 267 190 259 Q172 235 180 199Z",
  "upper-back":"M280 151 L325 142 L325 318 Q297 302 272 271 L233 207 Q250 172 280 151Z",
  lats:"M232 252 Q253 264 274 278 L300 317 L280 385 Q251 374 232 340 Q222 297 232 252Z",
  triceps:"M185 256 Q211 253 227 269 Q219 305 198 343 Q179 355 167 335 Q168 301 185 256Z",
  forearms:"M167 330 Q184 345 198 338 Q186 385 153 437 L138 427 Q144 381 167 330Z",
  "lower-back":"M280 310 L325 319 L325 411 Q292 413 266 401 Q268 353 280 310Z",
  glutes:"M253 412 Q290 404 324 420 L324 510 Q291 528 255 506 Q239 475 253 412Z",
  hamstrings:"M230 517 Q269 531 312 518 Q310 576 290 639 Q274 663 252 650 Q230 618 225 575Z",
  calves:"M246 696 Q269 708 290 691 Q294 744 275 810 L261 866 Q243 840 238 793 Q233 743 246 696Z"
 }
};
function muscleFigures(id,compact=false){
 const g=muscles.exercises[id];if(!g)return '';
 const primary=g.primary||[],support=g.supporting||[],rest=g.kind==='rest';
 const labels=primary.map(k=>muscles.groups[k]?.name||k).join(' · ');
 const face=side=>{
  const paths=figurePaths[side];
  const draw=(ids,cls)=>ids.filter(k=>paths[k]).map(k=>'<g class="'+cls+'"><path d="'+paths[k]+'"/><path d="'+paths[k]+'" transform="translate(650 0) scale(-1 1)"/></g>').join('');
  return '<figure class="muscle-figure"><div class="muscle-portrait"><img src="./assets/tempo/body-'+side+'.jpg" alt=""><svg viewBox="0 0 650 1024" aria-hidden="true">'+draw(support,'muscle-support')+draw(primary,'muscle-primary')+'</svg></div><figcaption>'+(side==='front'?'Спереди':'Сзади')+'</figcaption></figure>';
 };
 if(compact)return '<span class="muscle-mini">'+face('front')+face('back')+'</span>';
 return '<section class="muscle-figures"><h3>'+(g.kind?'Зоны внимания':'Рабочие мышцы')+'</h3><div class="muscle-pair">'+face('front')+face('back')+'</div>'+
 (rest?'<p class="note">Отдых и дыхание без выделенной нагрузки.</p>':
 '<p class="muscle-legend"><i></i>'+(g.kind?'Основные зоны движения или растяжки':'Основная нагрузка')+'</p>'+
 (support.length?'<p class="muscle-legend secondary-legend"><i></i>Дополнительные зоны</p>':'')+
 '<p class="note">'+esc(labels)+'. Подсветка ориентировочная.</p>')+'</section>';
}
