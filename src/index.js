import {clamp,grid,poseMesh,validate} from './geometry.js'
import {prepareKeyforms} from './keyforms.js'
import {renderer} from './renderer.js'
export {Material,surfaces} from './materials.js'
export {createClip, spring} from './motion.js'

const defaults = {
  yaw:0, pitch:0, roll:0, blink:0, breath:0, wind:0, gaze:[0,0],
  light:[-.82,-.65,.56], intensity:1, materials:true, shadows:true, mode:'lit', wire:false, hidden:[]
}
const limits = {yaw:22,pitch:10,roll:9,blink:1,breath:1,wind:1,intensity:1.25}
const vector=(v,n)=>Array.isArray(v) && v.length===n && v.every(Number.isFinite)
export function parameters(input={}) {
  const p={...defaults,...input}
  for(const [name,max] of Object.entries(limits)) {
    if(!Number.isFinite(p[name]))throw Error('Invalid '+name)
    p[name]=clamp(p[name],name==='blink'||name==='intensity'?0:-max,max)
  }
  if(!vector(p.light,3)||Math.hypot(...p.light)<1e-6)throw Error('Light needs a non-zero XYZ direction')
  if(!vector(p.gaze,2))throw Error('Expected XY gaze')
  p.gaze=p.gaze.map(v=>clamp(v,-1,1))
  if(!['flat','lit','normals','materials'].includes(p.mode))throw Error('Invalid mode')
  if(!Array.isArray(p.hidden)) throw Error('Expected hidden layer IDs')
  return p
}

// The caller owns the canvas. One canvas per live instance, no shared GL state.
export function createKite(canvas, rig, atlas, normals=null) {
  const width=atlas.naturalWidth||atlas.width, height=atlas.naturalHeight||atlas.height
  if(!width||!height) throw Error('Decode atlas before calling createKite')
  if(normals && ((normals.naturalWidth||normals.width)!==width || (normals.naturalHeight||normals.height)!==height))
    throw Error('Normal map must match the colour atlas')
  validate(rig,width,height)
  const meshes=rig.layers.map(grid)
  const poseForms=rig.warps?prepareKeyforms(rig,meshes):null
  const gpu=renderer(canvas,rig,meshes,atlas,normals)
  let disposed=false
  return {
    info:{layers:meshes.map(m=>m.layer.id),triangles:meshes.reduce((s,m)=>s+m.indices.length/3,0)},
    draw(input) {
      if(disposed)throw Error('Kite instance has been disposed')
      const p=parameters(input)
      for(const m of meshes)poseMesh(m,rig,p)
      poseForms?.(p)
      gpu.draw(p)
      return canvas
    },
    destroy(){ if(!disposed)gpu.destroy(); disposed=true }
  }
}
