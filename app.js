"use strict";
const $=s=>document.querySelector(s), canvas=$('canvas'), ctx=canvas.getContext('2d');
// Jede Stimme behält ihren Grundton. Abstand auf dem Farbkreis rund 50 Grad.
const baseHues=[170,20,270,68,220,325,120];
const baseColor=id=>'hsl('+baseHues[id]+' 82% 70%)';
const colors=baseHues.map((_,i)=>baseColor(i));
let audio,buffer,master,muted=false,running=false,clock=0,t=0,next=7,cycle=1,groups=[],memory=[];
// Gedächtnis: strength steigt mit jeder Wiederkehr, seen ist der letzte Zeitpunkt.
// Vertrautheit sinkt in echter Zeit. Gefestigte Paare verblassen langsamer.
const DAY=864e5,LIMIT=8;
const key=ids=>[...ids].sort((a,b)=>a-b).join();
function familiarity(m){
 if(!m)return 0;
 const days=Math.max(0,Date.now()-m.seen)/DAY;
 return m.strength*2**(-days/(3*(1+4*m.strength)));
}
const recall=ids=>memory.find(m=>key(m.ids)===key(ids));
const bond=g=>g.voices.length>1?familiarity(recall(g.voices.map(v=>v.id))):0;
const tolerance=g=>1+1.1*bond(g);
function forget(){memory=memory.filter(m=>familiarity(m)>=.06)}
function save(){
 try{localStorage.eigenzeit=JSON.stringify(memory)}catch{$('#status').textContent='Speicherung nur für diese Sitzung möglich.'}
}
try{
 // Einträge der ersten Fassung übernehmen; 1+3 und 3+1 gelten als dasselbe Paar.
 for(const m of JSON.parse(localStorage.eigenzeit||'[]')){
  if(!Array.isArray(m.ids)||m.ids.length!==2||!m.ids.every(id=>baseHues[id]!==undefined)||!(m.period>0)||recall(m.ids))continue;
  memory.push({ids:m.ids,period:m.period,strength:m.strength||.34,seen:m.seen||Date.now()});
 }
 forget();
}catch{memory=[]}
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
 if($('#world').value==='-1'){scene=0;until=clock+10;$('#movement').textContent=movements[0]}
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
 const ids=g.voices.map(v=>v.id),known=recall(ids),before=familiarity(known);
 const entry={ids,period:g.period,strength:before+(1-before)*.34,seen:Date.now()};
 const others=memory.filter(m=>m!==known).sort((a,b)=>familiarity(b)-familiarity(a)).slice(0,LIMIT-1);
 memory=[entry,...others];save();
 if(known)report('Vertieft','Das Paar kennt sich. Es hält jetzt mehr aus.');
 else report('Eingeprägt','Das Paar hat zwei Variationen überstanden.');
}
function split(g){
 groups.splice(groups.indexOf(g),1,...g.voices.map(v=>({...group([v.id]),voices:[v]})));
 if(groups.length>4){
  // Die getrennten Stimmen bleiben. Es weicht die Gruppe mit dem geringsten Halt.
  const others=groups.filter(h=>!g.voices.includes(h.voices[0]));
  const lost=others.reduce((a,b)=>a.stress-tolerance(a)>b.stress-tolerance(b)?a:b);
  groups.splice(groups.indexOf(lost),1);cycle++;
  report('Zerfall','Vier Plätze bleiben. Überschüssige Stimmen verklingen.');
 }else report('Trennung','Zwei Stimmen gehen eigene Wege.');
 next=clock+6;
}
function evolve(){
 const singles=groups.filter(g=>g.voices.length===1);
 if(groups.length<4){
  const used=groups.flatMap(g=>g.voices.map(v=>v.id));
  const id=baseHues.findIndex((_,i)=>!used.includes(i));
  groups.push(group([id])); report('Zuwachs','Ein freier Platz nimmt eine neue Stimme auf.');
 }else if(singles.length>=2){
  let a=singles[0], b=singles.slice(1).sort((x,y)=>Math.abs(x.period-a.period)-Math.abs(y.period-a.period))[0];
  // Je vertrauter ein Paar, desto eher findet es wieder zusammen.
  let known=memory.filter(m=>m.ids.every(id=>singles.some(g=>g.voices[0].id===id))).sort((x,y)=>familiarity(y)-familiarity(x))[0];
  if(known&&Math.random()>.35+.6*familiarity(known))known=null;
  if(known)[a,b]=known.ids.map(id=>singles.find(g=>g.voices[0].id===id));
  const pair=group([],a.period*.5+b.period*.5);
  pair.voices=a.voices.concat(b.voices);
  groups=groups.filter(g=>g!==a&&g!==b);groups.unshift(pair);
  if(known){pair.period=known.period;report('Wiedererkennen','Zwei vertraute Stimmen finden zueinander.')}
  else report('Bindung','Zwei Stimmen teilen sich einen Puls und einen Platz.');
 }else{
  const weakest=groups.filter(g=>g.voices.length>1).sort((a,b)=>tolerance(a)-tolerance(b)||a.born-b.born)[0];
  weakest.stress+=1.2;
  if(weakest.stress>tolerance(weakest))report('Spannung','Die schwächste Bindung gerät aus dem Takt.');
  else report('Halt','Eine vertraute Bindung hält der Spannung stand.');
 }
 next=clock+6;
}
const names=['Klavier','Cello','Koto','Glas','Synth'];
const presets=[[86,47,45,19,24],[25,24,10,88,54],[0,0,20,20,94]];
let mix=presets[0].slice(),volume=.7,space=.32,bend=0,fold=0,bus,wet,air,loading;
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
 // Luftklang: ein stiller Dauerton, den Bewegung vor der Kamera hörbar macht.
 const gain=audio.createGain(),filter=audio.createBiquadFilter(),pan=audio.createStereoPanner();
 gain.gain.value=0;filter.type='lowpass';filter.frequency.value=300;filter.Q.value=3;
 filter.connect(gain).connect(pan).connect(bus);
 const tones=[110.12,146.83,220.25].map((f,i)=>{
  const o=audio.createOscillator();o.type=i?'triangle':'sawtooth';o.frequency.value=f;o.detune.value=(i-1)*7;
  const g=audio.createGain();g.gain.value=[.3,.5,.35][i];o.connect(g).connect(filter);o.start();return o
 });
 air={gain,filter,pan,tones};
}
function sound(i,id,x,level,shift=0,delay=0){
 const now=audio.currentTime+delay,pan=audio.createStereoPanner(),gain=audio.createGain();
 pan.pan.value=Math.max(-1,Math.min(1,x));gain.connect(pan).connect(bus);
 const ratio=[.75,1,1.5,2,1.1892,1.7818,2.245][id]*2**((bend+shift)/12);
 if(i===4){
  const filter=audio.createBiquadFilter();filter.frequency.value=680;filter.connect(gain);
  gain.gain.setValueAtTime(0,now);gain.gain.linearRampToValueAtTime(.065*level,now+.52);gain.gain.exponentialRampToValueAtTime(.0001,now+4.4);
  for(const cents of [-6,6]){
   const o=audio.createOscillator();o.type='triangle';o.frequency.value=146.83*ratio;o.detune.value=cents;o.connect(filter);o.start(now);o.stop(now+4.5)
  }
 }else{
  const s=audio.createBufferSource();s.buffer=buffer[i];s.playbackRate.value=ratio*[1,.992,.665,.56][i];
  const end=now+s.buffer.duration/s.playbackRate.value;
  gain.gain.setValueAtTime([.4,.22,.38,.26][i]*level,now);gain.gain.setTargetAtTime(0,end-.27,.045);
  s.connect(gain);s.start(now)
 }
}
function play(v,late=0,lift=0){
 v.pulse=1;
 if(!buffer||muted)return;
 const active=mix.map((n,i)=>n?i:-1).filter(i=>i>=0);
 if(!active.length)return;
 const i=active[[0,1,2,4,3,0,2][v.id]%active.length];
 const pan=v.x/W*2-1;
 const density=Math.min(1,depth*(.34+morph[2]*.6+morph[3]*.9+morph[4]*.34+1.4*layers+burst));
 const transpose=[0,-5,2,5,-2][scene]+lift;
 sound(i,v.id,pan,mix[i]/100*(1-.23*density),transpose,late);
 if(density>.04){
  const second=active[(active.indexOf(i)+1+epoch%3)%active.length];
  const interval=[7,12,5,7,-5][scene];
  sound(second,v.id,-pan,mix[second]/100*density*.76,transpose+interval,late+.035+.31*morph[4]);
  if(density>.57){
   const third=active[(active.indexOf(i)+2)%active.length];
   sound(third,v.id,pan*.45,mix[third]/100*(density-.5)*.8,transpose+(scene===3?3:-12),late+.18)
  }
 }

}
function update(dt){
 clock+=dt;develop(dt);
 for(const g of groups){
  g.stress*=Math.exp(-dt*.11);
  if(g.voices.length>1&&g.stress>tolerance(g)){split(g);return}
  if(clock>=g.beat){
   // Ein fremdes Paar schlägt nacheinander an, ein vertrautes wie ein einziger Klang.
   g.voices.forEach((v,i)=>play(v,i*.26*(1-bond(g))));
   if(g.voices.length===2){
    g.tests++;
    if(g.tests===3||g.tests===5){g.period*=g.tests===3?.8:1.25;g.stress+=.26}
    if(g.tests===6&&g.stress<.8)remember(g);
   }
   g.beat=clock+g.period/(1+.38*morph[2]+.32*energy-.23*morph[3]);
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
 buffer=await loading;level(buffer[3],.5);
 if(running)play(groups[0].voices[0])
 }catch{loading=null;muted=true;$('#hint').textContent='Klang konnte nicht gestartet werden.'}
}
// Die Glasaufnahme ist rund 30 dB leiser als die übrigen Klänge.
function level(b,peak){
 const d=b.getChannelData(0);let top=0;
 for(const n of d)top=Math.max(top,Math.abs(n));
 if(top)for(let i=0;i<d.length;i++)d[i]*=peak/top;
}
function impulse(x,y,strength=.62){
 if(!running)toggle();
 const g=x==null?groups.reduce((a,b)=>a.voices.length>=b.voices.length?a:b):
 groups.map(g=>[g,Math.min(...g.voices.map(v=>Math.hypot(v.x-x,v.y-y)))]).sort((a,b)=>a[1]-b[1])[0][0];
 burst=Math.min(1,strength*1.6);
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
$('#clean').onclick=()=>{$('main').classList.add('hide');resize();if(!running)toggle()};
$('#quiet').onclick=()=>{$('main').classList.remove('hide');resize()};
const panel=$('#panel');
$('#close').onclick=()=>panel.close();
$('#again').onclick=()=>{cycle=1;reset();panel.close();if(!running)toggle()};
function refreshArchive(){
 $('#history').textContent=memory.length?'':'Noch keine Bindung gespeichert.';
 [...memory].sort((a,b)=>familiarity(b)-familiarity(a)).forEach(m=>{
 const b=document.createElement('button'),f=Math.round(familiarity(m)*100),days=Math.floor((Date.now()-m.seen)/DAY);
 b.className='bond';
 b.innerHTML='<span>'+m.ids.map(id=>'<b style="color:'+baseColor(id)+'">'+(id+1)+'</b>').join(' + ')+'</span><i><u style="width:'+f+'%;background:linear-gradient(90deg,'+m.ids.map(baseColor).join(',')+')"></u></i><span>'+(days<1?'heute':days===1?'gestern':'vor '+days+' Tagen')+'</span>';
 b.setAttribute('aria-label','Stimmen '+m.ids.map(id=>id+1).join(' und ')+', Vertrautheit '+f+' Prozent');
 b.onclick=()=>{cycle++;reset(m);panel.close();if(!running)toggle()};$('#history').append(b)
 });
}
$('#age').onclick=()=>{
 memory.forEach(m=>m.seen-=7*DAY);forget();save();refreshArchive();
 $('#counter').textContent='Gedächtnis · '+memory.length
};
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
let W,H,top0,bottom0;
function resize(){
 W=canvas.clientWidth;H=canvas.clientHeight;
 const d=Math.min(devicePixelRatio,1.8);
 canvas.width=W*d;canvas.height=H*d;ctx.setTransform(d,0,0,d,0,0);
 // Freie Fläche zwischen Kopf- und Fußzeile
 const hidden=$('main').classList.contains('hide');
 top0=hidden?0:Math.max($('header').getBoundingClientRect().bottom,$('main>.indicators').getBoundingClientRect().bottom);
 bottom0=hidden?H:$('footer').getBoundingClientRect().top;
 if(bottom0-top0<200){top0=0;bottom0=H}
}
resize();window.onresize=resize;
const stars=Array.from({length:500},()=>[Math.random(),Math.random(),Math.random()]);
const {cos,sin,PI}=Math;
const movements=['Schweben','Umlauf','Verflechtung','Blüte','Strömung'];
const hand={x:.5,y:.5,amount:0,last:-2};let room=0;
let scene=0,until=10,rotation=0,energy=0,tint=0,layers=0,burst=0,depth=.68,variation=.85,epoch=0;
const morph=[1,0,0,0,0];
slider($('#levels'),'Überlagerung',68,v=>depth=v/100);
slider($('#levels'),'Wandel',85,v=>variation=v/100);
function changeScene(id){
 scene=id;epoch++;until=clock+10+Math.random()*9;
 $('#movement').textContent=movements[id];
}
$('#world').onchange=e=>changeScene(+e.target.value<0?(scene+1)%5:+e.target.value);
function develop(dt){
 if(clock>=until&&$('#world').value==='-1'&&variation>0)
  changeScene((scene+1+Math.floor(Math.random()*4))%5);
 const k=1-Math.exp(-dt*(.72+energy));
 morph.forEach((v,i)=>morph[i]=v+((i===scene?1:0)-v)*k);
 burst*=Math.exp(-dt*1.35);
 rotation+=dt*(.24+energy*.8+burst*.62);
 // Farbe schwankt nur um den Grundton. Sensoren und Impulse hellen auf.
 const glow=Math.min(1,tint+burst*.6);
 colors.forEach((_,i)=>colors[i]='hsl('+(baseHues[i]+variation*11*sin(rotation*.7+i*2)+tint*9*sin(rotation*3+i))+' '+(78+16*glow)+'% '+(66+4*variation*sin(rotation+i*1.7)+14*glow)+'%)');
 [...$('#slots').children].forEach((el,i)=>{
  const c=groups[i]?.voices.map(v=>colors[v.id]);
  if(c)el.style.background=c.length===1?c[0]:'linear-gradient(90deg,'+c.join(',')+')'
 })
}
function body(v,r,angle){
 const c=colors[v.id],u=rotation*1.45+v.id*2;
 const [,orbit,braid,bloom,flow]=morph;
 const force=Math.min(1.5,fold+burst*.7);
 ctx.save();ctx.translate(v.x,v.y);ctx.rotate(angle+.23*sin(u)+orbit*rotation+force*.48);ctx.scale(r,r);
 const halo=ctx.createRadialGradient(0,0,0,0,0,1.8);
 halo.addColorStop(0,c);halo.addColorStop(1,'transparent');ctx.globalAlpha=.13+.09*force;ctx.fillStyle=halo;ctx.fillRect(-2,-2,4,4);
 ctx.strokeStyle=c;
 // Precompute the centre line and the half-twisted transverse vectors.
 const points=[];
 for(let i=0;i<=144;i++){
  const p=i*PI/72,q=p/2+u+(.19+force*.85)*sin(2*p+u)+braid*sin(3*p-u);
  const wave=sin((2+v.id%3)*p+u);
  const width=.31+.045*wave+.06*v.pulse+.09*force;
  const radius=.82+(.09+.2*force)*wave+.35*bloom*cos(5*p+u)+.15*orbit*sin(p*3-u);
  const z=(.15+.22*force)*cos(2*p+u);
  const x=radius*cos(p)*(1.09+.36*flow);
  const y=radius*sin(p)*(.71-.32*flow)+z*.76;
  points.push([x+braid*.43*cos(2*p-u),y+braid*.42*sin(3*p+u)+flow*.32*sin(4*p+u)+force*.13*cos(7*p+u),
   width*cos(q)*cos(p),width*(cos(q)*sin(p)*.71+sin(q)*.76)]);
 }
 for(let j=0;j<=48;j++){
  const w=j/24-1;
  ctx.lineWidth=(j%48===0?1.55:.88)/r;
  ctx.globalAlpha=(.19+.31*w*w+.13*v.pulse)*(1-.36*bloom-.59*flow);
  ctx.beginPath();
  for(const p of points)ctx.lineTo(p[0]+w*p[2],p[1]+w*p[3]);
  ctx.stroke()
 }
 ctx.restore();
}
// Nummern liegen über allem, damit sie auch auf hellen Bändern lesbar sind.
function numbers(){
 ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='14px Georgia';
 for(const g of groups)for(const v of g.voices){
  ctx.fillStyle='#070b12d8';ctx.beginPath();ctx.arc(v.x,v.y,11,0,PI*2);ctx.fill();
  ctx.fillStyle=colors[v.id];ctx.fillText(v.id+1,v.x,v.y+1)
 }
}
// Lichtfleck an der Stelle, an der die Kamera Bewegung sieht
function light(){
 if(hand.amount<.02)return;
 const x=hand.x*W,y=top0+hand.y*(bottom0-top0),r=Math.min(W,H)*(.16+.2*hand.amount);
 const g=ctx.createRadialGradient(x,y,0,x,y,r);
 g.addColorStop(0,'rgba(255,240,214,'+(.12+.42*hand.amount)+')');g.addColorStop(1,'rgba(255,240,214,0)');
 ctx.globalAlpha=1;ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2)
}
function draw(dt){
 ctx.globalCompositeOperation='source-over';ctx.fillStyle='rgba(6,9,15,'+(1-.64*morph[4]-.08*energy)+')';ctx.fillRect(0,0,W,H);
 ctx.globalCompositeOperation='lighter';
 for(const [x,y,a] of stars){ctx.fillStyle='rgba(166,198,231,'+a*.46+')';ctx.fillRect(x*W,y*H,a*1.6,a*1.6)}
 light();
 const tall=W<H*.92,n=groups.length,free0=bottom0-top0,r=Math.min(W*(tall?.158:.105),free0*(tall?.135:.23));
 const mid=(top0+bottom0)/2;
 const grow=1-.17*morph[2]+.06*morph[3]+.06*morph[1]+.1*energy;
 groups.forEach((g,i)=>{
  const f=(i+.5)/n;
  const a=rotation+2*PI*f;
  const [free,orbit,braid,bloom,flow]=morph;
  const dx=tall?.172*sin(i*3.5-1+t*.15):.86*(f-.5);
  const dy=tall?.8*(f-.5):.16*sin(4*i+t*.19);
  // Die Körper neigen sich der Bewegung vor der Kamera zu.
  const lean=.3*hand.amount;
  let x=W*(.5+free*dx+orbit*.27*cos(a)+braid*.21*sin(2*a+f)+bloom*.25*cos(a)+flow*(tall?.21*sin(a):dx));
  let y=mid+free0*(free*dy+orbit*.3*sin(a)+braid*.28*cos(a)+bloom*.27*sin(a)+flow*(tall?dy:.24*sin(a)));
  x+=(hand.x*W-x)*lean;y+=(top0+hand.y*free0-y)*lean;
  const pull=g.x===undefined?1:1-Math.exp(-dt*1.6);
  if(g.x===undefined){g.x=x;g.y=y}
  g.x+=(x-g.x)*pull;g.y+=(y-g.y)*pull;
  g.size=r*(grow+.25*morph[2])*(g.voices.length===2?1.42-.2*bond(g):1.2);
 });
 // Gruppen halten Abstand, damit jede Einheit lesbar bleibt.
 for(let n=0;n<6;n++){
  for(let i=0;i<groups.length;i++)for(let j=i+1;j<groups.length;j++){
   const a=groups[i],b=groups[j],dx=b.x-a.x||.1,dy=b.y-a.y||.1,d=Math.hypot(dx,dy),gap=a.size+b.size-d;
   if(gap>0){const k=gap/d*.25;a.x-=dx*k;a.y-=dy*k;b.x+=dx*k;b.y+=dy*k}
  }
  for(const g of groups){
   g.x=Math.max(g.size*.92,Math.min(W-g.size*.92,g.x));
   g.y=Math.max(top0+g.size*.92,Math.min(bottom0-g.size*.92,g.y))
  }
 }
 groups.forEach((g,i)=>{
  const {x,y}=g,pair=g.voices.length===2,close=bond(g);
  for(const [j,v] of g.voices.entries()){
   const a=t*.47+i+PI*j,offset=pair?r*(.66-.24*close+Math.min(1,g.stress/tolerance(g))*.3):0;
   const tx=x+offset*cos(a)+r*.14*sin(t*.4+i),ty=y+offset*sin(a)+r*.12*cos(t*.32+i);
   const ease=v.x?1-Math.exp(-dt*2):1;
   v.x+=(tx-v.x)*ease;v.y+=(ty-v.y)*ease;
   v.pulse*=Math.exp(-dt*2.7)
  }
  if(pair){
   const [a,b]=g.voices;ctx.globalAlpha=1;ctx.strokeStyle='rgba(238,238,221,'+(.3+.4*close)+')';ctx.lineWidth=1+3.5*close;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke()
  }
  for(const v of g.voices)body(v,r*grow*(pair?.71:1)*(1+.12*v.pulse+.05*sin(t+v.id)),v.id*1.6-.6+g.stress*sin(t*4+v.id))
 });
 numbers()
}
let video=$('#eye'),analysis,streamV,streamA,lastPixels,prev=0;
video.muted=true;video.playsInline=true;
const eye=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
eye.canvas.width=24;eye.canvas.height=16;
// Wo und wie stark sich etwas bewegt (0 bis 1, seitenverkehrt wie ein Spiegel)
let noise=2;
function motion(p){
 const n=p.length/4,d=new Float32Array(n);let mean=0;
 for(let i=0;i<n;i++){d[i]=p[i*4+1]-lastPixels[i*4+1];mean+=d[i]/n}
 // Mittelwert abziehen: Automatische Belichtung soll nicht als Bewegung zählen.
 for(let i=0;i<n;i++)d[i]=Math.abs(d[i]-mean);
 noise+=(Math.min(8,[...d].sort((a,b)=>a-b)[n>>1])-noise)*.05;
 const limit=7+2*noise;let count=0,sum=0,x=0,y=0;
 for(let i=0;i<n;i++)if(d[i]>limit){count++;sum+=d[i];x+=d[i]*(i%24+.5);y+=d[i]*((i/24|0)+.5)}
 return count<3?{raw:0}:{raw:count/n*2.6,x:1-x/sum/24,y:y/sum/16}
}
// Eine Geste spielt die Stimme, der sie am nächsten ist. Oben klingt höher, unten tiefer.
const steps=[12,7,5,0,-5,-12];
function gesture(){
 const px=hand.x*W,py=top0+hand.y*(bottom0-top0);
 const near=groups.flatMap(g=>g.voices.map(v=>[g,v,Math.hypot(v.x-px,v.y-py)])).sort((a,b)=>a[2]-b[2])[0];
 if(!near)return;
 const [g,v]=near,lift=steps[Math.min(5,Math.floor(hand.y*6))];
 play(v,0,lift);
 // Ein vertrautes Paar antwortet gemeinsam.
 for(const w of g.voices)if(w!==v&&bond(g)>.3)play(w,.26*(1-bond(g)),lift)
}
function breathe(){
 if(!air)return;
 const now=audio.currentTime,a=hand.amount,root=2**([0,-5,2,5,-2][scene]/12);
 air.gain.gain.setTargetAtTime(.34*a,now,a>.05?.07:.3);
 air.filter.frequency.setTargetAtTime(260*2**(4.2*(1-hand.y)*Math.min(1,.4+a)),now,.09);
 air.pan.pan.setTargetAtTime(Math.max(-1,Math.min(1,hand.x*2-1)),now,.1);
 air.tones.forEach((o,i)=>o.frequency.setTargetAtTime([110.12,146.83,220.25][i]*root*2**(bend/12),now,.25));
 wet.gain.setTargetAtTime(Math.min(1,space+.5*room),now,.12)
}
const sensors=[false,true].map(cam=>{
 const key=cam?'cam':'mic',title=cam?'Kamera':'Mikrofon',box=document.createElement('div');
 const cfg={sensitivity:64,strength:85,value:0,above:false,last:-2};
 box.innerHTML='<hr><button id="'+key+'">'+title+' aus</button><label>Signal<select><option>'+(cam?'Bewegung':'Lautstärke')+'</option><option>'+(cam?'Helligkeit':'Höhen')+'</option></select></label><meter min="0" max="1" aria-label="'+title+'"></meter><label>Wirkung<select><option>Impuls</option><option>Faltung</option><option>Tonhöhe</option><option>Farbwechsel</option><option>Klangschichten</option><option>Zusammenspiel</option></select></label>';
 $('#sensors').append(box);cfg.meter=box.querySelector('meter');[cfg.signal,cfg.target]=box.querySelectorAll('select');cfg.target.selectedIndex=5;
 cfg.readout=document.createElement('p');box.append(cfg.readout);
 slider(box,'Empfindlichkeit',64,n=>cfg.sensitivity=n);
 slider(box,'Stärke',85,n=>cfg.strength=n);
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
 document.body.classList.toggle('activeSensor',!!(streamV||streamA));document.body.classList.toggle('seeing',!!streamV);
 if(!streamV&&!streamA)$('#status').textContent='Sensoren aus · keine Aufzeichnung.';
 if(cam)hand.amount=0;else room=0;
 breathe();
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
 const s=await navigator.mediaDevices.getUserMedia(cam?{video:{width:160,height:120,facingMode:'user'}}:{audio:{echoCancellation:true}});
 if(cam){streamV=s;video.srcObject=s;await video.play()}
 else{streamA=s;analysis=audio.createAnalyser();analysis.fftSize=4096;audio.createMediaStreamSource(s).connect(analysis)}
 document.body.classList.add('activeSensor');document.body.classList.toggle('seeing',!!streamV);
 if(cam)$('#hint').textContent='Bewege eine Hand vor der Kamera. Oben klingt höher, unten tiefer.';
 $('#status').textContent='Sensor aktiv · lokale Verarbeitung. Pause beendet alle Sensoren.';

 if(!running)stopSensor(cam);else s.getTracks()[0].onended=()=>stopSensor(cam)
 }catch{stopSensor(cam);$('#hint').textContent=$('#status').textContent='Kein Zugriff. Prüfe HTTPS und die Freigabe im Browser.'}
 finally{b.disabled=false;syncStatus()}
 }
}
window.onpagehide=()=>{stopSensor(true);stopSensor(false)};
for(const bar of document.querySelectorAll('.indicators'))
 [...bar.children].forEach((el,i)=>el.onclick=()=>$(['#mute','#mic','#cam'][i]).click());
let lastSense=-2;
let lastTick=0;
const data=new Uint8Array(4096);
function sense(){
 if(clock-lastSense<.043)return;lastSense=clock;
 const step=clock-lastTick;lastTick=clock;
 let seen=0,heard=0;
 let pitch=0,shape=0,color=0,overlay=0,power=0;
 sensors.forEach((s,i)=>{
 let raw=0;
 if(!i&&analysis){

 if(s.signal.selectedIndex){
 analysis.getByteFrequencyData(data);raw=data.subarray(160,850).reduce((a,b)=>a+b,0)/19000
 }else{
 analysis.getByteTimeDomainData(data);
 raw=Math.sqrt(data.reduce((a,b)=>a+(b-128)**2,0)/data.length)/10
 }
 }
 if(i&&streamV&&video.readyState>=2){
 eye.drawImage(video,0,0,24,16);
 const p=eye.getImageData(0,0,24,16).data;
 const m=lastPixels?motion(p):{raw:0};
 if(m.raw){hand.x+=(m.x-hand.x)*.5;hand.y+=(m.y-hand.y)*.5}
 let light=0;for(let j=1;j<p.length;j+=4)light+=p[j];
 lastPixels=p;raw=s.signal.selectedIndex?light/97920:m.raw
 }
 const val=s.meter.value=Math.min(1,raw*(s.sensitivity/50)**2);
 const weight=s.strength/100;
 const mode=s.target.selectedIndex,all=mode===5,amount=val*weight;
 const peak=val>.5&&!s.above&&weight&&clock-s.last>.48;
 if(peak){
  s.last=clock;
  if(mode===0)impulse(undefined,undefined,weight*1.4);
  if(all||mode===4){
   burst=Math.max(burst,weight);
   if(!i){
    const voices=groups.flatMap(g=>g.voices);
    play(voices[Math.floor(Math.random()*voices.length)])
   }
  }
 }
 if(val>.5)s.above=true;else if(val<.35)s.above=false;
 if(mode===1||all)shape+=amount*(i?1.4:.85);
 if(mode===2)pitch+=amount;
 if(mode===3||all)color+=amount*(i?.65:1);
 if(mode===4||all){overlay+=amount;if(i)seen=amount;else heard=amount}
 if(all)power+=amount;
 const active=i?streamV:streamA;
 const effect=all?(i?'Klang, Form und Licht':'Klang, Hall und Form'):s.target.value;
 const info=active?s.signal.value+' → '+effect+' · '+(mode===0?(clock-s.last<.45?'Impuls ausgelöst':'wartet'):Math.round(amount*100)+' %'):'';
 if(s.readout.textContent!==info)s.readout.textContent=info;
 });
 fold+=(shape-fold)*.52;bend=Math.round(pitch*8);
 energy+=(Math.min(1,power)-energy)*.44;
 tint+=(color-tint)*.32;layers+=(overlay-layers)*.45;
 // Rasch ansprechen, langsam ausklingen
 hand.amount+=(seen-hand.amount)*(1-Math.exp(-step/(seen>hand.amount?.07:.45)));
 room+=(heard-room)*(1-Math.exp(-step/.2));
 if(streamV&&sensors[1].signal.selectedIndex===0&&hand.amount>.14&&seen>.08&&clock-hand.last>.62-.42*hand.amount){
  hand.last=clock;gesture()
 }
 breathe();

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

