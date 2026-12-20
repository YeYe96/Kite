import {createKite,surfaces} from '../src/index.js'
import {portrait} from './robin/portrait.js'
import {poseAt} from './robin/clip.js'
import url from './robin/portrait.png'

const get=id=>document.getElementById(id)
const stage=get('stage'), canvas=document.querySelector('canvas')
const controls=['yaw','pitch','blink','intensity']
const choose=(type,value)=>document.querySelectorAll('[data-'+type+']').forEach(b=>{
  b.setAttribute('aria-pressed',b.dataset[type]===value)
})
const toggle=(id,value)=>get(id).setAttribute('aria-pressed',value)
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))

function boot(atlas,rig) {
  const kite=createKite(canvas,rig,atlas)
  const labels=['','皮肤','头发','眼睛','帽布','绒领','皮带','黄铜','围巾','夹克','编织绳']
  for(const [i,[name,color]] of surfaces.entries()){
    if(!i)continue
    const el=document.createElement('span')
    el.textContent=labels[i];el.dataset.en=name
    el.style.setProperty('--swatch',color)
    get('legend').append(el)
  }
  get('stats').textContent='WebGL 2   ·   '+kite.info.layers.length+' layers   ·   '+kite.info.triangles.toLocaleString('en-US')+' tris'
  let mode, tool, pose, light, playing, sweep, phase, time, zoom
  let tickId=0,last=0
  function moveLamp(x,y) {
    light=[clamp(x,-1,1),clamp(y,-1,1),.54]
    stage.style.setProperty('--x',(50+42*light[0])+'%')
    stage.style.setProperty('--y',(50+42*light[1])+'%')
  }
  function display() {
    choose('pose',playing?'':pose.yaw+','+pose.pitch)
    const lit=mode==='lit'
    get('sun').hidden=!lit||tool!=='light'
    get('legend').hidden=mode!=='materials'
    for(const id of ['intensity','shadows','materials','sweep'])get(id).disabled=!lit
    for(const id of controls) {
      const el=get(id)
      if(id!=='intensity') el.value=pose[id]
      const v=Number(el.value)
      el.previousElementSibling.textContent=id==='blink'||id==='intensity'?Math.round(v*100)+'%':v.toFixed(1)+'°'
    }
    get('time').value=time
    get('stamp').textContent=time.toFixed(2)
    for(const id of [...controls,'time']) {
      const el=get(id)
      el.style.setProperty('--fill',(el.value-el.min)/(el.max-el.min)*100+'%')
    }
    kite.draw({...pose, mode, light, intensity:+get('intensity').value, shadows:get('shadows').checked,
      materials:get('materials').checked,wire:get('wire').checked,hidden:get('cap').checked?[]:['cap']})
  }
  function tick(now) {
    tickId=0
    const dt=last?Math.min(.1,(now-last)/1000):0
    last=now
    if(playing) {
      time=(time+dt)%8
      pose=poseAt(time)
    }
    if(sweep) {
      phase+=dt*Math.PI/3
      moveLamp(.97*Math.sin(phase),-.64+.28*Math.sin(phase*2))
    }
    display()
    if(playing||sweep)tickId=requestAnimationFrame(tick)
  }
  function clock() {
    if(!tickId && (playing||sweep)){last=0;tickId=requestAnimationFrame(tick)}
    if(!playing&&!sweep){cancelAnimationFrame(tickId);tickId=0}
  }
  function play(value) {
    playing=value
    get('play').querySelector('path').setAttribute('d',playing?'M5 4h5v16H5zM14 4h5v16h-5z':'M6 4L20 12L6 20Z')
    toggle('play',playing)
    clock()
  }
  function scan(value) {
    sweep=value
    if(sweep)phase=Math.asin(clamp(light[0]/.97,-1,1))
    toggle('sweep',sweep)
    clock()
  }
  function crop(value) {
    zoom=value
    stage.classList.toggle('close',value)
    toggle('zoom',value)
  }
  function reset() {
    play(false); scan(false); crop(false)
    mode='lit';tool='light';time=0;pose=poseAt(0)
    moveLamp(-.7,-.51)
    choose('mode',mode);choose('drag',tool)
    get('cap').checked=get('materials').checked=get('shadows').checked=true
    get('wire').checked=false
    get('intensity').value=1
    display()
  }
  for(const b of document.querySelectorAll('[data-pose]'))b.onclick=()=>{
    play(false)
    const [yaw,pitch]=b.dataset.pose.split(',').map(Number)
    pose={...poseAt(0),yaw,pitch,body:yaw/20,gaze:[yaw/20,-pitch/10],blink:.19*Math.max(0,-pitch/10)}
    display()
  }
  for(const id of controls)get(id).oninput=()=>{
    if(id!=='intensity'){
      play(false)
      pose[id]=+get(id).value
      if(id==='yaw')pose.body=pose.yaw/20
      if(id==='yaw'||id==='pitch')pose.gaze=[pose.yaw/20,-pose.pitch/10]
    }
    display()
  }
  for(const id of ['cap','wire','shadows','materials'])get(id).onchange=display
  for(const b of document.querySelectorAll('[data-mode]'))b.onclick=()=>{
    mode=b.dataset.mode;choose('mode',mode)
    if(mode!=='lit') {scan(false);tool='head';choose('drag',tool)}
    display()
  }
  for(const b of document.querySelectorAll('[data-drag]'))b.onclick=()=>{
    tool=b.dataset.drag;choose('drag',tool)
    if(tool==='light'){mode='lit';choose('mode',mode)}
    else scan(false)
    display()
  }
  get('play').onclick=()=>play(!playing)
  get('time').oninput=()=>{
    play(false);time=+get('time').value;pose=poseAt(time);display()
  }
  get('reset').onclick=reset
  get('sweep').onclick=()=>{tool='light';choose('drag',tool);scan(!sweep);display()}
  get('zoom').onclick=()=>crop(!zoom)
  get('save').onclick=()=>{
    const a=document.createElement('a')
    a.href=canvas.toDataURL('image/png')
    a.download='Kite-Robin-'+mode+'.png'
    a.click()
  }
  function drag(e) {
    const b=stage.getBoundingClientRect()
    const x=(e.clientX-b.left)/b.width-.5,y=(e.clientY-b.top)/b.height-.5
    if(tool==='light'){
      scan(false);moveLamp(x/.42,y/.42)
    } else {
      play(false);pose.yaw=clamp(x*55,-20,20);pose.pitch=clamp(-y*28,-10,10);pose.body=pose.yaw/20
      pose.gaze=[pose.yaw/20,-pose.pitch/10]
    }
    display()
  }
  stage.onpointerdown=e=>{
    if(e.target.closest('button')||e.button!==0)return
    stage.setPointerCapture(e.pointerId);drag(e)
  }
  stage.onpointermove=e=>{if(stage.hasPointerCapture(e.pointerId))drag(e)}
  window.onkeydown=e=>{
    if(e.code==='Space'&&!e.repeat&&!e.target.closest('button,input[type=checkbox]')){
      e.preventDefault();play(!playing)
    }
  }
  let english=false
  const words=document.querySelectorAll('[data-en]')
  words.forEach(el=>el.dataset.zh=el.textContent)
  get('lang').onclick=()=>{
    english=!english
    document.documentElement.lang=english?'en':'zh-Hans'
    words.forEach(el=>el.textContent=english?el.dataset.en:el.dataset.zh)
    get('lang').textContent=english?'中文':'EN'
  }
  canvas.onwebglcontextlost=()=>fail('WebGL context lost. Reload the page to resume.')
  reset()
  document.body.dataset.ready='true'
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches) play(true)
}
function fail(e) {
  get('error').hidden=false
  get('error').textContent='预览启动失败，请使用支持 WebGL 2 的浏览器。\n'+String(e)
}
const image=new Image()
image.src=url
image.decode().then(()=>boot(image,portrait)).catch(fail)
