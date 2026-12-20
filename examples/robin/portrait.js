// Keys in portrait pixels. A parent acts on its child's result, not on UVs.
// The cap and the skull share the same attachment, but have different depth.
import {Material as M} from '../../src/materials.js'
import {materialAt} from './surfaces.js'

function portraitMaterial(x,y,r,g,b){
  if(y<600){
    if(x>=1300)return y<410?materialAt(x-672,y+93,r,g,b):M.hair
    return x>=648?M.hair:materialAt(x,y,r,g,b)
  }
  if(x<1214)return materialAt(x+20,y-15,r,g,b)
  if(x<1510&&y<770)return M.scarf
  if(x<1510&&y>=990&&y<1060)return M.eye
  if(x<1510&&y>=1185)return M.hair
  return M.skin
}
const radial=(x,y)=>Math.exp(-x*x-y*y)
const clamp=x=>Math.max(0,Math.min(1,x))
const smooth=t=>clamp(t)**2*(3-2*clamp(t))
const signed=[-1,0,1],turn=[-20,-10,0,10,20],nod=[-10,0,10]
const angles={yaw:turn,pitch:nod}

export function channels(p){
  return {yaw:p.yaw,pitch:p.pitch,roll:p.roll,body:p.body??p.yaw/20,breath:p.breath,
    hair:p.wind,openL:1-p.blink,openR:1-p.blink,gaze:p.gaze[0],look:p.gaze[1],smile:p.smile??0}
}

const torso={
  id:'torso',box:[-240,-320,1680,1720],grid:[8,12],axes:{body:signed,breath:signed},
  move(x,y,{body,breath}){
    const w=smooth((1170-y)/604),s=x-600
    return [x+w*(body*21-s*.012*body*body),y-w*(breath*10+s*.035*body)]
  }
}
const joint={
  id:'joint',parent:'torso',box:[70,-165,1060,1000],grid:[2,2],axes:{roll:[-9,-4.5,0,4.5,9]},
  move(x,y,{roll}){
    const r=roll*Math.PI/180,c=Math.cos(r),s=Math.sin(r)
    return [600+c*(x-600)-s*(y-511),511+s*(x-600)+c*(y-511)]
  }
}
const face={
  id:'skull',parent:'joint',box:[212,48,776,646],grid:[26,23],axes:angles,
  move(x,y,{yaw,pitch}){
    const a=yaw/20,b=pitch/10,up=Math.max(0,b),down=Math.max(0,-b)
    const u=x-600,v=y-445
    const side=smooth((Math.abs(u)-92)/207)
    const jaw=radial(u/152,(v-173)/74)
    const ear=radial((Math.abs(u)-175)/75,(v-84)/62)
    // Robin has a 152 px pupil spacing. Eye sockets, muzzle and hair
    // move on different radii. Avoid pulling the lips as far as the nose.
    const eye=radial(u/179,(v+23)/82)
    const forelock=smooth((370-y)/110)
    const face=35-33*side-21*ear-5*jaw+4.5*eye+4*forelock-47*smooth((290-y)/180)
    const dx=a*face-u*a*a*(.041-.03*side)
    const dy=-b*(35-16*side-14*jaw-28*smooth((345-y)/222)-7*ear+6*forelock)
      -up*(4+2*eye)+down*eye-6*b*radial(u/80,(v-54)/49)
    return [x+dx,y+dy]
  }
}
const locks={
  id:'locks',parent:'skull',box:[235,62,730,610],grid:[14,15],axes:{hair:signed},
  move(x,y,{hair}){
    const w=smooth((Math.abs(x-600)-167)/130)*smooth((y-221)/191)
    return [x+hair*w*17,y+hair*w*(x-600)*.032]
  }
}
const crown={
  id:'brim',parent:'joint',box:[266,-30,668,454],grid:[18,13],axes:angles,
  move(x,y,{yaw,pitch}){
    const a=yaw/20,b=pitch/10,u=(x-600)/295
    const w=Math.exp(-1.18*u*u),peak=smooth((y-212)/119)
    const dx=a*(-5+(44+12*peak)*w)*smooth((y+21)/143)-6*u*a*a
    const dy=a*u*(5+5*peak)+a*a*3*peak-b*(6+(28+9*peak)*w*smooth((y-24)/191))
    return [x+dx,y+dy]
  }
}

const coat=[600,866,545,450,102],head=[600,422,324,354,144]
const lit={shape:head,receive:[0,1,0,0],lift:33}
const hair=[272,76,627,586]
const base={parent:'locks',box:hair,grid:[44,40],...lit}
const jacket={shape:coat,receive:[1,.8,0,0],parent:'torso'}
const throat={
  id:'throat',parent:'torso',box:[514,486,172,232],grid:[16,20],source:[1250,780,182,200],
  shape:[600,591,101,155,59],lift:12,receive:[1,0,0,0],
  axes:{...angles,roll:[-9,0,9]},
  move(x,y,{yaw,roll,pitch},u,v){
    const a=yaw/20,t=roll/9,s=u*2-1
    const w=smooth((697-y)/175)
    const edge=s*(86-8*Math.sin(v*Math.PI)-2*a*a*w)
    const offset=(a*6-t*13)*w+6*a*(1-s*s)*Math.sin(v*Math.PI)
    return [600+edge+offset,y+w*(t*s*7-pitch)]
  }
}
const neckShade={
  id:'jawShade',parent:'torso',box:[514,493,172,185],grid:[24,3],
  shape:throat.shape,source:[1625,795,17,17],axes:angles,
  opacity:()=>.34,
  move(x,y,{yaw,pitch},u,v){
    const a=yaw/20,b=pitch/10,s=u*2-1
    const w=77-1.5*a*a
    const bottom=673-42*Math.sqrt((s-.38*a)**2+.088)+4*s*a-b*(b>0?22:17)
    return [600+s*w+a*(6-5*v),490+(bottom-490)*v]
  }
}
const tendons=[-1,1].map(s=>({
  id:s>0?'tendonL':'tendonR',parent:'torso',axes:angles,shape:throat.shape,lift:12,
  source:[1680,790,20,75],box:[590+43*s,611,20,100],grid:[3,8],mirror:s>0,
  opacity:({yaw,pitch})=>clamp(.72-s*yaw*.029+pitch*.019),
  move(x,y,{yaw,pitch},u,v){
    return [x+s*(13-26*v)+yaw*.69*(1-v),y-(.85*pitch+s*.45*yaw)*(1-v)]
  }
}))
// Ear outline in the head drawing, from the top of the helix to the lobe.
// Each row gives the outer edge and the hairline on the face side.
// The two ears differ in height, so trace them independently.
const earRows=[
  [[365,174,175],[370,172,177],[375,168,178],[380,163,179],[385,158,181],
   [390,154,183],[395,154,185],[400,154,186],[405,155,189],[410,157,192],
   [415,159,195],[420,162,199],[425,166,200],[430,170,202],[435,175,204],
   [440,180,206],[445,185,208],[450,190,209],[453,194,208],[455,199,205],[464,207,208]],
  [[355,168,170],[360,164,173],[365,159,176],[370,155,178],[375,151,180],
   [380,150,181],[385,150,183],[390,151,185],[395,152,186],[400,153,189],
   [405,154,192],[410,156,194],[415,159,198],[420,162,200],[425,166,201],
   [430,170,202],[435,175,203],[440,180,205],[445,184,207],[450,190,208],
   [453,193,207],[455,198,204],[464,206,207]]
]

const features=[]
for(const i of [0,1]){
  const sign=i?1:-1,id=i?'L':'R',axis=i?'openL':'openR'
  const ox=1250+i*150,center=i?675:523,cx=i?682:516
  const axes={[axis]:[0,.15,.45,.80,1]}
  const feature={...lit,parent:'skull'}
  features.push(
    {...feature,id:'iris'+id,box:[center-24,410,48,48],source:[ox,1000,48,48],grid:[6,6],
      axes:{gaze:signed,look:signed},
      move:(x,y,p)=>[x+9.5*p.gaze,y+4.5*p.look]},
    {...feature,id:'lower'+id,box:[cx-55,433,110,32],source:[ox,1140,110,32],grid:[16,4],axes,
      opacity:p=>smooth((1-p[axis])/.22),
      move:(x,y,p,u,v)=>[x,440-10*(2*u-1)**2+16*p[axis]+v*(34-14*p[axis])]},
    {...feature,id:'waterline'+id,box:[cx-37,440,74,2],source:[1625,795,17,17],grid:[16,1],axes,
      opacity:p=>.73*smooth((1-p[axis])/.22)*smooth(p[axis]/.32),
      move(x,y,p,u,v){
        const q=2*u-1
        return [x,441-5.1*q*q+16*p[axis]+v*(1.55-1.25*q*q)]
      }},
    {...feature,id:'upper'+id,box:[cx-55,399,110,56],source:[ox,1070,110,56],grid:[18,8],axes,
      opacity:p=>smooth((1-p[axis])/.19),
      move(x,y,p,u,v){
        const q=2*u-1
        const top=404+10*q*q-1.6*sign*q
        const crease=444-24*p[axis]+(13*p[axis]-1)*q*q-2*sign*q
        return [x,top+(crease-top)*Math.min(1,v*56/42)+Math.max(0,v*56-42)]
      }},
    {...lit,id:'temple'+id,parent:'locks',mirror:!!i,
      box:[i?716:420,431,62,100],source:[782,452,20,16],grid:[5,earRows[i].length-1],
      axes:{yaw:[-20,-15,-11,-7,-4,-3,0,3,4,7,11,15,20]},
      opacity:p=>sign*p.yaw>=4?1:0,
      move(x,y,p,u,v){
        // Sweep the inked edge of a nape lock across the ear. Keep the
        // outer edge anchored inside the hair, clear of the background.
        const [row,outer,inner]=earRows[i][Math.round(v*(earRows[i].length-1))]
        const t=smooth((sign*p.yaw-4)/11)
        const s=i?1-u:u
        const overlap=1+2*smooth((426-row)/14)
        const leading=outer+(inner+overlap-outer)*t
        // The last UV column carries the original outline and alpha.
        const back=outer-5
        const edge=s>.8?leading+3.35:back+(leading-1.65-back)*s/.8
        const taper=.06+.94*smooth(Math.min(v,1-v)*10)
        const pos=outer+(edge-outer)*taper
        return [272+(i?655-pos:pos),76+row]
      }}
  )
}
const nose={...lit,parent:'skull',box:[571,476,54,60],grid:[12,10],
  axes:{yaw:[-20,-12,-5,0,5,12,20]}}
features.push({...nose,id:'bridge',source:[1620,610,54,60],
  move:(x,y,p)=>[x+22*p.yaw/20,y],opacity:p=>1-smooth(Math.abs(p.yaw)/12)})
for(const sign of [1,-1])features.push({...nose,id:sign>0?'noseR':'noseL',source:[1700,610,54,60],
  mirror:sign<0,opacity:p=>smooth(p.yaw*sign/12),
  move:(x,y,p)=>[x+22*p.yaw/20,y+1]})
features.push({...lit,id:'mouth',parent:'skull',box:[549,530,102,58],source:[1620,700,102,58],
  grid:[12,6],axes:{smile:signed},move:(x,y,p,u)=>[x+5*(2*u-1)*p.smile,y-8*(2*u-1)**2*p.smile]})

export const portrait={
  size:[1200,1080],pivot:[600,473],snap:.01,channels,materialAt:portraitMaterial,
  warps:[torso,joint,face,locks,crown],
  layers:[
    {...jacket,id:'jacket',source:[0,610,1214,648],box:[-8,537,1214,648],grid:[28,24]},
    {...base,id:'nape',source:[648,0,627,586]},
    throat,...tendons,neckShade,
    {...base,id:'head',source:[0,0,627,586],cast:0,
      bumps:[[596,506,30,47,5],[521,464,54,44,6],[677,464,54,44,6]]},
    ...features,
    {...jacket,id:'scarf',source:[1250,610,230,140],box:[486,631,230,140],grid:[12,8]},
    {...lit,id:'crown',parent:'locks',source:[1300,415,627,177],box:[272,76,627,177],grid:[44,12],reveal:'cap'},
    {id:'cap',parent:'brim',grid:[36,26],box:[294,7,614,371],source:[1300,0,626,399],
      shape:[600,232,352,390,193],cast:1,lift:62,
      move(x,y,p,u,v){
        const s=2*u-1
        return [x,y-27*smooth((v-.61)/.33)+16*s*s*s*s]
      }}
  ].map(l=>({...l,group:l.parent==='torso'?'body':'head'}))
}
