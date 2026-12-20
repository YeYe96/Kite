import {fitSurface,blendSurface} from './fit.js'
import {prepareNeck,poseTorso,mountOffset} from './neck.js'

// The same streamed grid as Kite's production renderer. Each vertex holds
// posed XYZ, atlas UV in pixels and an interpolated tangent-frame normal.
export const stride = 8
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const finite = (a, n) => Array.isArray(a) && a.length === n && a.every(Number.isFinite)
const rect = a => finite(a, 4) && a[2] > 0 && a[3] > 0

export function validate(rig, width, height) {
  if (!finite(rig?.size, 2) || !rig.size.every(x => x > 0) || !finite(rig.pivot, 2))
    throw Error('Expected positive rig.size and XY pivot')
  if (!Array.isArray(rig.layers) || !rig.layers.length) throw Error('No layers')
  if (rig.mount && (!finite(rig.mount.root,2)||!finite(rig.mount.seam,2)||
      rig.mount.seam[0]<=rig.mount.root[0]||rig.mount.seam[0]>=rig.size[1]))
    throw Error('Invalid mount anchors')
  if (rig.regionAt != null && typeof rig.regionAt!=='function')throw Error('Invalid regionAt')
  const ids = new Set()
  for (const {id, source, box, shape, grid, group, cast, receive, lift, flex, eyes, bumps, region, trail, covered} of rig.layers) {
    if (!id || typeof id !== 'string' || ids.has(id)) throw Error('Missing or duplicate layer id')
    ids.add(id)
    if (!rect(source) || source[0] < 0 || source[1] < 0 ||
        source[0] + source[2] > width || source[1] + source[3] > height)
      throw Error(id + ': source outside atlas')
    if (!rect(box) || !finite(shape, 5) || shape[2] <= 0 || shape[3] <= 0) throw Error(id + ': invalid box or shape')
    if (!finite(grid, 2) || !grid.every(x => Number.isInteger(x) && x > 0) ||
        (grid[0] + 1) * (grid[1] + 1) > 65535) throw Error(id + ': invalid grid')
    if (group==='neck'&&!rig.mount)throw Error(id + ': neck requires a mount')
    if (region!=null&&(!rig.regionAt||!Number.isInteger(region)||region<0||region>255))
      throw Error(id + ': invalid region')
    if (covered && (region==null||!Number.isInteger(covered.region)||covered.region<0||
        covered.region>255||covered.by===id||!rig.layers.some(l=>l.id===covered.by)))
      throw Error(id + ': invalid cover')
    if (trail && (!finite(trail,3)||trail[1]<=trail[0]))throw Error(id + ': invalid trail')
    if (!['head','neck','body','fixed'].includes(group)) throw Error(id + ': invalid group')
    if (cast != null && (!Number.isInteger(cast) || cast < 0 || cast > 3)) throw Error(id + ': invalid cast channel')
    if (receive && (!finite(receive, 4) || receive.some(x=>x<0 || x>1))) throw Error(id + ': invalid receive mask')
    if (lift != null && !Number.isFinite(lift)) throw Error(id + ": invalid lift")
    if (flex != null && !Number.isFinite(flex)) throw Error(id + ': invalid flex')
    if (eyes && (!Array.isArray(eyes) || eyes.length > 2 || !eyes.every(v=>finite(v,4) && v[2]>0 && v[3]>0)))
      throw Error(id + ': expected at most two eye apertures')
    if (bumps && (!Array.isArray(bumps) || !bumps.every(v=>finite(v,5) && v[2]>0 && v[3]>0)))
      throw Error(id + ': invalid relief bump')
  }
}

// A shallow dome plus optional elliptical relief. All dimensions, including
// depth, are in rest-space pixels. Derivatives stay smooth at the silhouette.
function surface(layer, x, y) {
  const [cx,cy,rx,ry,depth] = layer.shape
  const u = (x-cx)/rx, v = (y-cy)/ry
  const d = Math.exp(-.87 * (u*u + v*v))
  let z = depth * (1.7*d - .7)
  let dx = -2.958*depth*d*u/rx, dy = -2.958*depth*d*v/ry
  for (const [bx,by,bw,bh,amount] of layer.bumps ?? []) {
    const s = (x-bx)/bw, t = (y-by)/bh
    const a = amount * Math.exp(-s*s-t*t)
    z += a
    dx -= 2*a*s/bw
    dy -= 2*a*t/bh
  }
  return [z,-dx,-dy]
}

export function grid(layer) {
  const [w,h] = layer.grid
  const [x,y,width,height] = layer.box
  const [tx,ty,tw,th] = layer.source
  const indices = new Uint16Array(w*h*6)
  const rest = new Float32Array((w+1)*(h+1)*stride)
  let k = 0
  for (let j=0; j<=h; j++) for (let i=0; i<=w; i++) {
    const n = j*(w+1)+i
    const u=i/w, v=j/h, px=x+width*u, py=y+height*v
    const [z,nx,ny] = surface(layer,px,py)
    const uv=layer.mapUV?layer.mapUV(tx+tw*u,ty+th*v):[tx+tw*(layer.mirror?1-u:u),ty+th*v]
    if(!finite(uv,2)||uv[0]<tx||uv[1]<ty||uv[0]>tx+tw||uv[1]>ty+th)
      throw Error(layer.id + ': invalid UV')
    rest.set([px,py,z,...uv,nx,ny,1],n*stride)
    if (i<w && j<h) {
      indices.set([n,n+1,n+w+2,n,n+w+2,n+w+1],k)
      k+=6
    }
  }
  const mesh = { layer, rest, data: rest.slice(), indices }
  prepareNeck(mesh,stride)
  if(layer.fit) {
    const {pivot}=layer.fit
    if(!finite(pivot,2)||layer.group!=='head')throw Error('Invalid fit pivot or group')
    mesh.fit=fitSurface(rest,stride,layer.fit,(x,y,yaw,pitch)=>{
      const a=yaw*Math.PI/180,b=pitch*Math.PI/180,z=surface(layer,x,y)[0]
      return [pivot[0]+(x-pivot[0])*Math.cos(a)+((y-pivot[1])*Math.sin(b)+z*Math.cos(b))*Math.sin(a),
              pivot[1]+(y-pivot[1])*Math.cos(b)-z*Math.sin(b)]
    })
  }
  return mesh
}

export function poseMesh(mesh, rig, params) {
  const {rest:r, data:d, layer} = mesh
  if (layer.group === 'fixed') return
  if (rig.mount && (layer.group==='body'||layer.group==='neck')) return poseTorso(mesh,rig,params,stride)
  const [cx,cy] = rig.pivot
  const [width,height] = rig.size
  const head = layer.group === 'head'
  const rad = Math.PI/180
  const a = params.yaw*rad, b = params.pitch*rad, t = params.roll*rad
  const sy=Math.sin(a), cyaw=Math.cos(a), sp=Math.sin(b), cp=Math.cos(b)
  const st=Math.sin(t), ct=Math.cos(t)
  const [mx,my]=mountOffset(rig,params)
  const corrections=mesh.fit?blendSurface(mesh.fit,params):[]
  for (let i=0; i<r.length; i+=stride) {
    const x=r[i]-cx, y=r[i+1]-cy, z=r[i+2]
    const nx=r[i+5], ny=r[i+6]
    if (!head) {
      const top = clamp((height-r[i+1])/(height-cy),0,1)
      d[i] = r[i]+width*.055*sy*top*top
      d[i+1] = r[i+1]+my*top
      continue
    }
    const flex = (layer.flex ?? 0)*params.wind * Math.min(1,(x/layer.shape[2])**2)
    const depth = y*sp + z*cp
    let u = x*cyaw + depth*sy, v = y*cp-z*sp
    const k=i/stride*2
    for(const [field,w] of corrections) {
      u+=field[k]*w
      v+=field[k+1]*w
    }
    const trail=layer.trail
    const w=trail?clamp((r[i+1]-trail[0])/(trail[1]-trail[0]),0,1):0
    // Tuck the inner hair behind the jaw. Moving the entire rear cutout
    // opens a hairline crack where its UV boundary touches the cheek.
    const edge=trail?clamp((Math.abs(x)/layer.shape[2]-.39)/.16,0,1):0
    const lag=trail?edge*w*w*(3-2*w)*(sy*trail[2]-params.wind*4):0
    d[i] = cx + mx + u*ct-v*st + flex - lag
    d[i+1] = cy + my + u*st+v*ct + flex*x/width
    d[i+2] = depth*cyaw - x*sy
    const nz = ny*sp + cp
    const tx = nx*cyaw+nz*sy, ty=ny*cp-sp
    d[i+5] = tx*ct - ty*st
    d[i+6] = ty*ct + tx*st
    d[i+7] = nz*cyaw - nx*sy
  }
}
