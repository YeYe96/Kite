// A corrective pose is a list of XY correspondences in stage pixels.
// Fit the residual AFTER the 3D turn. The radial basis solve is performed
// at mesh creation, never per frame. All targets keep the same UVs.
const radial=(x,y,r)=>Math.exp(-.5*(x*x+y*y)/(r*r))

function solve(points,radius,project) {
  const a=points.map(([x,y,tx,ty],i)=>{
    const [px,py]=project(x,y)
    const row=points.map(([u,v])=>radial(x-u,y-v,radius))
    // Small ridge term keeps nearly coincident landmarks well conditioned.
    row[i]+=.018
    return [...row,tx-px,ty-py]
  })
  // Positive definite kernel with two right hand sides.
  for(let i=0;i<a.length;i++) {
    const pivot=a[i][i]
    for(let j=i;j<a[i].length;j++)a[i][j]/=pivot
    for(let k=0;k<a.length;k++)if(k!==i){
      const f=a[k][i]
      for(let j=i;j<a[i].length;j++)a[k][j]-=f*a[i][j]
    }
  }
  return a.map(row=>row.slice(-2))
}

export function fitSurface(rest,stride,fit,project) {
  const {radius,yaw,pitch,targets}=fit
  if(![radius,yaw,pitch].every(v=>Number.isFinite(v)&&v>0))throw Error('Invalid fit scale')
  const angles={left:[-yaw,0],right:[yaw,0],down:[0,-pitch],up:[0,pitch],
    leftDown:[-yaw,-pitch],rightDown:[yaw,-pitch]}
  const offsets={}
  for(const [name,points] of Object.entries(targets)){
    if(!Object.hasOwn(angles,name)||!Array.isArray(points)||!points.length||
      !points.every(p=>Array.isArray(p)&&p.length===4&&p.every(Number.isFinite)))
      throw Error('Invalid pose target '+name)
    const weights=solve(points,radius,(x,y)=>project(x,y,...angles[name]))
    const field=new Float32Array(2*rest.length/stride)
    for(let i=0,j=0;i<rest.length;i+=stride,j+=2) {
      let x=0,y=0
      for(let k=0;k<points.length;k++){
        const w=radial(rest[i]-points[k][0],rest[i+1]-points[k][1],radius)
        x+=w*weights[k][0];y+=w*weights[k][1]
      }
      field[j]=x;field[j+1]=y
    }
    offsets[name]=field
  }
  return {yaw,pitch,offsets}
}

export function blendSurface(fit,params) {
  const a=Math.min(1,Math.abs(params.yaw)/fit.yaw)
  const b=Math.min(1,Math.abs(params.pitch)/fit.pitch)
  const side=params.yaw>0?'right':'left'
  const vertical=params.pitch>0?'up':'down'
  const corner=params.pitch<0?fit.offsets[side+'Down']:null
  const ab=corner?a*b:0
  const active=[]
  for(const [field,w] of [[fit.offsets[side],a-ab],[fit.offsets[vertical],b-ab],[corner,ab]])
    if(field&&w)active.push([field,w])
  return active
}
