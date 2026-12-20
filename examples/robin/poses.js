// Landmarks traced on poses.png. Each row starts at the original atlas
// landmark in stage space, followed by XY pairs on the six drawings in
// reading order. Use the collar as the common reference across drawings.
const origin=[[268,367],[770,366],[1272,368],[263,877],[771,881],[1271,881]]
const scale=1.77
const skull=[
  // eyes, nose, lips
  [517,434, 169,205,723,202,1295,201,215,741,722,669,1308,744],
  [680,434, 254,201,818,202,1376,206,306,741,820,669,1384,750],
  [599,516, 199,247,769,248,1346,245,259,784,771,703,1355,787],
  [599,555, 218,275,770,275,1326,275,261,806,771,737,1331,811],
  // earlobes, corners of jaw, sides of chin, chin point
  [466,519,151,250,687,254,1219,254,179,767,685,754,1227,773],
  [734,519,326,254,852,254,1391,251,345,767,857,754,1400,763],
  [505,570,174,282,715,291,1252,291,211,815,707,776,1252,809],
  [695,570,299,291,825,291,1364,283,312,815,835,776,1369,805],
  [547,606,193,306,740,311,1287,312,236,834,737,791,1290,836],
  [653,606,257,312,800,311,1345,305,286,834,805,791,1346,834],
  [600,638,218,326,770,329,1322,326,262,849,771,798,1325,854],
  // Outer silhouette. Do not stretch a pointed lock with the chin.
  [355,437,111,208,620,201,1133,191,117,736,624,710,1140,717],
  [845,437,409,194,920,201,1418,206,406,736,918,710,1426,748],
  [390,303,123,138,646,128,1160,119,143,669,650,610,1161,649],
  [810,303,378,119,894,128,1398,140,382,669,892,610,1409,674],
  [600,314,224,133,770,126,1316,133,262,677,771,578,1321,670],
  [600,138,241,23,770,20,1300,23,259,544,771,527,1305,544]
]
const hat=[
  [600,232,217,68,768,64,1326,68,260,591,770,550,1330,596],
  [600,344,218,127,768,124,1326,127,260,675,770,578,1330,674],
  [379,323,115,143,640,123,1141,110,140,659,637,606,1142,645],
  [821,323,386,110,896,123,1399,143,381,659,903,606,1412,676],
  [600,51,249,6,768,4,1291,6,262,524,771,522,1298,525]
]
const pivot=[600,473]
function makeFit(rows,radius){
  const targets={}
  for(const [name,i] of Object.entries({left:0,right:2,down:3,up:4,rightDown:5})){
    targets[name]=rows.map(([x,y,...pts])=>{
      const offsets=[0,1].map(j=>scale*((pts[i*2+j]-origin[i][j])-(pts[2+j]-origin[1][j])))
      return [x,y,x+offsets[0],y+offsets[1]]
    })
  }
  if(rows===hat) {
    // Fit the round crown, rigid badge and raised brim as one surface.
    // Each pin is [x, y, forward displacement, vertical displacement].
    targets.up[0][3]+=14
    targets.up[1][3]+=12
    const pins=[[600,62,24,0],[600,158,84,1],[600,230,90,3],[600,341,104,6],
      [494,170,65,-4],[706,170,61,6],[402,287,40,-9],[798,287,18,10],
      [336,216,15,-5],[864,216,-1,6],[408,361,51,-6],[792,361,14,8]]
    targets.right=pins.map(([x,y,dx,dy])=>[x,y,x+dx,y+dy])
    targets.left=targets.right.map(([x,y,u,v])=>[1200-x,y,1200-u,v])
    delete targets.rightDown
    return {pivot,radius:132,yaw:20,pitch:10,targets}
  }
  if(rows===skull) {
    // An occluded ear and the tip of a turned nose are not at the
    // same point on the surface in each drawing. Regularize those
    // silhouette targets and constrain both sides of each eye socket.
    for(const [name,points] of Object.entries(targets)){
      const turn=name==='left'?-1:name==='right'||name==='rightDown'?1:0
      const up=name==='up',down=name==='down'||name==='rightDown'
      for(let i=0;i<rows.length;i++){
        const p=points[i],x=p[0],y=p[1]
        if(turn){
          const far=(x-600)*turn>0
          if(i<2)p[2]=x+turn*(far?73:101)
          if(i===2)p[2]=x+turn*109
          if(i===3)p[2]=x+turn*94
          if(i===4||i===5){
            p[2]=x+turn*(far?55:34)
            p[3]=y+(down?16:0)+(far?-3:1)
          }
          if(i===6||i===7){
            p[2]=x+turn*(far?70:43)
            p[3]=y+(down?20:0)+(far?-7:12)
          }
          if(i===8||i===9){
            p[2]=x+turn*(far?73:65)
            p[3]=y+(down?19:0)+(far?-9:8)
          }
          if(i===11||i===12)p[2]=x+turn*(far?21:30)
          if(i===15)p[2]=x+turn*77
        }
        if(i<2) {
          p[3]=y+(up?-80:down?40:0)+(turn*(x-600)*.034)
          const span=turn?((x-600)*turn>0?.76:1.01):1
          for(const dx of [-45,45])points.push([x+dx,y,p[2]+dx*span,p[3]+dx*turn*.03])
        }
        if((i===4||i===5)&&up)p[3]=y-44
        if((i===4||i===5)&&down)p[3]=y+18
        if(i===2&&up)p[3]=y-89
        if(i===3&&up)p[3]=y-85
        if(i===16&&up)p[3]=y-14
      }
      if(turn){
        for(const dx of [-35,35]){
          const x=599+dx
          points.push([x,555,points[3][2]+dx*.92,points[3][3]+dx*.014*turn])
        }
      }
      // Leave room for the front fold at the tucked diagonal.
      if(name==='rightDown'){points[10][2]+=12;points[10][3]-=4}
      if(name==='right')points[10][2]+=14
      if(name==='left')points[10][2]-=14
      if(up){
        points[10][3]-=13
        points[8][3]+=9;points[9][3]+=9
        points.push([572,623,571,557],[628,623,629,557])
      }
    }
  }
  // No drawing for the opposite diagonal. Mirror the measured correction.
  targets.leftDown=targets.rightDown.map(([x,y,u,v])=>[1200-x,y,1200-u,v])
  return {pivot,radius,yaw:20,pitch:10,targets}
}
export const faceFit=makeFit(skull,103)
export const capFit=makeFit(hat,156)

// Left and right edges at ear, mid-throat and entry under the scarf.
// Occluded endpoints have been extended under the jaw.
const contour=[
  [[229,310],[230,311],[222,316]],
  [[722,819],[726,816],[725,817]],
  [[1234,1312],[1231,1310],[1226,1318]],
  [[211,312],[216,308],[216,310]],
  [[712,830],[719,823],[718,824]],
  [[1226,1310],[1229,1309],[1224,1316]]
]
export const neckFit=contour.map((pairs,i)=>pairs.map(pair=>pair.map(x=>(x-origin[i][0])*scale)))
