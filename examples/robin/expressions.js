// Texture landmarks belong to this character only. The expression sampler
// supplies local ink and skin values, then the normal lighting pass runs.
export const shader=`
uniform sampler2D expressionMap;
vec3 drawing(vec2 p) {
  return textureLod(expressionMap,p/vec2(textureSize(expressionMap,0)),0.).rgb;
}
vec3 sourceAt(vec2 p,vec2 sheet) {
  return textureLod(atlas,p/sheet,0.).rgb;
}

void blinkEye(inout vec3 src,inout int surface,vec2 sheet) {
  bool left=tex.x<327.5;
  float s=left?1.:-1.;
  float x=left?tex.x:655.-tex.x;
  float y=tex.y;
  if(x<188.||x>295.||y<326.||y>389.)return;
  float q=(x-244.)/49.;
  float pupil=(1.-smoothstep(.48,.90,abs(q-.095)))*(1.-smoothstep(10.,23.,abs(y-358.)));
  src=sourceAt(tex-gaze*vec2(4.,2.2)*pupil,sheet);
  if(blink<=0.)return;
  // Keep the brow, fringe and locks in front of the mobile lid.
  float top=331.+12.*q*q+2.6*q;
  float bottom=389.-17.*q*q+2.*q;
  float mask=smoothstep(top-2.,top+1.,y)*(1.-smoothstep(bottom-2.,bottom+1.,y));
  mask*=smoothstep(195.,198.,x)*(1.-smoothstep(289.,293.,x));
  // Translate the upper lashes across the iris. Bring the lower lid up
  // towards them, closing the aperture without compressing the pupil.
  float u=clamp(blink,0.,1.);
  float centre=365.+1.3*q-4.*q*q;
  float lash=mix(342.+10.*q*q+3.*q,centre,u);
  float floorY=mix(381.-18.*q*q-3.*q,centre+1.8,u*u);
  float upper=1.-smoothstep(lash-1.,lash+2.,y);
  float lower=smoothstep(floorY-2.,floorY+1.,y);
  float cover=max(max(upper,lower),smoothstep(.79,.92,u));
  float amount=smoothstep(.0,.24,u);
  vec2 lidUV=vec2(left?699.:871.,257.)+vec2((x-244.)*s*.98,y-lash);
  vec3 lid=drawing(vec2(lidUV.x,clamp(lidUV.y,237.,270.)));
  // Match the drawing's base paint using the nearby lit-free cheek.
  vec3 skin=sourceAt(vec2(left?250.:405.,394.),sheet);
  lid=clamp(lid*skin/vec3(1.,.836,.738),0.,1.);
  float lashMask=(1.-smoothstep(11.,15.,abs(y-lash)))*smoothstep(196.,199.,x)*(1.-smoothstep(288.,291.,x));
  vec3 fill=skin*(1.-vec3(.018,.046,.067)*smoothstep(1.,23.,lash-y));
  vec3 colour=mix(src,fill,cover);
  float darkness=1.-smoothstep(.65,.96,lid.r);
  colour=mix(colour,lid,lashMask*max(cover,darkness));
  float waterline=(1.-smoothstep(.18,.9,abs(y-floorY)))*(1.-smoothstep(.70,.95,abs(q)));
  colour*=1.-.58*waterline*(1.-smoothstep(.54,.78,u));
  src=mix(src,colour,mask*amount);
  if(surface==3&&mask*amount*max(cover,lashMask)>.45)surface=1;
}

void nose(inout vec3 src,vec2 sheet,float turn){
  vec2 delta=tex-vec2(325.,431.);
  if(abs(delta.x)>52.||abs(delta.y)>30.)return;
  float a=abs(turn), s=sign(turn);
  float amount=smoothstep(.0,.68,a);
  // The tip travels farther than the bridge. The reference has a real
  // three-quarter nose with only one visible nostril.
  float ry=delta.y;
  float restX=323.5+smoothstep(4.,11.,ry)+1.-smoothstep(-21.,-15.,ry);
  float profileX=1385.35+min(0.,ry)*.409-max(0.,ry)*.525;
  float lineX=mix(restX,325.+s*(26.+(profileX-1385.35)*1.14),a);
  float dx=tex.x-lineX;
  vec2 samplePoint=vec2(profileX+s*dx*1.04,317.4+ry);
  vec3 c=drawing(samplePoint)*vec3(1.,.973,.947);
  float area=(1.-smoothstep(23.,28.,abs(delta.y)))*(1.-smoothstep(40.,51.,abs(delta.x)));
  vec3 skin=sourceAt(vec2(310.,427.),sheet);
  float part=(1.-smoothstep(21.,27.,abs(dx*s+3.)));
  vec3 neutral=sourceAt(vec2(restX+dx,tex.y),sheet);
  src=mix(src,mix(neutral,mix(skin,c,part),amount),area);
}

void coverEar(inout vec3 src,inout int surface,vec2 sheet,float turn){
  float side=sign(tex.x-327.5);
  float a=smoothstep(.06,.78,turn*side);
  if(a==0.)return;
  float x=min(tex.x,655.-tex.x),y=tex.y;
  if(y<347.||y>459.||x<135.||x>211.)return;
  float rim=min(209.5,177.+.47*max(0.,y-377.));
  float lip=mix(143.,rim,a);
  float cover=1.-smoothstep(lip-1.,lip+1.,x);
  cover*=smoothstep(352.,372.,y)*(1.-smoothstep(454.,459.,y))*smoothstep(135.,154.,x);
  // Reveal an adjacent under-lock in front of the receding ear.
  float strand=123.+.30*(x-135.)+.08*(y-388.);
  vec3 hair=sourceAt(vec2(side>0.?655.-strand:strand,393.+.64*(y-380.)),sheet);
  hair*=.93+.07*smoothstep(0.,5.,abs(lip-x));
  src=mix(src,hair,cover);
  if(cover>.5)surface=2;
}

void paintFeatures(inout vec3 src,inout int surface,vec2 sheet) {
  float turn=clamp(turnPitch.x,-1.,1.);
  blinkEye(src,surface,sheet);
  if(abs(turn)>.001) {
    nose(src,sheet,turn);
    coverEar(src,surface,sheet,turn);
  }
}
`

export async function withExpressions(rig,url) {
  const image=new Image()
  image.src=url
  await image.decode()
  return {...rig,expressions:{image,shader}}
}
