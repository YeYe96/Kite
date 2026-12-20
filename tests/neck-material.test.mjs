import assert from 'node:assert/strict'
import test from 'node:test'
import {grid,poseMesh,stride} from '../src/geometry.js'
import {parameters} from '../src/index.js'
import {throatWeights} from '../src/neck.js'
import {Material,coefficients,register,surfaces} from '../src/materials.js'
import {robin} from '../examples/robin/rig.js'
import {portrait} from '../examples/robin/portrait.js'

const piece=id=>grid(robin.layers.find(l=>l.id===id))

// Sample the same diagonal and barycentric coordinates as the GPU triangles.
function sample({data,layer},x,y){
  const [l,t,w,h]=layer.box,[nx,ny]=layer.grid
  const u=(x-l)*nx/w,v=(y-t)*ny/h
  const i=(Math.floor(u)+(nx+1)*Math.floor(v))*stride
  const a=u%1,b=v%1
  return [0,1].map(k=>{
    const at=(r,c)=>data[i+k+(r*(nx+1)+c)*stride]
    return at(0,0)*(1-Math.max(a,b))+at(1,1)*Math.min(a,b)
      +Math.abs(a-b)*(a>b?at(0,1):at(1,0))
  })
}

test('six jaw poses follow the scarf-relative landmarks on the reference sheet',()=>{
  const face=piece('head'),scarf=piece('scarf')
  // Reference pixels. The drawing and rig have different resolutions.
  const targets=[[-20,0,-52,42],[0,0,0,38],[20,0,50,42],
    [0,-10,-1,31],[0,10,0,84],[20,-10,53,28]]
  for(const [yaw,pitch,dx,dy] of targets){
    const p=parameters({yaw,pitch})
    for(const m of [face,scarf])poseMesh(m,robin,p)
    const [x,y]=sample(face,600,638),[a,b]=sample(scarf,601,706)
    assert.ok(Math.abs((x-a)/1.77-dx)<4,'chin X '+yaw+','+pitch)
    assert.ok(Math.abs((b-y)/1.77-dy)<4,'chin Y '+yaw+','+pitch)
    for(const cx of [517,680]){
      const [left]=sample(face,cx-42,434),[right]=sample(face,cx+42,434)
      assert.ok(right-left>51&&right-left<102,'compressed eye at '+yaw+','+pitch)
    }
  }
})

test('turns have no discontinuities across the neutral pose or diagonal',()=>{
  const face=piece('head'),neck=piece('neck')
  for(const pitch of [-10,0,10]) {
    let last
    for(let yaw=-21;yaw<=21;yaw+=.5) {
      const p=parameters({yaw,pitch})
      for(const m of [face,neck])poseMesh(m,robin,p)
      const point=[...sample(face,600,638),...sample(neck,524,609)]
      if(last)point.forEach((v,i)=>assert.ok(Math.abs(v-last[i])<4))
      last=point
    }
  }
})

test('neck rises and twists independently between the rear hair and front scarf',()=>{
  const mesh=piece('neck'),{layer}=mesh,{neck}=layer
  const ids=robin.layers.map(l=>l.id)
  assert.deepEqual(ids.slice(1,5),['nape','neck','head','scarf'])
  assert.equal(robin.regionAt(628,690),1)
  assert.equal(robin.regionAt(628,782),2)
  assert.equal(robin.regionAt(198,491),3)
  const centerRow=row=>(row*(layer.grid[0]+1)+layer.grid[0]/2)*stride
  const high=centerRow(10),root=centerRow(27)
  for(const x of [neck.center,neck.center+60,neck.center-60]){
    const rootY=neck.base-neck.rise*Math.abs(x-neck.center)/neck.radius
    assert.ok(throatWeights(neck,x,rootY-80)[0]>.35)
    assert.ok(throatWeights(neck,x,rootY)[0]<1e-12)
  }
  for(const sign of [-1,1]){
    poseMesh(mesh,robin,parameters({yaw:20*sign}))
    assert.ok(sign*mesh.data[high+5]>.18)
    assert.ok(Math.abs(mesh.data[root+5])<.12)
  }
  poseMesh(mesh,robin,parameters({roll:4}))
  const seamY=mesh.data[root+1],upperY=mesh.data[high+1]
  poseMesh(mesh,robin,parameters({pitch:9,roll:4}))
  assert.ok(upperY-mesh.data[high+1]>4)
  assert.equal(mesh.data[root+1],seamY)
  assert.throws(()=>grid({...layer,neck:{...neck,base:neck.top}}))
  assert.throws(()=>grid({...layer,neck:{...neck,contours:[]}}))
})
test('example registers each material with a distinct ID',()=>{
  const samples={
    skin:[328,433,250,203,172], hair:[120,190,195,60,35],eye:[249,357,16,91,120],
    felt:[810,190,22,56,67],brass:[930,238,208,153,77],cord:[784,365,213,163,87],fleece:[400,740,242,213,179],
    leather:[357,933,75,52,44],scarf:[520,820,238,160,30],coat:[470,975,31,56,69]
  }
  for(const [name,args] of Object.entries(samples)){
    assert.equal(robin.materialAt(...args),Material[name],name)
  }
  assert.equal(Object.keys(samples).length,surfaces.length-1)
  assert.equal(coefficients(robin.optics).length,surfaces.length*3)
  assert.throws(()=>coefficients({eye:[1,2,3]}))
})

test('the cap braid stays separate from the brass fasteners in both atlases',()=>{
  assert.equal(Material.brass,7)
  assert.equal(Material.cord,10)
  const samples=[
    [743,374,91,63,34,Material.brass], [745,374,103,69,37,Material.cord],
    [939,338,107,76,40,Material.cord], [1080,359,138,94,47,Material.cord],
    [1127,374,95,62,31,Material.cord], [1129,374,156,116,66,Material.brass],
    [931,294,206,145,67,Material.brass], [810,336,36,52,65,Material.felt],
    [909,338,41,18,11,Material.cord], [710,311,132,116,88,Material.felt]
  ]
  for(const [x,y,r,g,b,id] of samples) {
    assert.equal(robin.materialAt(x,y,r,g,b),id)
    assert.equal(portrait.materialAt(x+672,y-93,r,g,b),id)
  }
})

test('a painted byte mask takes precedence, atlas dimensions and IDs are checked',()=>{
  const materialIds=Uint8Array.of(Material.skin,Material.eye)
  assert.equal(register({width:2,height:1},{materialIds}).ids,materialIds)
  assert.throws(()=>register({width:1,height:1},{materialIds}))
  assert.throws(()=>register({width:1,height:1},{materialIds:Uint8Array.of(255)}))
})
