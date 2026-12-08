'use strict';

const source = fragmentHeader + `
uniform vec3 uAuto;
uniform float uCRT;
const vec3 navy=vec3(4,7,15)/255.;
const vec3 horizonBlue=vec3(10,22,40)/255.;
const vec3 moonlight=vec3(186,230,253)/255.;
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
void main(){
  vec2 uv=gl_FragCoord.xy/uResolution;
  float aspect=uResolution.x/uResolution.y;
  vec2 sky=uv+refraction(uv,uClick,aspect)+.7*refraction(uv,uAuto,aspect);
  vec2 point=sky*vec2(aspect,1.);
  vec2 lunar=(sky-vec2(.79,.77)+(uPointer-.5)*.013)*vec2(aspect,1.);
  float moonDistance=length(lunar);
  float ridges=.115+.085*fbm(vec2(sky.x*10.,3.))+.016*sin(sky.x*51.);
  float nearRidges=.064+.096*noise(vec2(sky.x*14.,9.));
  vec3 color=mix(navy,horizonBlue,pow(clamp(1.-sky.y,0.,1.),1.2));
  color+=moonlight*(.093*exp(-moonDistance*7.)+.80*(1.-smoothstep(.046,.049,moonDistance)));
  color+=moonlight*(skyStars(point,28.)*.66+skyStars(point+3.71,52.)*.29)*smoothstep(.16,.35,sky.y);
  color=mix(vec3(.022,.037,.064),color,smoothstep(ridges,ridges+.005,sky.y));
  color=mix(navy*.56,color,smoothstep(nearRidges,nearRidges+.004,sky.y));
  color+=cyan*ring(uv,uClick,aspect)+lime*ring(uv,uAuto,aspect)*.85;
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
let x=.5,y=.48,vx=0,vy=0;
const starSeeds=Array.from({length:94},(_,i)=>[(i*79%101)/101,(i*59%97)/97,i%7]);

const sprites=spriteData.data.map(frame=>{
  const image=document.createElement('canvas');
  image.width=image.height=64;
  const pixels=image.getContext('2d');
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
  surface:cave,sources:[source],activate:ping,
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
    ctx.drawImage(sprites[frame],Math.round(x*overlay.width-size/2),Math.round((1-y)*overlay.height-size/2),size,size);
  },
  fallback(ctx,w,h,state){
    const gradient=ctx.createLinearGradient(0,0,0,h);
    gradient.addColorStop(0,'#04070f');
    gradient.addColorStop(1,'#0a1628');
    ctx.fillStyle=gradient;ctx.fillRect(0,0,w,h);
    glow(ctx,w*.79,h*.23,h*.33,'#bae6fd32');
    ctx.fillStyle='#bae6fd';ctx.beginPath();ctx.arc(w*.79,h*.23,h*.047,0,Math.PI*2);ctx.fill();
    for(const [sx,sy,seed] of starSeeds){
      ctx.globalAlpha=.54+.36*Math.sin(state.time*(.6+seed*.2)+sx*26);
      ctx.fillRect(sx*w,sy*h*.77,seed%3===0?2:1,seed%3===0?2:1);
    }
    ctx.globalAlpha=1;
    ctx.fillStyle='#050b17';
    ctx.beginPath();ctx.moveTo(0,h);
    for(let i=0;i<=60;i++) ctx.lineTo(w*i/60,h*(.865+.033*Math.sin(i*.35)+.019*Math.sin(i*1.9)));
    ctx.lineTo(w,h);ctx.fill();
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
