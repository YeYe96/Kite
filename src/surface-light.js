import {surfaces} from './materials.js'

// All fine texture is locked to the drawing. Only the light, view,
// geometry and eye aperture vary during a take.
export const surfaceLight=`
uniform sampler2D labels;
uniform vec3 palette[${surfaces.length}];
uniform vec3 optics[${surfaces.length}];
uniform bool useMaterials;

float grain(vec2 p) {
  // One repeatable fibre value per atlas cell, independent of frame time.
  highp uvec2 cell=uvec2(p);
  highp uint seed=cell.x*1487219u+cell.y*3326599u+971u;
  seed=(seed^(seed>>13u))*747796405u;
  return float(seed>>16u)/65535.-.5;
}
vec4 nearestEye(){
  return abs(tex.x-eyes[0].x)<abs(tex.x-eyes[1].x)?eyes[0]:eyes[1];
}
int surfaceId(vec2 uv) {
  int id=int(texture(labels,uv).r*255.+.5);
  if(id==3 && blink>.0) {
    vec4 e=nearestEye();
    vec2 q=(tex-e.xy)/max(e.zw,vec2(1.));
    float x=q.x*(e.x==eyes[0].x?1.:-1.);
    float edge=mix(-.92+.55*x*x+.16*x,.31-.36*x*x+.075*x,blink);
    if(q.y<edge+.06 || blink>.76)return 1;
  }
  return id;
}

vec3 illuminate(int id,vec3 src,vec3 normal,vec3 classic,float ink){
  if(id==0) return classic;
  vec3 p=optics[id];
  float rough=p.x, gloss=p.y, scatter=p.z;
  vec3 halfV=normalize(vec3(key.xy,max(.001,key.z+1.)));
  float ndl=dot(normal,key);
  float h=max(0.,dot(normal,halfV));
  float r=pow(clamp(1.-normal.z,0.,1.),1.45);
  float soft=smoothstep(-.64,.88,ndl);
  float side=smoothstep(-.24,.75,ndl);
  float edge=r*side;
  float spec=pow(h,mix(185.,4.,pow(rough,.5)))*gloss;
  float noise=grain(floor(tex));
  float weave=sin(tex.x*1.82)*sin(tex.y*1.66);
  vec3 c=src*mix(vec3(.52,.59,.73),vec3(1.105,1.046,.98),soft);
  if(id==1) {
    // Skin: soft terminator, warm bounced light and just a hint of sheen.
    float wrap=clamp(.57+.53*ndl,0.,1.);
    float band=mix(wrap,smoothstep(-.17,.20,ndl),.21);
    c=src*mix(vec3(.75,.62,.67),vec3(1.085,1.04,.99),band);
    c+=vec3(1.,.34,.17)*scatter*(edge+4.*wrap*(1.-wrap)*.49);
    c+=vec3(1.,.85,.73)*spec*side;
  } else if(id==2) {
    // Hair: an anisotropic broken ribbon across the strand direction.
    float flow=sin(tex.x*.036+tex.y*.008)*.13;
    float along=dot(normalize(vec3(flow,1.,0.)),normal-halfV);
    float lobe=exp(-along*along*(12.+38.*(1.-rough)));
    float strand=.74+.17*sin(tex.x*.43+tex.y*flow)+.09*sin(tex.x*.99-tex.y*.18);
    c=src*mix(vec3(.55,.49,.60),vec3(1.18,1.06,.98),soft);
    c+=vec3(1.,.58,.32)*(gloss*lobe*strand*side+scatter*edge)*smoothstep(.12,.63,src.r);
  } else if(id==3) {
    // Convex cornea. Its tiny catchlight moves with the key and disappears
    // under the lid. Never apply the highlight to the skin above a blink.
    vec4 e=nearestEye();
    vec2 q=(tex-e.xy)/max(e.zw,vec2(1.))-gaze*vec2(.085,.055);
    vec2 tip=vec2(.29,.48)*(halfV.xy-normal.xy*.44);
    float dist=length((q-tip)*vec2(1.8,1.));
    float iris=1.-smoothstep(.66,.85,length(q*vec2(1.95,1.1)));
    float catchLight=(1.-smoothstep(.045,.11+rough*.38,dist))*iris;
    c=mix(classic,src,.60)+vec3(.81,.98,1.)*gloss*catchLight;
    c+=vec3(.018,.096,.095)*iris*smoothstep(-.35,.75,q.y)*side;
    return c;
  } else if(id==5) {
    // Fleece scatters at grazing angles. Fibres break the silhouette light.
    float tuft=grain(floor(tex/3.));
    float fuzz=(.52+noise*.30+tuft*.32);
    c=src*mix(vec3(.63,.61,.68),vec3(1.09,1.045,.98),soft);
    c*=1.+(.04*noise+.056*tuft)*(.42+.58*soft);
    c+=vec3(1.,.94,.81)*scatter*fuzz*(1.72*edge+.27*side);
  } else if(id==6) {
    // Worn leather: broad silhouette, tight broken reflection.
    c=src*mix(vec3(.53,.53,.65),vec3(1.15,1.04,.93),soft);
    c*=1.+.09*noise;
    c+=vec3(1.,.74,.50)*(spec*(.88+.48*noise)+edge*scatter);
  } else if(id==7) {
    // Narrow warm brass response with a moving reflected strip.
    float strip=sin(7.8*normal.x+4.5*normal.y-6.*key.x+key.y);
    float flash=smoothstep(.73,.99,strip)*gloss*side;
    c=src*mix(vec3(.52,.48,.54),vec3(1.17,1.05,.87),soft);
    c+=vec3(1.,.87,.57)*(spec*.8+flash*.57+edge*scatter);
  } else if(id==10) {
    // Braided cord. Keep the drawn twists readable under broad fibre sheen.
    float fibre=.85+.3*noise;
    c=src*mix(vec3(.57,.56,.62),vec3(1.01,.99,.96),soft);
    c*=1.+.036*noise;
    c+=vec3(1.,.90,.73)*fibre*(spec*side+scatter*edge);
  } else {
    // Cap felt, silk scarf and flight canvas have different fibre scales.
    float fibre=id==4?noise*.09:id==8?weave*.024:weave*.045+noise*.042;
    c*=1.+fibre;
    c+=vec3(.77,.89,1.)*(scatter*edge+spec);
    if(id==8)c+=vec3(.09,.049,.008)*soft;
  }
  return mix(classic,c,ink);
}
`
