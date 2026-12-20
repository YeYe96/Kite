import assert from 'node:assert/strict'
import test from 'node:test'
import {grid,poseMesh,stride} from '../src/geometry.js'
import {parameters} from '../src/index.js'
import {prepareKeyforms} from '../src/keyforms.js'
import {portrait} from '../examples/robin/portrait.js'
import {poseAt} from '../examples/robin/clip.js'

const square={id:'patch',box:[1,1,2,2],grid:[1,1],shape:[2,2,1,1,1],source:[0,0,2,2]}
function patch(fields,warps=[]){
  const mesh=grid({...square,...fields})
  const solve=prepareKeyforms({warps,channels:p=>p},[mesh])
  return {mesh,solve}
}
function point(mesh,col,row){
  const i=(row*(mesh.layer.grid[0]+1)+col)*stride
  return [mesh.data[i],mesh.data[i+1]]
}

test('uneven key intervals blend positions and opacity, holding the outside keys',()=>{
  const {mesh,solve}=patch({
    axes:{turn:[-1,0,2],lift:[0,4]},
    move:(x,y,{turn,lift},u)=>[x+10*turn**2+4*u*turn*lift,y+3*lift],
    opacity:({turn,lift})=>.5+.1*turn-.05*lift
  })
  // At turn=.5, the squared key values blend to 1.
  solve({turn:.5,lift:2})
  assert.deepEqual(point(mesh,0,0),[11,7])
  assert.deepEqual(point(mesh,1,1),[17,9])
  assert.ok(Math.abs(mesh.coverage.value-.45)<1e-6)
  solve({turn:7,lift:-1})
  assert.deepEqual(point(mesh,1,0),[43,1])
  assert.equal(mesh.coverage.value,.7)
  assert.throws(()=>solve({turn:1}),/Missing channel lift/)
})

test('a patch is positioned locally before its parent and grandparent project it',()=>{
  const base={box:[0,0,10,10],grid:[2,2]}
  const {mesh,solve}=patch({parent:'joint',move:(x,y)=>[x+1,y+1]},[
    {...base,id:'body',move:(x,y)=>[x+x*y/10,y]},
    {...base,id:'joint',parent:'body',move:(x,y)=>[x+2,y+3]}
  ])
  solve({})
  assert.deepEqual(point(mesh,0,0),[6,5])
  assert.ok(Math.abs(point(mesh,1,1)[0]-10.2)<1e-5)
  assert.equal(point(mesh,1,1)[1],7)
})

test('a missing or late parent and non-increasing key lists fail at preparation',()=>{
  assert.throws(()=>patch({parent:'skull'}),/Missing or unordered warp skull/)
  assert.throws(()=>patch({},[{...square,parent:'body'},{...square,id:'body'}]),/unordered warp body/)
  for(const yaw of [[-1,1,0],[0,0],[0,NaN],[]]){
    assert.throws(()=>patch({axes:{yaw}}),/Unordered keys for yaw/)
  }
})

function robin(){
  const meshes=portrait.layers.map(grid)
  const solve=prepareKeyforms(portrait,meshes)
  function draw(input){
    const p=parameters(input)
    for(const mesh of meshes)poseMesh(mesh,portrait,p)
    solve(p)
  }
  return {meshes,draw,byId:Object.fromEntries(meshes.map(m=>[m.layer.id,m]))}
}

test('Robin keeps every triangle upright through the clip, including blinks, and seeks without drift',()=>{
  const {meshes,draw,byId}=robin()
  const snapshot=()=>meshes.map(m=>[m.data.slice(),m.coverage.value])
  draw(poseAt(1.72))
  const closed=snapshot()
  assert.equal(byId.upperL.coverage.value,1)
  assert.equal(byId.upperR.coverage.value,1)
  for(let frame=0;frame<8*60;frame++){
    draw(poseAt(frame/60))
    for(const {layer,indices,data,coverage} of meshes){
      assert.ok(coverage.value>=0&&coverage.value<=1+1e-6)
      for(let i=0;i<indices.length;i+=3){
        const a=indices[i]*stride,b=indices[i+1]*stride,c=indices[i+2]*stride
        const area=(data[b]-data[a])*(data[c+1]-data[a+1])-(data[c]-data[a])*(data[b+1]-data[a+1])
        if(!(area>0))assert.fail(layer.id+' triangle '+i/3+' folded at frame '+frame)
      }
    }
  }
  draw(poseAt(1.72))
  assert.deepEqual(snapshot(),closed)
  draw(poseAt(0))
  const neutral=snapshot()
  assert.equal(byId.upperL.coverage.value,0)
  assert.equal(byId.crown.coverage.value,0)
  draw({hidden:['cap']})
  assert.equal(byId.crown.coverage.value,1)
  draw(poseAt(8))
  assert.deepEqual(snapshot(),neutral)
})

test('Robin turns above a planted neck base, then follows with both shoulders',()=>{
  const {draw,byId:{throat,jacket}}=robin()
  const [w,h]=throat.layer.grid
  const [cols,rows]=jacket.layer.grid
  const shoulders=()=>[point(jacket,4,rows/2),point(jacket,cols-4,rows/2)]
  draw({})
  const rest=shoulders()
  const top=[point(throat,0,0),point(throat,w,0)]
  const roots=[point(throat,0,h),point(throat,w,h)]
  for(const sign of [-1,1]){
    draw({yaw:20*sign,body:0})
    assert.deepEqual(shoulders(),rest)
    for(const [i,col] of [0,w].entries()){
      assert.deepEqual(point(throat,col,h),roots[i])
      assert.ok(sign*(point(throat,col,0)[0]-top[i][0])>2)
    }
    const midWidth=point(throat,w,h/2)[0]-point(throat,0,h/2)[0]
    assert.ok(midWidth<roots[1][0]-roots[0][0])
    draw({yaw:20*sign,body:sign})
    for(const [i,[x,y]] of shoulders().entries()){
      assert.ok(sign*(point(throat,i*w,h)[0]-roots[i][0])>3)
      assert.ok(sign*(x-rest[i][0])>3)
      assert.ok((i===0?1:-1)*sign*(y-rest[i][1])>3)
    }
  }
  for(const t of [1.1,4.3]){
    const {yaw,body}=poseAt(t)
    assert.ok(Math.abs(body*20)<Math.abs(yaw),'shoulders lag the head during a turn')
    assert.equal(Math.sign(body),Math.sign(yaw))
  }
})

test('optional channel tolerance holds near a key and leaves other rigs continuous',()=>{
  const layer={...square,axes:{wind:[-1,0,1]},move:(x,y,p)=>[x+17*p.wind,y]}
  for(const snap of [0,.01]){
    const mesh=grid(layer)
    const solve=prepareKeyforms({warps:[],channels:p=>p,snap},[mesh])
    for(const wind of [-.009,.0068,.011,.27]){
      solve({wind})
      const expected=Math.abs(wind)<snap?1:1+17*wind
      assert.ok(Math.abs(point(mesh,0,0)[0]-expected)<1e-5)
    }
  }
})
