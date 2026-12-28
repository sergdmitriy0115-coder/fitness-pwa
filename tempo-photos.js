// Switch between the two static poses without altering the workout timer.
(() => {
  let lastImage=null, lastSwitch=Date.now();
  document.addEventListener('click',e=>{
    if(e.target.closest('[data-action="session-pose"]')) lastSwitch=Date.now()+5000;
  },true);
  setInterval(()=>{
    if(document.hidden || document.querySelector('#modal')?.open) return;
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const img=document.querySelector('.workout-media .step-visual img.frame');
    if(!img) {lastImage=null;return;}
    if(img!==lastImage){lastImage=img;lastSwitch=Date.now();return;}
    if(Date.now()-lastSwitch<1900) return;
    const src=img.getAttribute('src');
    if(!/-(before|after)\.jpg$/.test(src||'')) return;
    const next=src.endsWith('-before.jpg')?1:0;
    const target=src.replace(/-(before|after)\.jpg$/,next?'-after.jpg':'-before.jpg');
    const preload=new Image();
    preload.onload=()=>{
      if(!img.isConnected || img.getAttribute('src')!==src) return;
      img.src=target;
      if(typeof sessionPose!=='undefined') sessionPose.index=next;
      img.closest('.workout-media')?.querySelectorAll('[data-action="session-pose"]').forEach(b=>b.classList.toggle('selected',Number(b.dataset.value)===next));
    };
    preload.src=target;
    lastSwitch=Date.now();
  },500);
})();
