'use strict';

const source = fragmentHeader + `
uniform vec3 uAuto;
uniform float uCRT;
const vec3 navy=vec3(2,6,23)/255.;
const vec3 horizonBlue=vec3(10,51,104)/255.;
const vec3 moonlight=vec3(254,243,199)/255.;
const vec3 cyan=vec3(34,211,238)/255.;
const vec3 lime=vec3(163,230,53)/255.;

float ring(vec2 uv, vec3 origin, float aspect){
  float age=max(0.,uTime-origin.z);
  float radius=age*.57;
  float edge=abs(length((uv-origin.xy)*vec2(aspect,1.))-radius);
  return (1.-smoothstep(.0015,max(.0048,2./uResolution.y),edge))*exp(-age*1.6);
}
vec2 refraction(vec2 uv, vec3 origin, float aspect){
  vec2 axis=vec2(aspect,1.);
  vec2 delta=(uv-origin.xy)*axis;
  float distanceToOrigin=length(delta);
  float age=max(0.,uTime-origin.z);
  float crest=distanceToOrigin-age*.57;
  float ripple=sin(crest*95.)*exp(-abs(crest)*46.)*exp(-age*1.8);
  return delta/max(.01,distanceToOrigin)*ripple*.014/axis;
}
float skyStars(vec2 point,float gridSize){
  vec2 grid=point*gridSize;
  vec2 cell=floor(grid);
  float seed=hash(cell);
  vec2 offset=.18+.64*vec2(hash(cell+8.),hash(cell-13.));
  float distanceToStar=length(fract(grid)-offset);
  float radius=mix(.027,.11,hash(cell+21.));
  float pixel=max(.018,gridSize/uResolution.y*.7);
  float core=1.-smoothstep(radius*.42,radius+pixel,distanceToStar);
  float twinkle=.54+.46*sin(uTime*(.65+seed*1.6)+seed*29.);
  return step(.81,seed)*core*(.30+.70*twinkle);
}
float mountains(float x){
  return .13+.14*noise(vec2(x*7.,3.4))+.035*noise(vec2(x*24.,8.1))+.019*sin(x*36.);
}
float pines(vec2 uv){
  float column=uv.x*64.;
  float seed=hash(vec2(floor(column),19.));
  float ground=.078+.026*noise(vec2(uv.x*12.,13.));
  float tip=.027+.065*seed;
  float height=(uv.y-ground)/tip;
  float branch=fract(height*4.0);
  float width=(1.-height)*(.27+.19*branch);
  float tree=(1.-smoothstep(width,width+.065,abs(fract(column)-.5)))*step(0.,height)*step(height,1.);
  return max(tree,1.-smoothstep(ground,ground+.003,uv.y));
}
void main(){
  vec2 uv=gl_FragCoord.xy/uResolution;
  float aspect=uResolution.x/uResolution.y;
  vec2 sky=uv+refraction(uv,uClick,aspect)+.7*refraction(uv,uAuto,aspect);
  vec2 point=sky*vec2(aspect,1.);
  vec2 lunar=(sky-vec2(.79,.77)+(uPointer-.5)*.013)*vec2(aspect,1.);
  float moonDistance=length(lunar);
  float ridges=mountains(sky.x);
  vec3 color=mix(navy,horizonBlue,pow(clamp(1.-sky.y,0.,1.),1.2));
  float moon=1.-smoothstep(.054,.057,moonDistance);
  float mare=noise(lunar*61.+13.)*.075;
  color=mix(color,moonlight*(1.-mare),moon);
  color+=moonlight*.095*exp(-moonDistance*9.)*(1.-moon);
  float cloud=smoothstep(.55,.91,fbm(sky*vec2(7.,29.)+vec2(uTime*.023,2.)));
  color=mix(color,vec3(.14,.23,.35),cloud*.20*(1.-moon));
  color+=moonlight*(skyStars(point,28.)*.66+skyStars(point+3.71,52.)*.29)*smoothstep(.16,.35,sky.y);
  color=mix(vec3(.018,.032,.069),color,smoothstep(ridges,ridges+.004,sky.y));
  color=mix(color,navy*.56,pines(sky));
  color+=1.45*cyan*ring(uv,uClick,aspect)+lime*ring(uv,uAuto,aspect)*.85;
  color*=1.-uCRT*.075*(.5+.5*cos(gl_FragCoord.y*2.094));
  fragColor=vec4(color,1.);
}`;

const cave=document.querySelector('#cave');
const overlay=document.querySelector('#sprite');
const ctx=overlay.getContext('2d');
const mode=document.querySelector('#mode');
const crt=document.querySelector('#crt');
const sound=document.querySelector('#sound');
let audio, selected=-1, nextPulse=.6, auto=[.5,.5,-100];
let lastCursor=null, lastMotionPulse=-100, queuedPulse=null;
cave.addEventListener('pointermove',event=>{
  const box=cave.getBoundingClientRect();
  const cursor=[clamp((event.clientX-box.left)/box.width),clamp(1-(event.clientY-box.top)/box.height)];
  if(!lastCursor || Math.hypot(cursor[0]-lastCursor[0],cursor[1]-lastCursor[1])>.042){
    queuedPulse=cursor;
    lastCursor=cursor;
  }
});
cave.addEventListener('pointerleave',()=>{lastCursor=null;queuedPulse=null;});
let x=.5,y=.48,vx=0,vy=0;
const starSeeds=Array.from({length:94},(_,i)=>[(i*79%101)/101,(i*59%97)/97,i%7]);

const sprites=spriteData.data.map(frame=>{
  const image=document.createElement('canvas');
  image.width=image.height=64;
  const pixels=image.getContext('2d');
  pixels.fillStyle='#98e7fa';
  frame.forEach(points=>{
    for(let i=0;i<points.length;i+=2){
      const x=points.charCodeAt(i)-65, y=points.charCodeAt(i+1)-65;
      pixels.fillRect(x-1,y,3,1);
      pixels.fillRect(x,y-1,1,3);
    }
  });
  frame.forEach((points,index)=>{
    const color=spriteData.colors[index];
    pixels.fillStyle=({202020:'#646a9d','54556b':'#b0bde3'})[color] || '#'+color;
    for(let i=0;i<points.length;i+=2) pixels.fillRect(points.charCodeAt(i)-65,points.charCodeAt(i+1)-65,1,1);
  });
  return image;
});
function ping() {
  if (audio?.state !== 'running' || sound.getAttribute('aria-pressed') !== 'true') return;
  const tone=audio.createOscillator(), volume=audio.createGain(), now=audio.currentTime;
  tone.frequency.setValueAtTime(1260,now);
  tone.frequency.exponentialRampToValueAtTime(430,now+.19);
  volume.gain.setValueAtTime(.0001,now);
  volume.gain.exponentialRampToValueAtTime(.10,now+.025);
  volume.gain.exponentialRampToValueAtTime(.0001,now+.32);
  tone.connect(volume).connect(audio.destination);
  tone.start(now);
  tone.stop(now+.33);
}
sound.addEventListener('click',async()=>{
  const enabled=sound.getAttribute('aria-pressed')==='false';
  sound.setAttribute('aria-pressed',String(enabled));
  if (!enabled) { if(audio) await audio.suspend(); return; }
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    audio ??= new Audio();
    await audio.resume();
    ping();
  } catch {
    sound.setAttribute('aria-pressed','false');
    sound.textContent='Som indisponível';
  }
});

const scene=createScene({
  surface:cave,sources:[source],activate(state){
    ping();
    const [px,py]=state.click;
    if(reduced.matches){
      x=clamp(px,.1,.9);
      y=clamp(py,.13,.87);
      vx=vy=0;
      return;
    }
    // Impulse in normalized stage coordinates; the spring handles the return.
    const dx=px-x, dy=py-y;
    const distance=Math.hypot(dx,dy);
    const bearing=distance<.08 ? (x>.5?2.4:.74) : Math.atan2(dy,dx);
    vx=clamp(vx*.5+1.55*Math.cos(bearing),-2,2);
    vy=clamp(vy*.5+1.55*Math.sin(bearing),-2,2);
    auto=[x,y,state.time];
    nextPulse=state.time+1.4;
    queuedPulse=null;
  },
  update(state,dt){
    const type=mode.selectedIndex;
    const [px,py]=state.pointer;
    const t=state.time;
    const targetX=clamp(px+Math.sin(t*(type===1?3:1.1))*(type===1?.17:.05),.12,.88);
    const targetY=clamp(py+Math.cos(t*2)*(type===1?.14:.035),.15,.85);
    const spring=type===1?28:16;
    vx=(vx+(targetX-x)*spring*dt)*Math.exp(-6*dt);
    vy=(vy+(targetY-y)*spring*dt)*Math.exp(-6*dt);
    x=clamp(x+vx*dt,.10,.90);
    y=clamp(y+vy*dt,.13,.87);
    if(queuedPulse && t-lastMotionPulse>.46){
      auto=[...queuedPulse,t];
      lastMotionPulse=t;
      queuedPulse=null;
      nextPulse=Math.max(nextPulse,t+.7);
    }
    if (dt && t>=nextPulse) {
      auto=[x,y,t];
      nextPulse=t+(type===2?1.15:3.1);
      if(type===2) ping();
    }
    state.uniforms={uAuto:auto,uCRT:Number(crt.getAttribute('aria-pressed')==='true')};
    fitCanvas(overlay);
    ctx.clearRect(0,0,overlay.width,overlay.height);
    ctx.imageSmoothingEnabled=false;
    const frame=selected<0?Math.floor(t*(type===1?22:17))%sprites.length:selected;
    const size=Math.max(64,64*Math.floor(Math.min(overlay.width,overlay.height)/170));
    ctx.save();
    ctx.translate(Math.round(x*overlay.width),Math.round((1-y)*overlay.height));
    if(!reduced.matches) ctx.rotate(clamp(vx*.55,-.8,.8));
    ctx.drawImage(sprites[frame],-size/2,-size/2,size,size);
    ctx.restore();
  },
  fallback(ctx,w,h,state){
    const gradient=ctx.createLinearGradient(0,0,0,h);
    gradient.addColorStop(0,'#020617');
    gradient.addColorStop(1,'#0a3368');
    ctx.fillStyle=gradient;ctx.fillRect(0,0,w,h);
    glow(ctx,w*.79,h*.23,h*.33,'#fef3c731');
    ctx.fillStyle='#fef3c7';ctx.beginPath();ctx.arc(w*.79,h*.23,h*.054,0,Math.PI*2);ctx.fill();
    for(const [sx,sy,seed] of starSeeds){
      ctx.globalAlpha=.54+.36*Math.sin(state.time*(.6+seed*.2)+sx*26);
      ctx.fillRect(sx*w,sy*h*.77,seed%3===0?2:1,seed%3===0?2:1);
    }
    ctx.globalAlpha=1;
    ctx.fillStyle='#050b1a';
    ctx.beginPath();ctx.moveTo(0,h);
    for(let i=0;i<=60;i++) ctx.lineTo(w*i/60,h*(.865+.033*Math.sin(i*.35)+.019*Math.sin(i*1.9)));
    ctx.lineTo(w,h);ctx.fill();
    ctx.fillStyle='#01040e';
    ctx.fillRect(0,h*.922,w,h*.079);
    for(let i=0;i<50;i++){
      const x=(i+.5)*w/50;
      const top=h*(.855+.053*(i*13%23)/23);
      ctx.beginPath();ctx.moveTo(x,top);ctx.lineTo(x-w*.009,h*.94);ctx.lineTo(x+w*.009,h*.94);ctx.fill();
    }
    for(const [pulse,color] of [[state.click,'#22d3ee'],[auto,'#a3e635']]){
      const [px,py,stamp]=pulse,age=state.time-stamp;
      if(age>2.3) continue;
      ctx.globalAlpha=Math.exp(-age*1.6);
      ctx.strokeStyle=color;
      ctx.lineWidth=Math.max(2,h*.005);
      ctx.beginPath();ctx.arc(px*w,(1-py)*h,(.005+age*.57)*h,0,Math.PI*2);ctx.stroke();
    }
    ctx.globalAlpha=1;
    if(state.uniforms.uCRT){
      ctx.fillStyle='#09051426';
      for(let i=0;i<h;i+=3) ctx.fillRect(0,i,w,1);
    }
  }
});
mode.addEventListener('change',()=>{nextPulse=scene.state.time+.25;scene.redraw();});
crt.addEventListener('click',()=>{
  crt.setAttribute('aria-pressed',String(crt.getAttribute('aria-pressed')==='false'));
  scene.redraw();
});
const inspector=document.querySelector('#frames');
sprites.forEach((image,index)=>{
  const button=document.createElement('button');
  button.setAttribute('aria-label','Inspecionar quadro '+(index+1));
  button.setAttribute('aria-pressed','false');
  button.append(image);
  inspector.append(button);
  button.addEventListener('click',()=>{
    selected=selected===index?-1:index;
    Array.from(inspector.children).forEach((item,i)=>item.setAttribute('aria-pressed',String(i===selected)));
    scene.redraw();
  });
});
