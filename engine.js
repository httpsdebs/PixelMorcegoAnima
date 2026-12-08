'use strict';

const vertexSource = `#version 300 es
const vec2 quad[4] = vec2[4](vec2(-1.,-1.),vec2(1.,-1.),vec2(-1.,1.),vec2(1.,1.));
void main(){ gl_Position = vec4(quad[gl_VertexID],0.,1.); }`;

const fragmentHeader = `#version 300 es
precision highp float;
uniform vec2 uResolution, uPointer;
uniform float uTime;
uniform vec3 uClick;
out vec4 fragColor;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float fbm(vec2 p){
  return .57*noise(p)+.28*noise(p*2.03+7.1)+.15*noise(p*4.11-2.4);
}
`;

const clamp = (n, min=0, max=1) => Math.min(max, Math.max(min, n));
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

function fitCanvas(canvas, bounds=canvas) {
  const ratio = Math.min(devicePixelRatio || 1, 2);
  const width = Math.max(1, Math.round(bounds.clientWidth * ratio));
  const height = Math.max(1, Math.round(bounds.clientHeight * ratio));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
}

function createScene({surface, input=surface, sources, fallback, update=()=>{}, activate=()=>{}}) {
  const canvas = surface.querySelector('canvas');
  const standby = document.createElement('canvas');
  standby.setAttribute('aria-hidden','true');
  standby.hidden = true;
  canvas.after(standby);
  let gl, ctx, programs;
  const state = {time:0, pointer:[.5,.5], click:[.5,.5,-100], index:0, paused:false, uniforms:{}};
  let target = [.5,.5], raf = null, last = null;
  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    const success = gl.getShaderParameter(shader, gl.COMPILE_STATUS);
    const log = gl.getShaderInfoLog(shader);
    if (!success) throw Error(log || 'Falha ao compilar GLSL');
    if (log && log.trim()) console.warn(log);
    return shader;
  }
  function setup() {
    try {
      gl = canvas.getContext('webgl2', {antialias:false, alpha:false});
      if (!gl) throw Error('WebGL2 indisponível');
      const vertex = compile(gl.VERTEX_SHADER, vertexSource);
      programs = sources.map(source => {
        const program = gl.createProgram();
        const fragment = compile(gl.FRAGMENT_SHADER, source);
        gl.attachShader(program, vertex);
        gl.attachShader(program, fragment);
        gl.linkProgram(program);
        const log = gl.getProgramInfoLog(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(log || 'Falha ao ligar GLSL');
        if (log && log.trim()) console.warn(log);
        gl.detachShader(program, fragment);
        gl.deleteShader(fragment);
        return {program, locations:new Map()};
      });
      gl.deleteShader(vertex);
      gl.bindVertexArray(gl.createVertexArray());
      canvas.hidden = false;
      standby.hidden = true;
    } catch (error) {
      console.info(error.message);
      useFallback();
    }
  }
  function useFallback() {
    programs = null;
    canvas.hidden = true;
    standby.hidden = false;
    ctx = standby.getContext('2d');
  }
  function uniform(current, name, value) {
    if (!current.locations.has(name)) current.locations.set(name, gl.getUniformLocation(current.program, name));
    const location = current.locations.get(name);
    if (location === null) return;
    if (typeof value === 'number') gl.uniform1f(location,value);
    else if (value.length === 2) gl.uniform2fv(location,value);
    else gl.uniform3fv(location,value);
  }
  function render(now) {
    raf = null;
    if (document.hidden) return;
    const moving = !reduced.matches && !state.paused;
    const elapsed = last === null ? 0 : (now-last)/1000;
    const dt = Math.min(elapsed,.05);
    last = moving ? now : null;
    if (moving) state.time += dt;
    const easing = moving ? 1-Math.exp(-12*dt) : 1;
    state.pointer = state.pointer.map((value,i)=>value+(target[i]-value)*easing);
    const active = programs ? canvas : standby;
    fitCanvas(active,surface);
    update(state,moving ? dt : 0,moving ? elapsed : 0);
    const width = active.width, height = active.height;
    if (programs) {
      const current = programs[state.index];
      gl.viewport(0,0,width,height);
      gl.useProgram(current.program);
      for (const [name,value] of Object.entries({
        uResolution:[width,height],uTime:state.time,uPointer:state.pointer,uClick:state.click,...state.uniforms
      })) uniform(current,name,value);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    } else if (ctx) fallback(ctx,width,height,state);
    if (moving) redraw();
  }
  function redraw() {
    if (!document.hidden && raf === null) raf = requestAnimationFrame(render);
  }
  function position(event) {
    const box = surface.getBoundingClientRect();
    return [clamp((event.clientX-box.left)/box.width),clamp(1-(event.clientY-box.top)/box.height)];
  }
  input.addEventListener('pointermove',event=>{target=position(event);redraw();});
  input.addEventListener('click',event=>{
    target = event.detail ? position(event) : [.5,.5];
    state.click = [...target,state.time];
    activate(state,event);
    redraw();
  });
  input.addEventListener('pointerleave',()=>{target=[.5,.5];redraw();});
  document.addEventListener('visibilitychange',()=>{
    if (raf !== null) cancelAnimationFrame(raf);
    raf = null;
    last = null;
    redraw();
  });
  reduced.addEventListener('change',redraw);
  new ResizeObserver(redraw).observe(surface);
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();useFallback();redraw();});
  canvas.addEventListener('webglcontextrestored',()=>{setup();redraw();});
  setup();
  redraw();
  return {state,redraw};
}

function glow(ctx,x,y,r,color) {
  const gradient=ctx.createRadialGradient(x,y,0,x,y,r);
  gradient.addColorStop(0,color);
  gradient.addColorStop(1,'transparent');
  ctx.fillStyle=gradient;
  ctx.fillRect(x-r,y-r,2*r,2*r);
}
