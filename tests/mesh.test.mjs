import test from 'node:test'
import assert from 'node:assert/strict'
import {poseMesh,grid,stride,validate} from '../src/geometry.js'
import {parameters} from '../src/index.js'
import {robin} from '../examples/robin/rig.js'
import {poseAt} from '../examples/robin/clip.js'

test('fail early on broken or oversized grids, rects and channel masks',()=>{
  validate(robin,1254,1254)
  const replace=fields=>validate({...robin,layers:[{...robin.layers[0],...fields}]},1254,1254)
  for(const fields of [{grid:[255,255]},{source:[99,99,1200,10]},{cast:4},{receive:[0,2,0,0]},
    {eyes:[[40,20,-1,0]]},{shape:[1,2,3,0,5]},{lift:NaN}]){
    assert.throws(()=>replace(fields))
  }
  assert.throws(()=>parameters({yaw:NaN}))
  assert.throws(()=>parameters({mode:'unknown'}))
  assert.throws(()=>parameters({light:[0,0,0]}))
  assert.equal(parameters({yaw:180}).yaw,22)
})

test('extreme poses keep all triangles upright and texture coordinates attached',()=>{
  for(const layer of robin.layers) {
    const m=grid(layer),a=m.data,t=m.indices
    for(const yaw of [-22,-20,-10,0,10,20,22]) for(const pitch of [-10,-5,0,5,10])
    for(const roll of [-9,9]) for(const wind of [-1,1]){
      poseMesh(m,robin,parameters({yaw,pitch,roll,wind}))
      for(let i=0;i<t.length;i+=3) {
        const u=t[i]*stride,v=t[i+1]*stride,w=t[i+2]*stride
        const area=(a[v]-a[u])*(a[w+1]-a[u+1])-(a[v+1]-a[u+1])*(a[w]-a[u])
        assert.ok(area>0,layer.id+' folds')
      }
      for(let i=0;i<a.length;i+=stride){
        assert.equal(a[i+3],m.rest[i+3])
        assert.equal(a[i+4],m.rest[i+4])
      }
    }
  }
})

test('seek and replay have no history-dependent drift',()=>{
  const m=grid(robin.layers.find(l=>l.id==='head'))
  const sample=t=>poseMesh(m,robin,parameters(poseAt(t)))
  sample(2.34)
  const original=m.data.slice()
  for(let frame=0;frame<192;frame++)sample(frame/24)
  sample(2.34)
  assert.deepEqual(m.data,original)
  sample(8)
  assert.ok(m.data.every((x,i)=>x===m.rest[i]),'neutral pose')
})
