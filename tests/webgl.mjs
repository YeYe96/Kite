import assert from 'node:assert/strict'
import {launch,preview} from './browser.mjs'

const browser=await launch()
try{
  const page=await browser.newPage({offline:true,reducedMotion:'reduce',viewport:{width:1360,height:860}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
  page.setDefaultTimeout(15000)
  await page.goto(preview)
  await page.waitForSelector('body[data-ready],#error:not([hidden])')
  assert.equal(await page.locator('#error').innerText(),'')
  const click=selector=>page.locator(selector).click()
  const slider=(id,v)=>page.locator('#'+id).evaluate((s,v)=>{
    s.value=v
    s.dispatchEvent(new Event('input'))
  },v)
  const hash=()=>page.locator('canvas').evaluate(canvas=>{
    const gl=canvas.getContext('webgl2'), {width:w,height:h}=canvas
    const pixels=new Uint8Array(w*h*4)
    gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
    if(gl.getError()!==0) throw Error('WebGL error')
    let covered=0, result=1
    for(let i=0;i<pixels.length;i+=64) {
      if(pixels[i+3])covered++
      result=Math.imul(result,31)+pixels[i]+3*pixels[i+1]+7*pixels[i+2]|0
    }
    if(covered<10000||covered>=w*h/16) throw Error('Empty or opaque frame')
    return result
  })
  const start=await hash()
  const poses=new Set()
  for(const name of ['0,0','20,0','-20,0','20,-10','0,-10','0,10']) {
    await click('[data-pose="'+name+'"]')
    poses.add(await hash())
    // The centre line lies inside the neck or jaw, even at a tucked diagonal.
    const holes=await page.locator('canvas').evaluate(canvas=>{
      const gl=canvas.getContext('webgl2')
      const data=new Uint8Array(120*180*4)
      gl.readPixels(540,canvas.height-740,120,180,gl.RGBA,gl.UNSIGNED_BYTE,data)
      return data.filter((v,i)=>i%4===3&&v<250).length
    })
    assert.equal(holes,0,'open seam at '+name)
  }
  assert.equal(poses.size,6)
  // Regression for the turning blink. Count turquoise pixels on the real
  // albedo pass, and brass studs on the material pass, excluding the cap.
  async function facialPixels(kind) {
    return page.locator('canvas').evaluate((canvas,kind)=>{
      const gl=canvas.getContext('webgl2')
      const data=new Uint8Array(520*180*4),counts=[0,0]
      gl.readPixels(340,canvas.height-554,520,180,gl.RGBA,gl.UNSIGNED_BYTE,data)
      for(let j=0;j<180;j++)for(let x=0;x<520;x++) {
        const i=4*(j*520+x),r=data[i],g=data[i+1],b=data[i+2]
        if(kind==='iris'?j>=65&&g>r+37&&b>r+32:j<65&&r>245&&g>160&&g<190&&b<45)
          counts[x>=260?1:0]++
      }
      return counts
    },kind)
  }
  for(const yaw of [-20,0,20]) {
    await click('[data-pose="'+yaw+',0"]')
    await click('[data-mode=flat]')
    const open=(await facialPixels('iris')).reduce((a,b)=>a+b)
    await slider('blink',.6)
    const half=(await facialPixels('iris')).reduce((a,b)=>a+b)
    await slider('blink',1)
    const closed=(await facialPixels('iris')).reduce((a,b)=>a+b)
    assert.ok(open>half&&half>0&&closed===0,'iris at yaw '+yaw+' '+[open,half,closed])
    await click('[data-mode=materials]')
    const studs=await facialPixels('studs')
    assert.deepEqual(studs.map(n=>n>10),[yaw>=0,yaw<=0],'studs at yaw '+yaw+' '+studs)
  }
  await click('#reset')
  assert.equal(await hash(),start)
  await click('#shadows')
  assert.notEqual(start,await hash(),'projected mask is inactive')
  await click('#shadows')
  assert.equal(await hash(),start)
  for(const id of ['wire','cap','materials']){
    await click('#'+id)
    assert.notEqual(start,await hash(),id)
    await click('#'+id)
    assert.equal(await hash(),start)
  }
  await click('[data-mode=flat]')
  const flat=await hash()
  const samplePixel=(x,y)=>page.locator('canvas').evaluate((canvas,[x,y])=>{
    const gl=canvas.getContext('webgl2'), pixel=new Uint8Array(4)
    gl.readPixels(x,canvas.height-1-y,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
    return Array.from(pixel)
  },[x,y])
  // These gaps between the tips used to fill with a translucent rectangle.
  for(const [yaw,x,y] of [[-5,364,525],[5,835,519]]){
    await slider('yaw',yaw)
    assert.equal((await samplePixel(x,y))[3],0,'covered hair gap at '+yaw)
  }
  await slider('yaw',0)
  assert.equal(await hash(),flat)
  await click('[data-mode=normals]')
  const normals=await hash()
  await click('[data-mode=materials]')
  assert.equal(await page.locator('#legend span').count(),10)
  const brass=[255,176,30],cord=[189,138,255],felt=[84,98,176]
  for(const [x,y,rgb] of [[396,272,brass],[596,235,cord],[797,272,brass],[599,194,brass],[596,247,felt]]){
    const pixel=await samplePixel(x,y)
    assert.ok(pixel[3]>245&&rgb.every((v,i)=>Math.abs(pixel[i]-v)<6),'cap mask '+[x,y,pixel])
  }
  assert.equal(new Set([start,flat,normals,await hash()]).size,4)
  await click('[data-drag=light]')
  const b=await page.locator('#stage').boundingBox()
  await page.mouse.click(b.x+.88*b.width,b.y+.31*b.height)
  assert.notEqual(await hash(),start,'light drag')
  await click('[data-drag=head]')
  await page.mouse.click(b.x+.19*b.width,b.y+.41*b.height)
  assert.ok(+(await page.inputValue('#yaw')) < -10)
  await click('#reset')
  assert.equal(await hash(),start)
  await slider('blink',1)
  assert.notEqual(await hash(),start,'eye aperture')
  await slider('time',2.25)
  const turn=await hash()
  assert.notEqual(start,turn)
  await slider('time',6)
  await slider('time',2.25)
  assert.equal(await hash(),turn)
  await click('#play')
  await page.waitForFunction(()=>document.getElementById('time').valueAsNumber>2.3)
  await click('#play')
  await click('#sweep')
  const x=await page.locator('#stage').evaluate(s=>s.style.getPropertyValue('--x'))
  await page.waitForFunction(x=>document.getElementById('stage').style.getPropertyValue('--x')!==x,x)
  await click('[data-drag=head]')
  assert.equal(await page.locator('#sweep').getAttribute('aria-pressed'),'false')
  await click('#lang')
  assert.equal(await page.locator('h1').innerText(),'Inspector')
  const [download]=await Promise.all([page.waitForEvent('download'),click('#save')])
  assert.equal(download.suggestedFilename(),'Kite-Robin-lit.png')
  await page.setViewportSize({width:390,height:844})
  await click('#zoom')
  assert.equal(await page.locator('#zoom').getAttribute('aria-pressed'),'true')
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await click('#reset')
  assert.equal(await hash(),start)
  assert.deepEqual(errors,[])
  console.log('OK · offline WebGL2, six poses, neck coverage, turning blink, ear occlusion, hair gaps, cord and brass, four passes, shadow, wire, cap, lamp, yaw, blink, seek, play, sweep, EN, PNG, mobile and reset')
} finally { await browser.close() }
