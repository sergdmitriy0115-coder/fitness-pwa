// Apply before the first paint. The preference is local to this device.
const tempoScheme=window.matchMedia('(prefers-color-scheme: dark)');
let tempoTheme='system';
try { const saved=localStorage.getItem('tempo-theme');if(['day','night','system'].includes(saved))tempoTheme=saved; } catch {}
function applyTempoTheme(){
  const night=tempoTheme==='night'||(tempoTheme==='system'&&tempoScheme.matches);
  document.documentElement.dataset.theme=night?'night':'day';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content',night?'#24211e':'#f0ede6');
}
function themeSettings(){
  return '<section class="section card"><h2>Оформление</h2><p class="muted">Выбери тему приложения.</p><div class="theme-options">'+
    [['day','День'],['night','Ночь'],['system','Как в системе']].map(([v,label])=>
      '<button class="choice '+(tempoTheme===v?'selected':'')+'" data-theme-choice="'+v+'" aria-pressed="'+(tempoTheme===v)+'">'+label+'</button>').join('')+
    '</div></section>';
}
applyTempoTheme();
tempoScheme.addEventListener('change',()=>{if(tempoTheme==='system')applyTempoTheme()});
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-theme-choice]');if(!b)return;
  tempoTheme=b.dataset.themeChoice;
  try{localStorage.setItem('tempo-theme',tempoTheme)}catch{}
  applyTempoTheme();
  document.querySelectorAll('[data-theme-choice]').forEach(x=>{
    const active=x.dataset.themeChoice===tempoTheme;
    x.classList.toggle('selected',active);x.setAttribute('aria-pressed',String(active));
  });
});
