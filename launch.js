(() => {
 const started=performance.now(), splash=document.getElementById('launch-screen');
 if(!splash)return;
 const quick=document.documentElement.classList.contains('quick-refresh');
 let finishing=false;
 const finish=()=>{
  if(finishing)return;finishing=true;
  const duration=quick?450:2600;
  setTimeout(()=>{
   splash.classList.add('leaving');
   setTimeout(()=>splash.remove(),quick?160:400);
  },Math.max(0,duration-(performance.now()-started)));
 };
 const ready=()=>{const main=document.getElementById('main');return main&&main.children.length&&!main.textContent.includes('Загрузка приложения…')};
 if(quick){finish();return}
 if(ready()){finish();return}
 const observer=new MutationObserver(()=>{if(ready()){observer.disconnect();finish()}});
 observer.observe(document.getElementById('main'),{childList:true,subtree:true});
 setTimeout(()=>{observer.disconnect();finish()},2600);
})();
