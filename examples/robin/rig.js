import {faceFit,capFit,neckFit} from './poses.js'
import {materialAt} from './surfaces.js'

// Traced on the atlas. Split the nape below the ears, retire the old
// painted neck, and preserve the scarf's own V-shaped ink line.
const jaw=[210,212,213,215,217,219,221,223,226,229,232,235,239,243,247,252,256,261,266,272,277,283,288,294,301,307,316]
export function regionAt(x,y) {
  if(y<590) {
    // The cap conceals the loose crown. Keep the full silhouette when removed.
    if(x<627 && y<166-.00052*(x-328)**2)return 4
    if(y>=389&&y<454&&x<627){
      const u=Math.min(x,655-x)
      if(u<148+.0086*(y-389)**2)return 3
    }
    if(y>=454&&x<627){
      const row=Math.min(25,(y-452)/4),i=Math.floor(row)
      const edge=jaw[i]+(jaw[i+1]-jaw[i])*(row-i)
      if(Math.min(x,655-x)<Math.round(edge)-2)return 3
    }
    return 0
  }
  const d=Math.abs(x-630)
  if(d>118||y>825)return 0
  const h=(x-524)/4
  if(h<0||h>=edge.length-1)return 0
  const i=Math.floor(h)
  if(y>=Math.floor(edge[i]+(edge[i+1]-edge[i])*(h-i))-1)return 2
  if(x>=540 && x<=717)return 1
  return 0
}

const edge=[714,718,722,725,727,730,733,735,737,739,741,742,744,746,747,749,751,752,
  753,755,756,758,759,760,762,763,764,764,762,761,759,757,756,754,752,750,749,
  747,745,743,741,739,737,736,734,732,729,727,725,723,720,717,714,710,705,703]

// Give the inner lining enough bleed to support a narrower turning neck.
// UVs converge toward the respective sides, retaining the scarf ink.
function liningUV(x,y) {
  const distance=Math.abs(x-629)
  const side=Math.max(0,Math.min(distance/61,(133-distance)/72,1))
  const amount=Math.max(0,Math.min(1,(749-y)/41))
  return [x+Math.sign(x-629)*side*amount*24,y]
}

const coat={
  group:'body',mapUV:liningUV,
  source:[20,595,1214,648], box:[-8,537,1214,648], grid:[128,72],
  shape:[600,866,545,450,102],
  bumps:[[600,630,103,145,26],[414,726,98,169,30],[786,726,98,169,30],
         [600,788,117,32,10],[605,850,109,34,8],[267,951,52,161,16],[929,951,52,161,16]],
  receive:[1,.8,0,0], lift:0
}

const skull={
  group:'head',fit:faceFit,
  source:[0,0,627,586], box:[272,76,627,586], grid:[72,64],
  shape:[600,422,324,354,144],
  bumps:[[596,506,30,47,5.2],[599,515,18,17,1.6],[520,464,54,44,6],[677,464,54,44,6],
         [601,558,43,19,4],[599,594,78,48,6],[520,433,51,30,-2],[675,433,51,30,-2]],
  receive:[0,1,0,0], flex:12
}

export const robin = {
  materialAt, regionAt,
  optics:{leather:[.44,.17,.055],fleece:[.98,.01,.30]},
  size:[1200,1080],
  pivot:[600,473],
  mount:{root:[534,38],seam:[706,88]},
  layers:[
    {...coat,id:'jacket',region:0},
    {...skull,id:'nape',region:3,trail:[544,634,13]},
    {
      id:'neck',group:'neck',
      source:[608,669,39,48],box:[519,450,162,286],grid:[24,28],
      shape:[600,602,90,124,71],
      neck:{center:600,top:515,base:706,radius:81,rise:35,contours:neckFit},
      receive:[1,0,0,0],lift:11
    },
    {...skull,id:'head',region:0,covered:{by:'cap',region:4},cast:0,lift:33,eyes:[[245,358,48,28],[408,358,48,28]]},
    {...coat,id:'scarf',region:2},
    {
      id:'cap', group:'head',fit:capFit,
      source:[628,93,626,399], box:[314,20,576,367], grid:[48,32],
      shape:[600,268,369,435,243], bumps:[[600,349,252,121,39]],
      cast:1, lift:88
    }
  ]
}
