import {register,coefficients,palette} from './materials.js'
import {stride} from './geometry.js'
import {vertex, fragment, shadowVertex, shadowFragment} from './shaders.js'

// Each cutout keeps its own grid and atlas rectangle. Draw back to front
// like a cel stack, with Z reserved for rotating relief and casting shadows.
export function renderer(canvas, rig, meshes, atlas, normals) {
  const {size}=rig
  const gl = canvas.getContext('webgl2', {alpha:true, premultipliedAlpha:true, depth:false, preserveDrawingBuffer:true})
  if (!gl) throw Error('Kite requires WebGL 2')
  const cleanup = []
  function alloc(kind) {
    const item = gl['create'+kind]()
    if (!item) throw Error('Unable to allocate '+kind)
    cleanup.push(() => gl['delete'+kind](item))
    return item
  }
  function destroy() { while(cleanup.length) cleanup.pop()() }

  function compile(vs, fs) {
    const program = alloc('Program')
    for (const [type, text] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]) {
      const shader = gl.createShader(type)
      gl.shaderSource(shader,text)
      gl.compileShader(shader)
      gl.attachShader(program,shader)
      gl.deleteShader(shader)
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
    }
    gl.linkProgram(program)
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
    const loc = name => gl.getUniformLocation(program,name)
    gl.useProgram(program)
    gl.uniform2fv(loc('size'),size)
    gl.uniform1i(loc('atlas'),0)
    return {program,loc}
  }

  function texture(unit, image, alpha=false) {
    const tex = alloc('Texture')
    gl.activeTexture(gl.TEXTURE0+unit)
    gl.bindTexture(gl.TEXTURE_2D,tex)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
    if (image) {
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,alpha)
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE)
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image)
      gl.generateMipmap(gl.TEXTURE_2D)
    }
    return tex
  }

  function lines(m) {
    const [w,h]=m.layer.grid
    const edges=[]
    for(let j=0;j<h;j++) for(let i=0;i<w;i++){
      const a=j*(w+1)+i,b=a+1,c=a+w+1,d=c+1
      edges.push(a,b,a,c,a,d)
      if(j===h-1)edges.push(c,d)
      if(i===w-1)edges.push(b,d)
    }
    return new Uint16Array(edges)
  }
  function indexBuffer(array) {
    const buffer=alloc('Buffer')
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,buffer)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,array,gl.STATIC_DRAW)
    return buffer
  }
  function upload(m) {
    const vao=alloc('VertexArray'), buf=alloc('Buffer')
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER,buf)
    gl.bufferData(gl.ARRAY_BUFFER,m.data.byteLength,gl.DYNAMIC_DRAW)
    for (const [i,count,start] of [[0,3,0],[1,2,3],[2,3,5]]) {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i,count,gl.FLOAT,false,stride*4,start*4)
    }
    const edges=lines(m), wire=indexBuffer(edges), triangles=indexBuffer(m.indices)
    const {layer} = m
    const channel = [0,0,0,0]
    if (layer.cast != null) channel[layer.cast]=1
    const eyes=new Float32Array(8)
    if (layer.eyes) eyes.set(layer.eyes.flat())
    return {...m,vao,buf,wire,triangles,eyes,channel,edgeCount:edges.length}
  }

  function setup() {
    const {expressions}=rig
    const main=compile(vertex,fragment(expressions?.shader))
    const at=main.loc
    const uniforms=Object.fromEntries(['slope','key','mode','castShadows','intensity','blink','gaze','eyes[0]','receive','lift','useMaterials','region','exposed','neckUV','turnPitch','opacity'].map(k=>[k,at(k)]))
    texture(0,atlas,true)
    if(expressions){
      const {image,shader}=expressions
      if(!image?.width||!image.height||typeof shader!=='string')throw Error('Invalid expression atlas or shader')
      texture(6,image)
      gl.uniform1i(at('expressionMap'),6)
    }
    if(normals) texture(1,normals)
    gl.uniform1i(at('hasDetail'),!!normals)
    gl.uniform1i(at('detail'),normals?1:0)
    const regions=register(atlas,rig)
    function mask(unit,width,height,ids){
      texture(unit)
      gl.pixelStorei(gl.UNPACK_ALIGNMENT,1)
      gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,width,height,0,gl.RED,gl.UNSIGNED_BYTE,ids)
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST)
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST)
    }
    mask(4,regions.width,regions.height,regions.ids)
    gl.uniform1i(at('labels'),4)
    if(rig.regionAt){
      const w=atlas.naturalWidth||atlas.width,h=atlas.naturalHeight||atlas.height
      const ids=new Uint8Array(w*h)
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        const v=rig.regionAt(x,y)
        if(!Number.isInteger(v)||v<0||v>255)throw Error('Invalid region at '+x+','+y)
        ids[y*w+x]=v
      }
      mask(5,w,h,ids)
    } else mask(5,1,1,new Uint8Array(1))
    gl.uniform1i(at('regions'),5)
    gl.uniform3fv(at('optics[0]'),coefficients(rig.optics))
    gl.uniform3fv(at('palette[0]'),palette)
    const resolution=Math.min(1024,gl.getParameter(gl.MAX_TEXTURE_SIZE))
    const targets=['directMap','contactMap'].map((name,i)=>{
      const tex=texture(2+i), fb=alloc('Framebuffer')
      gl.texStorage2D(gl.TEXTURE_2D,1+Math.floor(Math.log2(resolution)),gl.RGBA8,resolution,resolution)
      gl.bindFramebuffer(gl.FRAMEBUFFER,fb)
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0)
      if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Shadow target '+name)
      gl.uniform1i(at(name),2+i)
      return fb
    })
    gl.bindFramebuffer(gl.FRAMEBUFFER,null)
    const shadow=compile(shadowVertex,shadowFragment)
    gl.uniform2f(shadow.loc('sheet'),atlas.naturalWidth||atlas.width,atlas.naturalHeight||atlas.height)
    const direction=shadow.loc('slope'), lift=shadow.loc('lift'), channel=shadow.loc('channel')
    gl.uniform1i(shadow.loc('regions'),5)
    const shadowOpacity=shadow.loc('opacity')
    const shadowRegion=shadow.loc('region'),shadowExposed=shadow.loc('exposed')
    const exposed=(l,hidden)=>l.covered&&hidden.includes(l.covered.by)?l.covered.region:-1
    const parts=meshes.map(upload)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
    gl.clearColor(0,0,0,0)
    if (gl.getError()) throw Error('Kite failed to initialize WebGL resources')

    // Render the posed coverage from the light and from the camera. R/G/B/A
    // are independent occluder groups, with per-layer receiver weights.
    function project(slope, hidden) {
      gl.useProgram(shadow.program)
      gl.viewport(0,0,resolution,resolution)
      gl.blendEquation(gl.MAX)
      targets.forEach((fb,i)=>{
        gl.bindFramebuffer(gl.FRAMEBUFFER,fb)
        gl.clear(gl.COLOR_BUFFER_BIT)
        gl.uniform2fv(direction,i?[0,0]:slope)
        for (const m of parts) {
          if (m.layer.cast==null || hidden.includes(m.layer.id)||m.coverage?.value===0) continue
          gl.uniform1f(shadowOpacity,m.coverage?.value??1)
          gl.uniform1f(lift,m.layer.lift??0)
          gl.uniform1i(shadowRegion,m.layer.region??-1)
          gl.uniform1i(shadowExposed,exposed(m.layer,hidden))
          gl.uniform4fv(channel,m.channel)
          gl.bindVertexArray(m.vao)
          gl.drawElements(gl.TRIANGLES,m.indices.length,gl.UNSIGNED_SHORT,0)
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER,null)
        gl.activeTexture(gl.TEXTURE2+i)
        gl.generateMipmap(gl.TEXTURE_2D)
      })
      gl.blendEquation(gl.FUNC_ADD)
      gl.activeTexture(gl.TEXTURE0)
    }

    return function draw(p) {
      for (const m of parts) {
        gl.bindBuffer(gl.ARRAY_BUFFER,m.buf)
        gl.bufferSubData(gl.ARRAY_BUFFER,0,m.data)
      }
      const key=p.light.map(v=>v/Math.hypot(...p.light))
      const slope=[key[0],key[1]].map(v=>v/Math.max(.53,key[2]+.255))
      const cast=p.shadows && p.mode==='lit'
      if (cast) project(slope,p.hidden)
      gl.useProgram(main.program)
      gl.viewport(0,0,canvas.width,canvas.height)
      gl.clear(gl.COLOR_BUFFER_BIT)
      const u=uniforms
      gl.uniform2fv(u.slope,slope)
      gl.uniform3fv(u.key,key)
      gl.uniform1i(u.castShadows,cast)
      gl.uniform1f(u.intensity,p.intensity)
      gl.uniform1f(u.blink,p.blink)
      gl.uniform2f(u.turnPitch,p.yaw/20,p.pitch/10)
      gl.uniform2fv(u.gaze,p.gaze)
      gl.uniform1i(u.useMaterials,p.materials)
      gl.uniform1i(u.mode,{flat:0,lit:1,normals:2,materials:4}[p.mode])
      for(const m of parts) {
        if(p.hidden.includes(m.layer.id)||m.coverage?.value===0)continue
        gl.uniform1f(u.opacity,m.coverage?.value??1)
        gl.bindVertexArray(m.vao)
        gl.uniform4fv(u['eyes[0]'],m.eyes)
        gl.uniform1i(u.region,m.layer.region??-1)
        gl.uniform1i(u.exposed,exposed(m.layer,p.hidden))
        gl.uniform4fv(u.neckUV,m.layer.group==='neck'?m.layer.source:[0,0,0,0])
        gl.uniform1f(u.lift,m.layer.lift??0)
        gl.uniform4fv(u.receive,m.layer.receive??[0,0,0,0])
        gl.drawElements(gl.TRIANGLES,m.indices.length,gl.UNSIGNED_SHORT,0)
      }
      if(p.wire) {
        gl.uniform1i(u.mode,3)
        for (const m of parts) {
          if(p.hidden.includes(m.layer.id)||m.coverage?.value===0)continue
          gl.bindVertexArray(m.vao)
          gl.uniform4fv(u['eyes[0]'],m.eyes)
          gl.uniform1i(u.region,m.layer.region??-1)
          gl.uniform1i(u.exposed,exposed(m.layer,p.hidden))
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,m.wire)
          gl.drawElements(gl.LINES,m.edgeCount,gl.UNSIGNED_SHORT,0)
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,m.triangles)
        }
      }
      gl.bindVertexArray(null)
    }
  }
  try { return {draw:setup(),destroy} }
  catch (e) { destroy(); throw e }
}
