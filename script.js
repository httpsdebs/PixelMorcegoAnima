'use strict';

const source = fragmentHeader + `
uniform vec3 uAuto;
uniform float uCRT;
float sonar(vec2 uv, vec3 origin){
  float d = distance(uv, origin.xy);
  float age = max(0.,uTime-origin.z);
  float wave = sin((d - age * 0.65) * 45.0) * exp(-d * 4.0) * exp(-age * 2.2);
  return wave * exp(-abs(d-age*.65)*9.);
}
void main(){
  vec2 uv=gl_FragCoord.xy/uResolution;
  float wave=sonar(uv,uClick)+.62*sonar(uv,uAuto);
  vec2 fog=uv*vec2(5.,3.)+vec2(uTime*.12,-uTime*.08)+(uPointer-.5)*.23;
  fog+=wave*vec2(.27,-.12);
  vec2 moon=(uv-vec2(.78,.76))*vec2(uResolution.x/uResolution.y,1.);
  float d=length(moon);
  vec3 mist=vec3(fbm(fog+wave*.12),fbm(fog),fbm(fog-wave*.16));
  vec3 col=vec3(.035,.02,.078)+mist*vec3(.37,.19,.54)*(1.1-.68*uv.y+.45*exp(-d*5.));
  col+=vec3(.72,.52,.97)*( .19*exp(-d*7.)+ .68*(1.-smoothstep(.092,.098,d)));
  col+=max(wave,0.)*vec3(.21,.64,.85)+max(-wave,0.)*vec3(.37,.16,.51);
  col*=1.-uCRT*.09*(.5+.5*cos(gl_FragCoord.y*2.094));
  fragColor=vec4(col,1.);
}`;

const cave=document.querySelector('#cave');
const overlay=document.querySelector('#sprite');
const ctx=overlay.getContext('2d');
const mode=document.querySelector('#mode');
const crt=document.querySelector('#crt');
const sound=document.querySelector('#sound');
let audio, selected=-1, nextPulse=.6, auto=[.5,.5,-100];
let x=.5,y=.48,vx=0,vy=0;

const sprites=spriteData.data.map(frame=>{
  const image=document.createElement('canvas');
  image.width=image.height=64;
  const pixels=image.getContext('2d');
  frame.forEach((points,index)=>{
    pixels.fillStyle='#'+spriteData.colors[index];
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
    ctx.fillStyle='#090514';ctx.fillRect(0,0,w,h);
    glow(ctx,w*.78,h*.24,h*.40,'#8255b7');
    ctx.fillStyle='#d7b4ff';ctx.beginPath();ctx.arc(w*.78,h*.24,h*.091,0,Math.PI*2);ctx.fill();
    for(let i=0;i<12;i++) glow(ctx,w*(i+.5)/12,h*(.73+.12*Math.sin(i+state.time)),h*.36,'#7342aa38');
    for(const [px,py,stamp] of [state.click,auto]){
      const age=state.time-stamp;
      if(age>2) continue;
      ctx.strokeStyle='rgba(137,223,255,'+Math.exp(-age*2.2)+')';
      ctx.beginPath();ctx.ellipse(px*w,(1-py)*h,(.01+age*.65)*w,(.01+age*.65)*h,0,0,Math.PI*2);ctx.stroke();
    }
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
