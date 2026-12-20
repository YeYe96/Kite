import {surfaceLight} from './surface-light.js'

// Artist space is +Y down, +Z toward the viewer. Light points toward the key.
// Shadow passes operate on exactly the same vertices as the colour pass.
const projector = `
uniform vec2 size;
uniform vec2 slope;
vec2 project(vec3 p, float relief){
  return (p.xy - slope*(.23*p.z+relief)) / size;
}
`
// Clip both passes in atlas space so a hidden piece cannot cast a shadow.
const cutout = `
uniform sampler2D regions;
uniform float opacity;
uniform int region, exposed;
void clipRegion(vec2 uv) {
  int part=int(texture(regions,uv).r*255.+.5);
  if(region>=0 && part!=region && part!=exposed) discard;
}
`
export const shadowVertex = `#version 300 es
layout(location=0) in vec3 p;
layout(location=1) in vec2 uv;
uniform float lift;
uniform vec2 sheet;
out vec2 tex;
${projector}
void main(){
  gl_Position = vec4(2.*project(p,lift)-1.,0.,1.);
  tex=uv/sheet;
}`

export const shadowFragment = `#version 300 es
precision highp float;
in vec2 tex;
uniform vec4 channel;
uniform sampler2D atlas;
out vec4 mask;
${cutout}
void main(){
  clipRegion(tex);
  mask=texture(atlas,tex).a*channel*opacity;
}`

export const vertex = `#version 300 es
layout(location=0) in vec3 p;
layout(location=1) in vec2 uv;
layout(location=2) in vec3 normal;
uniform vec2 size;
out vec2 tex;
out vec3 pos;
out vec3 n;
void main(){
  gl_Position=vec4((p.xy/size*2.-1.)*vec2(1.,-1.),0.,1.);
  tex=uv; pos=p; n=normal;
}`

export const fragment = (features='')=>`#version 300 es
precision highp float;
in vec2 tex;
in vec3 pos;
in vec3 n;
out vec4 colour;
uniform sampler2D atlas, directMap, contactMap, detail;
uniform vec4 receive;
uniform vec4 eyes[2];
uniform vec3 key;
uniform vec2 gaze, turnPitch;
uniform vec4 neckUV;
${cutout}
uniform int mode;
uniform bool castShadows, hasDetail;
uniform float blink, lift, intensity;
${projector}

${surfaceLight}
// Eye geometry is fitted on the source atlas. Look through an aperture
// between two curved lids, with a short ink stroke along the moving edge.
// Sample the cheek for lid colour, so no solid skin colour is assumed.
vec3 eyelid(vec3 colour,vec4 eye,float mirror,vec2 sheet){
  if (eye.z<=0.) return colour;
  vec2 q=(tex-eye.xy)/eye.zw;
  float u=q.x*mirror;
  if (abs(u)>=1.14 || abs(q.y)>=1.12) return colour;
  float x2=u*u;
  float top=-.92 + .55*x2 + .16*u;
  float bottom=1.00 - .84*x2 + .08*u;
  float inside=(1.-smoothstep(.95,1.08,abs(u)))
       * smoothstep(top-.10,top+.06,q.y)*(1.-smoothstep(bottom-.04,bottom+.075,q.y));
  float g=(1.-smoothstep(.39,.79,abs(u)))*(1.-smoothstep(.30,.74,abs(q.y)));
  vec2 pupil=tex-gaze*eye.zw*vec2(.085,.055)*g;
  vec3 base=textureLod(atlas,pupil/sheet,0.).rgb;
  float blinkY=mix(top,.31-.36*x2+.075*u,blink);
  float edge=blinkY-q.y;
  float close=smoothstep(.72,.99,blink);
  float cover=max(smoothstep(-.04,.03,edge),close)*smoothstep(0.,.19,blink);
  vec2 under=eye.xy+vec2(eye.z*q.x*.68,eye.w*1.27);
  vec3 skin=textureLod(atlas,under/sheet,1.5).rgb;
  skin*=1.-vec3(.028,.075,.086)*smoothstep(.0,.76,edge);
  vec3 result=mix(base,skin,cover);
  float weight=.022+.061*max(0.,1.-x2);
  float line=(1.-smoothstep(weight,weight+.046,abs(edge)))*smoothstep(.03,.30,blink);
  result=mix(result,vec3(.135,.073,.085),line);
  return mix(colour,result,inside);
}

${features}
vec4 coverage(sampler2D map,vec2 uv,float level){
  vec2 r=vec2(exp2(level)*.46)/vec2(textureSize(map,0));
  vec2 a=r*vec2(1.,.37), b=r*vec2(-.37,1.);
  return .25*(textureLod(map,uv+a,level)+textureLod(map,uv-a,level)
             +textureLod(map,uv+b,level)+textureLod(map,uv-b,level));
}

void main(){
  vec2 sheet=vec2(textureSize(atlas,0));
  vec2 uv=tex/sheet;
  clipRegion(uv);
  vec4 base=texture(atlas,uv);
  if(base.a<.02)discard;
  if(mode==3){ colour=vec4(.10,.66,.62,.73); return; }
  vec3 src=base.rgb/base.a;
  bool throat=neckUV.z>0.;
  if(throat) {
    // Let the long side carry the visible tendon. The two tapered
    // strokes are in the local throat frame and disappear under the jaw.
    vec2 q=(tex-neckUV.xy)/neckUV.zw;
    float side=sign(q.x-.5);
    float stretch=clamp(.32-side*turnPitch.x*.67+.51*turnPitch.y,.0,1.);
    float progress=(q.y-.63+.078*turnPitch.y+.036*stretch)*3.33;
    float v=clamp(progress,0.,1.);
    float line=abs(q.x-.5)-(.342-progress*.149);
    float aa=clamp(fwidth(line)*.69,.003,.035);
    float ink=1.-smoothstep(.0,.003+aa,abs(line));
    float plane=smoothstep(-.006,0.,line)*(1.-smoothstep(.0,.012+.049*v,line));
    src*=1.-vec3(.31,.53,.48)*stretch*(ink*.79+plane*.46)*v;
    float edge=min(q.x,1.-q.x);
    src=mix(src*.22,src,smoothstep(.005,.014,edge));
  }
  int surface=surfaceId(uv);
  if(eyes[0].z>0.){
    ${features?'paintFeatures(src,surface,sheet);':
      'if(blink>0. || length(gaze)>0.) src=eyelid(eyelid(src,eyes[0],1.,sheet),eyes[1],-1.,sheet);'}
  }
  vec3 normal=normalize(n);
  if(hasDetail){
    vec3 tangent=normalize(cross(vec3(0.,1.,0.),normal));
    vec3 bump=texture(detail,uv).rgb*2.-1.;
    normal=normalize(mat3(tangent,cross(normal,tangent),normal)*bump);
  }
  vec3 col=src;
  if(mode==4) col=palette[surface];
  if(mode==2) col=.5+.5*normal;
  if(mode==1){
    float ink=smoothstep(.038,.22,dot(src,vec3(.27,.62,.11)));
    float ndl=dot(normal,key);
    float wrap=clamp(.52+.52*ndl,0.,1.);
    float tone=mix(wrap,smoothstep(-.05,.17,ndl),.32);
    vec3 light=mix(vec3(.58,.64,.77),vec3(1.12,1.045,.97),tone);
    float rim=pow(max(0.,1.-normal.z),2.)*smoothstep(.26,.82,ndl);
    vec3 shaded=src*light+vec3(.14,.096,.05)*rim;
    if(useMaterials)shaded=illuminate(surface,src,normal,shaded,ink);
    if(castShadows){
      float shade=clamp(dot(coverage(directMap,project(pos,lift),throat?1.:1.65),receive),0.,1.);
      vec2 contact=pos.xy/size;
      if(throat){
        float x=2.*(tex.x-neckUV.x)/neckUV.z-1.;
        float turned=clamp(turnPitch.x,-1.,1.);
        // The jaw makes a broader shadow near the pivot and falls away
        // toward the tip. Keep the roll-off in the neck's local space.
        float width=1.-smoothstep(.08,1.28,abs(x-.29*turned));
        contact.y-=.005+width*(.017+.017*max(0.,turnPitch.y));
      }
      float near=clamp(dot(coverage(contactMap,contact,throat?1.9:3.85),receive),0.,1.);
      if(throat) {
        // Retain a short contact shadow even when the lamp is frontal.
        float shadow=max(smoothstep(.085,.86,shade)*.83,near*.89);
        shaded*=1.-shadow*vec3(.24,.395,.405);
      } else shaded*=1.-shade*vec3(.30,.35,.29)-near*vec3(.085,.094,.089);
    }
    col=mix(src,shaded,intensity*(.22+.78*ink));
  }
  colour=vec4(clamp(col,0.,1.)*base.a,base.a)*opacity;
}`
