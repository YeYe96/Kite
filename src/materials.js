// IDs are stable, independent of the rig. ID zero uses classic cel lighting.
// The legend and GPU use the same palette. Roughness is a stylized exponent
// control, not a measured BRDF. Values are [roughness, gloss, edge scatter].
export const surfaces = [
  ['base',    '#64748b', .90,0,0],
  ['skin',    '#ffbc92', .81,.018,.046],
  ['hair',    '#bc4064', .42,.17,.11],
  ['eye',     '#15d8ed', .14,.88,.025],
  ['felt',    '#5462b0', .92,.025,.094],
  ['fleece',  '#fff2c4', .98,.010,.28],
  ['leather', '#8b4b27', .39,.185,.045],
  ['brass',   '#ffb01e', .23,.57,.155],
  ['scarf',   '#67bd88', .75,.06,.073],
  ['coat',    '#23394b', .84,.047,.073],
  ['cord',    '#bd8aff', .94,.018,.068]
]
export const Material=Object.freeze(Object.fromEntries(surfaces.map(([name],i)=>[name,i])))

export function register(atlas, rig) {
  const width=atlas.naturalWidth||atlas.width, height=atlas.naturalHeight||atlas.height
  if (rig.materialIds != null) {
    const ids=rig.materialIds
    if (!(ids instanceof Uint8Array) || ids.length!==width*height ||
        ids.some(i=>i>=surfaces.length)) throw Error('Invalid material IDs')
    return {width,height,ids}
  }
  if (!rig.materialAt) return {width:1,height:1,ids:new Uint8Array([0])}
  const temp=document.createElement('canvas')
  temp.width=width; temp.height=height
  const ctx=temp.getContext('2d')
  ctx.drawImage(atlas,0,0)
  const {data}=ctx.getImageData(0,0,width,height)
  const ids=new Uint8Array(width*height)
  for(let y=0,i=0;y<height;y++)for(let x=0;x<width;x++,i++){
    const p=4*i
    if(data[p+3]<5)continue
    const id=rig.materialAt(x,y,data[p],data[p+1],data[p+2])
    if(!Number.isInteger(id)||!surfaces[id])throw Error('Invalid material at '+x+','+y)
    ids[i]=id
  }
  return {width,height,ids}
}

export function coefficients(overrides={}) {
  return surfaces.flatMap(([name,hex,...params])=>{
    const values=overrides[name]??params
    if(!Array.isArray(values)||values.length!==3||!values.every(x=>Number.isFinite(x)&&x>=0&&x<=1))
      throw Error('Invalid roughness, gloss or scatter: '+name)
    return values
  })
}
export const palette=surfaces.flatMap(([,hex])=>
  [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255))
