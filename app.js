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
const names=['Klavier','Cello','Koto','Glas','Synth'];
const presets=[[86,47,45,19,24],[25,24,10,88,54],[0,0,20,20,94]];
let mix=presets[0].slice(),volume=.7,space=.32,bend=0,fold=0,bus,wet,loading;
function slider(parent,name,value,change,preview){
 const row=document.createElement('label');
 row.className='control';
 row.innerHTML=(preview?'<button type="button">'+name+'</button>':'<span>'+name+'</span>')+'<input type="range" min="0" max="100" aria-label="'+name+'"><output></output>';
 const input=row.querySelector('input'),out=row.querySelector('output');
 const set=v=>{input.value=v;out.textContent=v+'%'};
 set(value);input.oninput=()=>{set(+input.value);change(+input.value)};
 if(preview)row.firstChild.onclick=async e=>{e.preventDefault();if(!running)await toggle();if(muted)$('#mute').click();if(buffer)preview()};
 parent.append(row);return set;
}
const sliders=names.map((name,i)=>slider($('#mix'),name,mix[i],v=>{mix[i]=v;$('#style').selectedIndex=3},()=>sound(i,2,0,.8)));
$('#style').onchange=e=>{const p=presets[e.target.selectedIndex];if(p){mix=p.slice();sliders.forEach((f,i)=>f(mix[i]))}};
slider($('#levels'),'Lautstärke',70,v=>{volume=v/100;if(master&&!muted)master.gain.value=volume});
slider($('#levels'),'Raum',32,v=>{space=v/100;if(wet)wet.gain.value=space});
function setup(){
 audio=new AudioContext();bus=audio.createGain();master=audio.createGain();master.gain.value=muted?0:volume;
 const delay=audio.createDelay(),feedback=audio.createGain();
 delay.delayTime.value=.41;feedback.gain.value=.38;wet=audio.createGain();wet.gain.value=space;
 bus.connect(delay).connect(feedback).connect(delay);delay.connect(wet).connect(master);
 bus.connect(master).connect(audio.createDynamicsCompressor()).connect(audio.destination);
}
function sound(i,id,x,level){
 const now=audio.currentTime,pan=audio.createStereoPanner(),gain=audio.createGain();
 pan.pan.value=Math.max(-1,Math.min(1,x));gain.connect(pan).connect(bus);
 const ratio=[.75,1,1.5,2,1.1892,1.7818,2.245][id]*2**(bend/12);
 if(i===4){
  const filter=audio.createBiquadFilter();filter.frequency.value=680;filter.connect(gain);
  gain.gain.setValueAtTime(0,now);gain.gain.linearRampToValueAtTime(.065*level,now+.52);gain.gain.exponentialRampToValueAtTime(.0001,now+4.4);
  for(const cents of [-6,6]){
   const o=audio.createOscillator();o.type='triangle';o.frequency.value=146.83*ratio;o.detune.value=cents;o.connect(filter);o.start();o.stop(now+4.5)
  }
 }else{
  const s=audio.createBufferSource();s.buffer=buffer[i];s.playbackRate.value=ratio*[1,.992,.665,.56][i];
  const end=now+s.buffer.duration/s.playbackRate.value;
  gain.gain.setValueAtTime([.4,.22,.38,.26][i]*level,now);gain.gain.setTargetAtTime(0,end-.27,.045);
  s.connect(gain);s.start()
 }
}
function play(v){
 v.pulse=1;
 if(!buffer||muted)return;
 const active=mix.map((n,i)=>n?i:-1).filter(i=>i>=0);
 if(!active.length)return;
 const i=active[[0,1,2,4,3,0,2][v.id]%active.length];
 sound(i,v.id,v.x/W*2-1,mix[i]/100)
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
 if(!audio)setup();
 await audio.resume();
 loading??=Promise.all([...samples,glass].map(str=>audio.decodeAudioData(Uint8Array.from(atob(str),c=>c.charCodeAt(0)).buffer)));
 buffer=await loading;
 if(running)play(groups[0].voices[0])
 }catch{loading=null;muted=true;$('#hint').textContent='Klang konnte nicht gestartet werden.'}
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
$('#mute').onclick=()=>{
 muted=!!(running&&!muted&&audio?.state==='running'&&volume&&mix.some(Boolean));
 if(!muted){
  if(!volume)$('#levels input').value=70, $('#levels input').dispatchEvent(new Event('input'));
  if(!mix.some(Boolean)){sliders[0](80);mix[0]=80}
  if(!running)toggle();else audio?.resume()
 }
 if(master){master.gain.cancelScheduledValues(audio.currentTime);master.gain.value=muted?0:volume}
 syncStatus()
};
$('#clean').onclick=()=>{$('main').classList.add('hide');if(!running)toggle()};
$('#quiet').onclick=()=>$('main').classList.remove('hide');
const panel=$('#panel');
$('#close').onclick=()=>panel.close();
$('#again').onclick=()=>{cycle=1;reset();panel.close();if(!running)toggle()};
function refreshArchive(){
 $('#history').textContent=memory.length?'':'Noch keine Bindung gespeichert.';
 memory.forEach(m=>{
 const b=document.createElement('button');b.textContent=m.ids.map(id=>id+1).join(' + ')+' · '+m.period.toFixed(2)+' s';
 b.onclick=()=>{cycle++;reset(m);panel.close();if(!running)toggle()};$('#history').append(b)
 });
}
for(const tab of document.querySelectorAll('.tab'))tab.onchange=()=>{
 panel.scrollTop=0;
 if(tab.id==='to-mem')refreshArchive()
};
function openPage(id){
 $('#to-'+id).checked=true;
 if(id==='mem')refreshArchive();
 panel.showModal();panel.scrollTop=0;
}
$('#guide').onclick=()=>openPage('help');
$('#options').onclick=()=>openPage('sound');
$('#counter').onclick=()=>openPage('mem');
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
 ctx.save();ctx.translate(v.x,v.y);ctx.rotate(angle+.23*sin(u));ctx.scale(r,r);
 const halo=ctx.createRadialGradient(0,0,0,0,0,1.7);
 halo.addColorStop(0,c+'29');halo.addColorStop(1,c+'00');ctx.fillStyle=halo;ctx.fillRect(-2,-2,4,4);
 ctx.strokeStyle=c;
 // At 2π each strand meets the strand at the opposite width coordinate.
 for(let j=0;j<=60;j++){
  const w=j/30-1;
  ctx.lineWidth=(j%60===0?1.55:.88)/r;
  ctx.globalAlpha=.16+.29*w*w+.13*v.pulse;
  ctx.beginPath();
  for(let i=0;i<=112;i++){
   const p=i*PI/56,q=p/2+u+.19*sin(2*p+u),wave=sin((2+v.id%3)*p+u);
   const width=w*(.32+.045*wave+.06*v.pulse);
   const radius=.84+width*cos(q)+(.09+.07*fold)*wave;
   const z=width*sin(q)+(.15+.12*fold)*cos(2*p+u);
   ctx.lineTo(radius*cos(p)*1.09,radius*sin(p)*.71+z*.76);
  }
  ctx.stroke()
 }
 ctx.restore()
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
const sensors=[false,true].map(cam=>{
 const key=cam?'cam':'mic',title=cam?'Kamera':'Mikrofon',box=document.createElement('div');
 const cfg={sensitivity:50,strength:60,value:0,above:false,last:-2};
 box.innerHTML='<hr><button id="'+key+'">'+title+' aus</button><label>Signal<select><option>'+(cam?'Bewegung':'Lautstärke')+'</option><option>'+(cam?'Helligkeit':'Höhen')+'</option></select></label><meter min="0" max="1" aria-label="'+title+'"></meter><label>Wirkung<select><option>Impuls</option><option>Faltung</option><option>Tonhöhe</option></select></label>';
 $('#sensors').append(box);cfg.meter=box.querySelector('meter');[cfg.signal,cfg.target]=box.querySelectorAll('select');cfg.target.selectedIndex=cam?1:0;
 slider(box,'Empfindlichkeit',50,n=>cfg.sensitivity=n);
 slider(box,'Stärke',60,n=>cfg.strength=n);
 return cfg
});
let lastState='';
function syncStatus(){
 const audible=running&&!muted&&volume>0&&mix.some(Boolean);
 const result=[audible&&audio?.state==='running'&&buffer?'Ton an':audible&&!buffer?'Ton lädt':audible?'Ton pausiert':'Ton aus'];
 for(const [i,s] of [streamA,streamV].entries()){
  const b=$(i?'#cam':'#mic'),name=i?'Kamera':'Mikro',track=s?.getTracks()[0];
  const live=track?.readyState==='live'&&track.enabled;
  const label=b.disabled?'wartet':live?(track.muted?'pausiert':i?'läuft':'offen'):'aus';
  result.push(name+' '+label);
 }
 const key=result.join('|');
 if(key===lastState)return;
 lastState=key;
 for(const bar of document.querySelectorAll('.indicators')){
  result.forEach((value,i)=>{
   const span=bar.children[i];span.textContent=value;
   span.className=/ (an|offen|läuft)$/.test(value)?'on':value.endsWith('aus')?'':'wait'
  })
 }
 $('#mute').textContent=result[0]==='Ton an'?'Ton ausschalten':'Ton einschalten';
 for(const [i,s] of [streamA,streamV].entries()){
  const b=$(i?'#cam':'#mic');
  b.textContent=(i?'Kamera':'Mikrofon')+(b.disabled?' · Freigabe …':s?' ausschalten':' einschalten');
  b.setAttribute('aria-pressed',String(!!s))
 }
}
syncStatus();
function stopSensor(cam){
 const s=cam?streamV:streamA;s?.getTracks().forEach(track=>track.stop());
 if(cam){streamV=null;video.srcObject=null;lastPixels=null}else{streamA=null;analysis=null}
 document.body.classList.toggle('activeSensor',!!(streamV||streamA));
 if(!streamV&&!streamA)$('#status').textContent='Sensoren aus · keine Aufzeichnung.';
 sensors[+cam].meter.value=0;sensors[+cam].above=false;
 syncStatus()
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
 document.body.classList.add('activeSensor');
 $('#status').textContent='Sensor aktiv · lokale Verarbeitung. Pause beendet alle Sensoren.';

 if(!running)stopSensor(cam);else s.getTracks()[0].onended=()=>stopSensor(cam)
 }catch{stopSensor(cam);$('#status').textContent='Kein Zugriff. Prüfe HTTPS und die Freigabe im Browser.'}
 finally{b.disabled=false;syncStatus()}
 }
}
window.onpagehide=()=>{stopSensor(true);stopSensor(false)};
let lastSense=-2;
function sense(){
 if(clock-lastSense<.08)return;lastSense=clock;
 let pitch=0,shape=0;
 sensors.forEach((s,i)=>{
 let raw=0;
 if(!i&&analysis){
 const data=new Uint8Array(512);
 if(s.signal.selectedIndex){
 analysis.getByteFrequencyData(data);raw=data.slice(100).reduce((a,b)=>a+b,0)/22000
 }else{
 analysis.getByteTimeDomainData(data);
 raw=Math.sqrt(data.reduce((a,b)=>a+(b-128)**2,0)/512)/14
 }
 }
 if(i&&streamV&&video.readyState>=2){
 eye.drawImage(video,0,0,24,16);
 const p=eye.getImageData(0,0,24,16).data;
 let delta=0,light=0;
 for(let j=1;j<p.length;j+=4){light+=p[j];if(lastPixels)delta+=Math.abs(p[j]-lastPixels[j])}
 lastPixels=p;raw=s.signal.selectedIndex?light/97920:delta/9216
 }
 const val=s.meter.value=Math.min(1,raw*(s.sensitivity/50)**2);
 const weight=s.strength/100;
 if(s.target.selectedIndex===0&&val>.5&&!s.above&&weight&&clock-s.last>.7){
 s.last=clock;impulse(undefined,undefined,weight)
 }
 if(val>.5)s.above=true;else if(val<.35)s.above=false;
 if(s.target.selectedIndex===1)shape+=val*weight;
 if(s.target.selectedIndex===2)pitch+=val*weight;
 });
 fold+=(shape-fold)*.38;bend=Math.round(pitch*6)
}
reset();
let last=0;
function frame(now){
 requestAnimationFrame(frame);
 if(now-last<30)return;
 const dt=Math.min(.1,(now-last)/1000);last=now;
 if(running){update(dt);sense();t+=dt}
 else if(!clock)t+=dt*.32;
 syncStatus();draw(dt)
}
requestAnimationFrame(frame);

