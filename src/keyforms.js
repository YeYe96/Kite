// Local keyforms are prepared once per character. Each warp deforms its
// child's grid. The same posed XY stream feeds the colour and shadow passes.
import {stride} from './geometry.js'

function prepare(node,parents,snap) {
  const {id,grid,box,axes={},parent}=node
  if(!id||!Array.isArray(grid)||grid.length!==2||!grid.every(n=>Number.isInteger(n)&&n>0)
    ||!Array.isArray(box)||box.length!==4||!box.every(Number.isFinite)||box[2]<=0||box[3]<=0)
    throw Error('Invalid keyform grid '+id)
  if(parent!=null&&!parents.has(parent))throw Error('Missing or unordered warp '+parent)
  const [w,h]=grid,[x,y,width,height]=box
  const axesList=Object.entries(axes)
  let combinations=[{}]
  for(const [key,keys] of axesList){
    if(!Array.isArray(keys)||!keys.length||keys.some((k,i)=>!Number.isFinite(k)||(i>0&&k<=keys[i-1])))
      throw Error('Unordered keys for '+key)
    combinations=keys.flatMap(value=>combinations.map(p=>({...p,[key]:value})))
  }
  const result=new Float32Array(2*(w+1)*(h+1))
  const forms=combinations.map(p=>{
    const xy=new Float32Array(result.length),alpha=node.opacity?.(p)??1
    for(let j=0,k=0;j<=h;j++)for(let i=0;i<=w;i++){
      const u=i/w,v=j/h,X=x+u*width,Y=y+v*height
      const [px,py]=node.move?node.move(X,Y,p,u,v):[X,Y]
      xy[k++]=px;xy[k++]=py
    }
    if(!xy.every(Number.isFinite)||!Number.isFinite(alpha)||alpha<0||alpha>1)
      throw Error('Invalid keyform on '+id)
    return {xy,alpha}
  })
  const ancestor=parents.get(parent)
  function pose(values) {
    // The first parameter is the fastest varying index in the form table.
    let active=[[0,1]],step=1
    for(const [key,keys] of axesList){
      let value=values[key]
      if(!Number.isFinite(value))throw Error('Missing channel '+key)
      let j=0
      while(j+1<keys.length&&keys[j+1]<=value)j++
      if(snap){
        if(Math.abs(value-keys[j])<=snap)value=keys[j]
        else if(j+1<keys.length&&keys[j+1]-value<snap) value=keys[++j]
      }
      const t=j+1===keys.length?0:Math.max(0,(value-keys[j])/(keys[j+1]-keys[j]))
      const next=[]
      for(const [start,weight] of active){
        next.push([start+j*step,weight*(1-t)])
        if(t)next.push([start+(j+1)*step,weight*t])
      }
      active=next
      step*=keys.length
    }
    result.fill(0)
    let alpha=0
    for(const [i,weight] of active){
      const form=forms[i]
      alpha+=form.alpha*weight
      for(let k=0;k<result.length;k++)result[k]+=form.xy[k]*weight
    }
    if(ancestor)ancestor.project(result)
    return alpha
  }
  function project(points) {
    for(let k=0;k<points.length;k+=2){
      const col=(points[k]-x)*w/width,row=(points[k+1]-y)*h/height
      const i=Math.max(0,Math.min(w-1,Math.floor(col)))
      const j=Math.max(0,Math.min(h-1,Math.floor(row)))
      const a=col-i,b=row-j
      let top=2*(j*(w+1)+i),lower=top+2*(w+1)
      for(let d=0;d<2;d++,top++,lower++){
        points[k+d]=(1-b)*((1-a)*result[top]+a*result[top+2])+
          b*((1-a)*result[lower]+a*result[lower+2])
      }
    }
  }
  return {pose,project,result}
}

export function prepareKeyforms(rig,meshes){
  if(typeof rig.channels!=='function')throw Error('Keyform rigs require channels')
  const snap=rig.snap??0
  if(!Number.isFinite(snap)||snap<0)throw Error('Invalid key tolerance')
  const warps=new Map()
  for(const warp of rig.warps){
    if(warps.has(warp.id))throw Error('Duplicate warp '+warp.id)
    warps.set(warp.id,prepare(warp,warps,snap))
  }
  const layers=meshes.map(m=>{
    const form=prepare(m.layer,warps,snap)
    m.coverage={value:1}
    return {m,form}
  })
  return p=>{
    const values=rig.channels(p)
    for(const warp of warps.values())warp.pose(values)
    for(const {m,form} of layers){
      const alpha=form.pose(values)
      m.coverage.value=m.layer.reveal&&!p.hidden.includes(m.layer.reveal)?0:alpha
      for(let k=0,i=0;k<form.result.length;k+=2,i+=stride){
        m.data[i]=form.result[k]
        m.data[i+1]=form.result[k+1]
      }
    }
  }
}
