"use strict";
const $=s=>document.querySelector(s), canvas=$('canvas'), ctx=canvas.getContext('2d');
const colors=['#73ebdc','#ffad72','#c0abff','#ffe4ac','#9bcaff','#f994a9','#c9ed91'];
const rates=[.5,.75,1,1.125,1.5,.667,1.333];
let audio,buffer,master,muted=false,running=false,clock=0,t=0,next=7,cycle=1,groups=[],memory=[],serial=0;
try{memory=JSON.parse(localStorage.eigenzeit||'[]')}catch{}
function voice(id){return {id,x:0,y:0,pulse:0}}
function group(ids,period=2+Math.random()*1.7){
 return {voices:ids.map(voice),period,beat:clock+Math.random(),born:clock,stress:0,tests:0};
}
function reset(pair){
 groups=[0,1,2,3].map(i=>group([i]));
 if(pair){
 groups=[group(pair.ids,pair.period)];
 for(let i=0;groups.length<4;i++)if(!pair.ids.includes(i))groups.push(group([i]));
 }
 next=clock+7;
 report(pair?'Wiederkehr':'Vier Stimmen',pair?'Eine gespeicherte Geste kehrt zurück.':'Jede Stimme folgt ihrem eigenen Puls.');
}
function report(title,hint){
 $('#phase').textContent=title;$('#hint').textContent=running?hint:'Beginne mit Klang oder tippe ins Bild.';
 $('#cycle').textContent='Zyklus '+String(cycle).padStart(2,'0');
 $('#slots').innerHTML=Array.from({length:4},(_,i)=>{
 const c=groups[i]?.voices.map(v=>colors[v.id]);
 return '<i style="background:'+(c?(c.length===1?c[0]:'linear-gradient(90deg,'+c.join(',')+')'):'')+'"></i>'
 }).join('');
 $('#counter').textContent='Gedächtnis · '+memory.length;
}
function remember(g){
 const ids=g.voices.map(v=>v.id);
 memory=[{ids,period:g.period},...memory.filter(m=>m.ids.join()!=ids.join())].slice(0,8);
 try{localStorage.eigenzeit=JSON.stringify(memory)}catch{$('#status').textContent='Speicherung nur für diese Sitzung möglich.'}
 report('Eingeprägt','Das Paar hat zwei Variationen überstanden.');
}
function split(g){
 groups.splice(groups.indexOf(g),1,...g.voices.map(v=>({...group([v.id]),voices:[v]})));
 if(groups.length>4){
  // Retain the split voices. Release the most stressed remaining group.
  const others=groups.filter(h=>!g.voices.includes(h.voices[0]));
  const lost=others.reduce((a,b)=>a.stress>b.stress?a:b);
  groups.splice(groups.indexOf(lost),1);cycle++;
  report('Zerfall','Vier Plätze bleiben. Überschüssige Stimmen verklingen.');
 }else report('Trennung','Zwei Stimmen gehen eigene Wege.');
 next=clock+6;
}
function evolve(){
 const singles=groups.filter(g=>g.voices.length===1);
 if(groups.length<4){
  const used=groups.flatMap(g=>g.voices.map(v=>v.id));
  const id=rates.findIndex((_,i)=>!used.includes(i));
  groups.push(group([id])); report('Zuwachs','Ein freier Platz nimmt eine neue Stimme auf.');
 }else if(singles.length>=2){
  let a=singles[0], b=singles.slice(1).sort((x,y)=>Math.abs(x.period-a.period)-Math.abs(y.period-a.period))[0];
  const known=memory.find(m=>m.ids.every(id=>singles.some(g=>g.voices[0].id===id)));
  if(known&&serial++%2===0)[a,b]=known.ids.map(id=>singles.find(g=>g.voices[0].id===id));
  const pair=group([],a.period*.5+b.period*.5);
  pair.voices=a.voices.concat(b.voices);
  groups=groups.filter(g=>g!==a&&g!==b);groups.unshift(pair);
  if(known&&known.ids.every(id=>pair.voices.some(v=>v.id===id)))pair.period=known.period;
  report('Bindung','Zwei Stimmen teilen sich einen Puls und einen Platz.');
 }else{
  const oldest=groups.reduce((a,b)=>a.born<b.born?a:b);
  oldest.stress+=1.2;
  report('Spannung','Die älteste Bindung gerät aus dem Takt.');
 }
 next=clock+6;
}
function play(v){
 v.pulse=1;
 if(!buffer||muted)return;
 const s=audio.createBufferSource(), gain=audio.createGain(),pan=audio.createStereoPanner();
 s.buffer=buffer;s.playbackRate.value=rates[v.id];gain.gain.value=.29;
 pan.pan.value=Math.max(-.9,Math.min(.9,v.x/W*2-1));
 s.connect(gain).connect(pan).connect(master);s.start();
}
function update(dt){
 clock+=dt;
 for(const g of groups){
  g.stress*=Math.exp(-dt*.11);
  if(g.stress>1&&g.voices.length>1){split(g);return}
  if(clock>=g.beat){
   g.voices.forEach(play);
   if(g.voices.length===2){
    g.tests++;
    if(g.tests===3||g.tests===5){g.period*=g.tests===3?.8:1.15;g.stress+=.26}
    if(g.tests===6&&g.stress<.8)remember(g);
   }
   g.beat=clock+g.period;
  }
 }
 if(clock>=next)evolve();
}
async function toggle(){
 running=!running;
 $('#start').textContent=running?'Ⅱ  Pause':'▶  Weiter';
 if(!running){audio?.suspend();stopSensor(true);stopSensor(false);return}
 $('#hint').textContent='Tippe auf einen Körper, um seinen Puls zu verändern.';
 try{
 if(!audio){
  audio=new AudioContext();master=audio.createGain();master.gain.value=muted?0:.85;
  master.connect(audio.createDynamicsCompressor()).connect(audio.destination);
 }
 await audio.resume();
 if(!buffer)buffer=await audio.decodeAudioData(Uint8Array.from(atob(glass),c=>c.charCodeAt(0)).buffer);
 if(running)play(groups[0].voices[0])
 }catch{$('#hint').textContent='Klang konnte nicht gestartet werden.'}
}
function impulse(x,y,strength=.62){
 if(!running)toggle();
 const g=x==null?groups.reduce((a,b)=>a.voices.length>=b.voices.length?a:b):
 groups.map(g=>[g,Math.min(...g.voices.map(v=>Math.hypot(v.x-x,v.y-y)))]).sort((a,b)=>a[1]-b[1])[0][0];
 g.stress+=strength;g.period=Math.max(1.35,Math.min(4,g.period*(g.period>2.6?.8:1.24)));
 play(g.voices.at(-1));report('Irritation','Der Puls verschiebt sich.');
}
$('#start').onclick=toggle;$('#kick').onclick=()=>impulse();
canvas.onpointerdown=e=>impulse(e.offsetX,e.offsetY);
$('#mute').onclick=e=>{muted=!muted;if(master)master.gain.value=muted?0:.85;e.target.textContent=muted?'Ton an':'Ton aus'};
$('#clean').onclick=()=>{$('main').classList.add('hide');if(!running)toggle()};
$('#quiet').onclick=()=>$('main').classList.remove('hide');
const panel=$('#panel');
$('#close').onclick=()=>panel.close();
$('#again').onclick=()=>{cycle=1;reset();panel.close();if(!running)toggle()};
$('#options').onclick=$('#counter').onclick=()=>{
 $('#history').textContent=memory.length?'':'Noch keine Bindung gespeichert.';
 memory.forEach(m=>{
 const b=document.createElement('button');b.textContent=m.ids.map(id=>id+1).join(' + ')+' · '+m.period.toFixed(2)+' s';
 b.onclick=()=>{cycle++;reset(m);panel.close();if(!running)toggle()};$('#history').append(b)
 });panel.showModal()
};
let W,H;
function resize(){
 W=canvas.clientWidth;H=canvas.clientHeight;
 const d=Math.min(devicePixelRatio,1.8);
 canvas.width=W*d;canvas.height=H*d;ctx.setTransform(d,0,0,d,0,0)
}
resize();window.onresize=resize;
const stars=Array.from({length:500},()=>[Math.random(),Math.random(),Math.random()]);
const {cos,sin,PI}=Math;
function body(v,r,angle){
 const c=colors[v.id],u=t*.38+v.id*2;
 ctx.save();ctx.translate(v.x,v.y);ctx.rotate(angle+.23*sin(u));
 ctx.scale(r,r);
 let halo=ctx.createRadialGradient(0,0,0,0,0,1.7);
 halo.addColorStop(0,c+'29');halo.addColorStop(1,c+'00');ctx.fillStyle=halo;ctx.fillRect(-2,-2,4,4);
 ctx.strokeStyle=c;ctx.lineWidth=.85/r;
 for(let j=0;j<68;j++){
  const a=j/67,phi=a*PI*2+u*.44,k=.24*cos(phi),z=.32*sin(phi);
  ctx.globalAlpha=.13+.33*Math.pow(cos(phi+u),6)+v.pulse*.16;
  ctx.beginPath();
  for(let i=0;i<=96;i++){
   const p=i*PI/48, wave=p*(2+v.id%3)+u+.85*sin(phi);
   const rad=.78+k+.15*cos(wave);
   const x=rad*cos(p)*1.13,y=rad*sin(p)*.73+z*cos(2*p+u)+.18*sin(wave);
   ctx.lineTo(x,y)
  }
  ctx.stroke()
 }
 ctx.restore();
}
function draw(dt){
 ctx.globalCompositeOperation='source-over';ctx.fillStyle='#06090f';ctx.fillRect(0,0,W,H);
 ctx.globalCompositeOperation='lighter';
 for(const [x,y,a] of stars){ctx.fillStyle='rgba(166,198,231,'+a*.46+')';ctx.fillRect(x*W,y*H,a*1.6,a*1.6)}
 const tall=W<H*.92,n=groups.length,r=Math.min(W*(tall?.162:.119),H*(tall?.09:.17));
 groups.forEach((g,i)=>{
  const f=(i+.5)/n;
  const x=W*(tall?.5+.172*sin(i*3.5-1+t*.15):.07+.86*f);
  const y=H*(tall?.16+.58*f:.45+.103*sin(4*i+t*.19));
  const pair=g.voices.length===2;
  for(const [j,v] of g.voices.entries()){
   const a=t*.47+i+PI*j,offset=pair?r*(.47+g.stress*.56):0;
   const tx=x+offset*cos(a)+r*.14*sin(t*.4+i),ty=y+offset*sin(a)+r*.12*cos(t*.32+i);
   const ease=v.x?1-Math.exp(-dt*2):1;
   v.x+=(tx-v.x)*ease;v.y+=(ty-v.y)*ease;
   v.pulse*=Math.exp(-dt*2.7)
  }
  if(pair){
   const [a,b]=g.voices;ctx.strokeStyle='#eeeedd66';ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke()
  }
  for(const v of g.voices)body(v,r*(pair?.71:1)*(1+.12*v.pulse+.06*sin(t+v.id)),v.id*1.6-.6+g.stress*sin(t*4+v.id))
 })
}
let video=document.createElement('video'),analysis,streamV,streamA,lastPixels,prev=0;
video.muted=true;video.playsInline=true;
const eye=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
eye.canvas.width=24;eye.canvas.height=16;
function stopSensor(cam){
 const s=cam?streamV:streamA;s?.getTracks().forEach(track=>track.stop());
 if(cam){streamV=null;video.srcObject=null;lastPixels=null}else{streamA=null;analysis=null}
 const b=$(cam?'#cam':'#mic');b.textContent=cam?'Kamera aus':'Mikrofon aus';b.setAttribute('aria-pressed','false')
}
for(const cam of [false,true]){
 const b=$(cam?'#cam':'#mic');
 b.onclick=async()=>{
 if(cam?streamV:streamA)return stopSensor(cam);
 b.disabled=true;
 try{
 if(!running)toggle();
 const s=await navigator.mediaDevices.getUserMedia(cam?{video:{width:160,height:120}}:{audio:{echoCancellation:true}});
 if(cam){streamV=s;video.srcObject=s;await video.play()}
 else{streamA=s;analysis=audio.createAnalyser();audio.createMediaStreamSource(s).connect(analysis)}
 b.textContent=cam?'Kamera an':'Mikrofon an';b.setAttribute('aria-pressed','true');
 s.getTracks()[0].onended=()=>stopSensor(cam)
 }catch{stopSensor(cam);$('#status').textContent='Kein Zugriff. Prüfe HTTPS und die Freigabe im Browser.'}
 finally{b.disabled=false}
 }
}
window.onpagehide=()=>{stopSensor(true);stopSensor(false)};
let lastSense=-2,lastImpulse=-2;
function sense(){
 if(clock-lastSense<.12)return;lastSense=clock;
 let trigger=false;
 if(analysis){
 const data=new Uint8Array(512);analysis.getByteTimeDomainData(data);
 const level=Math.max(...data)-128;trigger=level>20&&level>prev*1.65;prev=level;
 }
 if(streamV&&video.readyState>=2){
 eye.drawImage(video,0,0,24,16);
 const p=eye.getImageData(0,0,24,16).data;
 let delta=0;
 if(lastPixels)for(let i=1;i<p.length;i+=4)delta+=Math.abs(p[i]-lastPixels[i]);
 lastPixels=p;trigger||=delta>384*14
 }
 if(trigger&&clock-lastImpulse>1){lastImpulse=clock;impulse(undefined,undefined,.39)}
}
reset();
let last=0;
function frame(now){
 requestAnimationFrame(frame);
 if(now-last<30)return;
 const dt=Math.min(.1,(now-last)/1000);last=now;
 if(running){update(dt);sense();t+=dt}
 else if(!clock)t+=dt*.32;
 draw(dt)
}
requestAnimationFrame(frame);
