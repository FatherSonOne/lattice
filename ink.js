// Paint-ink reveal for the closing drawing (from the paint-ink-on-scroll skill, adapted).
// The drawing is a line plate traced from scene 20, "Two roots reach and touch". The brush
// starts at both side edges and meets in the middle, the way the roots do. Reduced motion,
// no canvas or a decode failure show the finished drawing at once; once dry it stays dry.
function roots(x,y){
  // Two fronts grow inward from the left and right edges and touch near the centre.
  const reach=.5-Math.abs(x-.5);
  const tendril=.06*Math.sin(9*y+5*x)+.04*Math.sin(23*x);
  return .03+.9*reach+.14*Math.abs(y-.5)+tendril;
}

function brushTimes(w,h,rail){
  const times=new Uint8Array(w*h);
  const path=roots;
  let seed=5;
  for(let j=0;j<h;j++){
    const y=j/h;
    for(let i=0;i<w;i++){
      const x=i/w;
      // Fine split bristles ride a slower, uneven wash front.
      const v=Math.abs(x-.5)+.18*y+.03*Math.sin(14*y);
      const grain=Math.sin(441*v+3*Math.sin(38*x))+.57*Math.sin(1127*v);
      seed=(Math.imul(1664525,seed)+1013904223)>>>0;
      const edge=.013*grain+.017*Math.sin(39*x+Math.cos(y*33)*3)+.027*(seed/4294967296-.5);
      times[j*w+i]=Math.round(200*Math.min(.96,Math.max(.012,path(x,y)+edge)));
    }
  }
  return times;
}

function wetPrint(image,rail){
  const canvas=document.createElement('canvas');
  const w=canvas.width=image.naturalWidth,h=canvas.height=image.naturalHeight;
  const ctx=canvas.getContext('2d');
  if(!ctx)return null;
  ctx.drawImage(image,0,0);
  const frame=ctx.getImageData(0,0,w,h),rgba=frame.data;
  ctx.clearRect(0,0,w,h);
  // Only update inked pixels. The high-density outlines lead the thin wash.
  const mw=864,mh=Math.round(mw*h/w);
  const field=brushTimes(mw,mh,rail);
  const marks=new Uint32Array(w*h),arrival=new Uint8Array(w*h),ink=new Uint8Array(w*h);
  const delay=Uint8Array.from({length:256},(_,a)=>Math.round(24*Math.exp(-a*.024)));
  let count=0;
  for(let y=0;y<h;y++){
    const row=Math.floor(y*mh/h)*mw;
    for(let x=0;x<w;x++){
      const index=(y*w+x)*4+3,a=rgba[index];
      if(!a)continue;
      marks[count]=index;ink[count]=a;
      arrival[count]=field[row+Math.floor(x*mw/w)]+delay[a];
      count++;
    }
  }
  const wet=new Float32Array(256);
  for(let i=0;i<256;i++){
    const t=Math.min(1,i/9),dry=Math.max(0,1-i/39);
    wet[i]=t*t*(3-2*t)*(1+2.25*dry*dry);
  }
  image.after(canvas);
  image.style.visibility='hidden';
  return {
    draw(step){
      for(let k=0;k<count;k++){
        const dt=step-arrival[k];
        rgba[marks[k]]=dt<=0?0:ink[k]*wet[dt];
      }
      ctx.putImageData(frame,0,0);
    },
    finish(){image.style.removeProperty('visibility');canvas.remove();}
  };
}

export function mountPaintedDrawings(root=document){
  const cleanups=[];
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  if(motion.matches||!window.IntersectionObserver)return;
  const inset=Math.min(168,Math.round(innerHeight*.18));
  for(const image of root.querySelectorAll('.ink-drawing img')){
    const rail=false;
    let print,frame,done=false,entered=false,loading=false;
    function finish(){
      done=true;
      cancelAnimationFrame(frame);
      print?.finish();print=null;
      observer.disconnect();prepare.disconnect();
      motion.removeEventListener('change',finish);
    }
    function start(){
      if(!entered||!print||done)return;
      const startTime=performance.now(),duration=2900;
      let previous=-1;
      function tick(now){
        const t=Math.max(0,(now-startTime)/duration);
        if(t>=1){finish();return;}
        const step=Math.floor(t*255);
        if(step!==previous){print.draw(step);previous=step;}
        frame=requestAnimationFrame(tick);
      }
      frame=requestAnimationFrame(tick);
    }
    // Wait for the artwork itself, especially on phones where the map sits
    // below the heading. Once painted it stays dry on return visits.
    const observer=new IntersectionObserver(([entry])=>{
      if(!entered&&entry.isIntersecting){
        entered=true;
        start();
      }
    },{rootMargin:'0px 0px -'+inset+'px 0px'});
    const prepare=new IntersectionObserver(async ([entry])=>{
      if(!entry.isIntersecting){
        if(entered)finish();
        return;
      }
      if(loading)return;
      loading=true;
      try{
        await image.decode();
        if(done)return;
        print=wetPrint(image,rail);
        if(!print){finish();return;}
        start();
      }catch{finish();}
    },{rootMargin:'500px 0px'});
    motion.addEventListener('change',finish);
    cleanups.push(finish);
    prepare.observe(image);observer.observe(image);
  }
  return ()=>cleanups.forEach(f=>f());
}
