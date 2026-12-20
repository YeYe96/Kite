import {Material as M} from '../../src/materials.js'

// Material registration in atlas pixels. Colour tests are only used here,
// at load time, inside hand-fitted regions. No per-frame screen-space keys.
export function materialAt(x,y,r,g,b) {
  if(y<590 && x<628) {
    const u=x<326?x:654-x
    const eye=(u-246)/44
    if(Math.abs(eye)<1 && y>344+10*eye*eye && y<382-20*eye*eye) return M.eye
    if(((x-194)**2+(y-443)**2<32)||((x-462)**2+(y-442)**2<32))return M.brass
    if(y<212 || x<152 || x>510 || g<.505*r || (y<340 && b<.49*r)) return M.hair
    return M.skin
  }
  if(y<590) {
    // The braid, badge, stitching and fasteners share the same gold paint.
    if(r>g*1.12 && r>b*1.44 && r>22) {
      const braidY=338+.001*(x-936)**2
      if(x>=744 && x<1128 && Math.abs(y-braidY)<=16) return M.cord
      const badge=x>=795 && x<1086 && y>=195 && y<319
      const button=y>=356 && y<404 && (x>=717 && x<744 || x>=1128 && x<1156)
      if(badge || button) return M.brass
    }
    return M.felt
  }
  const side=Math.abs(x-628)
  if(side<86 && y<764-side*.43) return M.skin
  if(side<172 && y>681 && y<1035 && r>90 && g>b*1.9 && g<.8*r)
    return M.scarf
  if(y<1018 && side<372 && g>69 && g>1.045*b && g>.65*r && b>.44*r)
    return M.fleece
  if(y>=850 && Math.abs(side-(251+.249*(y-850)))<46 && r>g && r>b) {
    if(r>126 && g>1.17*b) return M.brass
    return M.leather
  }
  if((y>=855 && side>360 || y>886 && side<260) && r>90 && g>1.19*b && r>1.1*g)
    return M.brass
  return M.coat
}
