// The throat tucks behind the moving jaw and inside the front collar.
const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t)
const rad=Math.PI/180

export function throatWeights(neck,x,y) {
  const u=(x-neck.center)/neck.radius
  const seam=neck.base-neck.rise*Math.min(Math.abs(u),1)
  return [smooth((seam-y)/(seam-neck.top)),u,seam]
}

export function prepareNeck(mesh,stride) {
  const {layer,rest}=mesh
  if(layer.group!=='neck')return
  const {center,top,base,radius,rise}=layer.neck??{}
  if(![center,top,base,radius,rise].every(Number.isFinite)||
     radius<=0 || rise<0 || top>=base-rise)throw Error('Invalid neck anchors')
  const {contours}=layer.neck
  if(contours && (contours.length!==6||!contours.every(p=>p.length===3&&p.every(
    e=>e.length===2&&e.every(Number.isFinite)&&e[0]<e[1]))))throw Error('Invalid neck contours')
  const weights=new Float32Array(rest.length/stride*2)
  for(let i=0,k=0;i<rest.length;i+=stride,k+=2) {
    const [w,u]=throatWeights(layer.neck,rest[i],rest[i+1])
    weights[k]=w;weights[k+1]=u
    if(contours)rest[i]=center+section(contours[1],w,u)
    else rest[i]-=radius*u*.045*Math.sin(w*Math.PI)
    rest[i+2]=layer.shape[4]-radius*.54*u*u
  }
  mesh.neckWeights=weights
  updateNormals(rest,layer.grid,stride)
  mesh.data.set(rest)
}

function section(rows,w,u) {
  const j=w>.5?0:1
  const s=smooth(2*(1-w)-j),v=(u+1)*.5
  const a=rows[j],b=rows[j+1]
  return (a[0]+s*(b[0]-a[0]))*(1-v)+(a[1]+s*(b[1]-a[1]))*v
}

function contourPose(views,p) {
  const a=Math.min(Math.abs(p.yaw)/20,1), b=Math.min(Math.abs(p.pitch)/10,1)
  const side=views[p.yaw<0?0:2], pitch=views[p.pitch>0?4:3]
  const cross=p.pitch<0?a*b:0
  return views[1].map((row,j)=>row.map((v,i)=>{
    const diag=p.yaw<0?-views[5][j][1-i]:views[5][j][i]
    return v+(side[j][i]-v)*(a-cross)+(pitch[j][i]-v)*(b-cross)+(diag-v)*cross
  }))
}

// Sample the same moving torso for the head mount, collar and neck.
function chest(rig,p) {
  const {size:[,height],mount:{root,seam}}=rig
  const a=.185*p.yaw*rad
  const tilt=(.135*p.roll-.047*p.yaw)*rad
  const sn=Math.sin(a),cs=Math.cos(a)-1
  const breath=height*.008*p.breath
  const rx=root[1]*sn, sx=seam[1]*sn
  return {height,root,seam,tilt,sn,cs,breath,rx,sx}
}

export function mountOffset(rig,p) {
  if(!rig.mount) return [0,-rig.size[1]*.008*p.breath]
  const {rx,breath}=chest(rig,p)
  return [rx,-breath]
}

export function poseTorso(mesh,rig,p,stride) {
  const {layer,rest,data,neckWeights}=mesh
  const {height,root,seam,tilt,sn,cs,breath,rx,sx}=chest(rig,p)
  const yaw=p.yaw*rad, pitch=p.pitch*rad,roll=p.roll*rad
  const rows=layer.neck?.contours&&contourPose(layer.neck.contours,p)
  for(let i=0,k=0;i<rest.length;i+=stride,k+=2) {
    const x=rest[i]-rig.pivot[0],y=rest[i+1],z=rest[i+2]
    const upper=smooth((height-y)/(height-seam[0]))
    const blend=smooth((y-root[0])/(seam[0]-root[0]))
    data[i]=rest[i]+(x*cs+rx+(sx-rx)*blend)*upper
    data[i+1]=y+(x*tilt-breath)*upper
    data[i+2]=z+(z*cs-x*sn)*upper
    if(!neckWeights) continue
    const {radius,base}=layer.neck
    const w=neckWeights[k],u=neckWeights[k+1]
    const twist=.81*yaw*w
    const reach=radius*(.5-.19*u*u)
    data[i]+=rows?section(rows,w,u)+layer.neck.center-rest[i]:reach*Math.sin(twist)+x*(Math.cos(twist)-1)
    data[i]-=(base-y)*Math.sin(roll)*w*.44
    data[i+1]+=w*(x*.53*Math.sin(roll)-.56*radius*Math.sin(pitch))
    data[i+2]+=-x*Math.sin(twist)+w*(base-y)*Math.sin(pitch)*.32
  }
  updateNormals(data,layer.grid,stride)
}

// Estimate normals from tangents on the posed surface. Analytic
// rest normals alone would leave the light stuck to the neutral neckline.
function updateNormals(d,[w,h],stride) {
  const row=(w+1)*stride
  for(let y=0;y<=h;y++)for(let x=0;x<=w;x++){
    const i=y*row+x*stride
    const l=x?i-stride:i, r=x<w?i+stride:i
    const a=y?i-row:i, b=y<h?i+row:i
    const dx=d[r]-d[l],dy=d[r+1]-d[l+1],dz=d[r+2]-d[l+2]
    const ex=d[b]-d[a],ey=d[b+1]-d[a+1],ez=d[b+2]-d[a+2]
    const nx=dy*ez-dz*ey,ny=dz*ex-dx*ez,nz=dx*ey-dy*ex
    const length=Math.hypot(nx,ny,nz)||1
    d[i+5]=nx/length;d[i+6]=ny/length;d[i+7]=nz/length
  }
}
