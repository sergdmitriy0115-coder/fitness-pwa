(() => {
 const started=performance.now(), splash=document.getElementById('launch-screen');
 if(!splash)return;
 let finishing=false;
 const finish=()=>{if(finishing)return;finishing=true;
  setTimeout(()=>{splash.classList.add('leaving');setTimeout(()=>splash.remove(),700)},Math.max(0,5000-(performance.now()-started)));
 };
 const ready=()=>{const main=document.getElementById('main');return main&&main.children.length&&!main.textContent.includes('Загрузка приложения…')};
 const observer=new MutationObserver(()=>{if(ready()){observer.disconnect();finish()}});
 observer.observe(document.getElementById('main'),{childList:true,subtree:true});
 setTimeout(()=>{observer.disconnect();finish()},30000);
})();