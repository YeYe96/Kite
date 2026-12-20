import {launch} from '../tests/browser.mjs'
import {build} from 'esbuild'
const browser=await launch()
try{
  const page=await browser.newPage({viewport:{width:1440,height:864},offline:true})
  page.on('pageerror',e=>console.log(e))
  page.on('console',m=>console.log(m.text()))
  const {outputFiles}=await build({stdin:{contents:`
    import {createKite} from './src/index.js'
    import {portrait as rig} from './examples/robin/portrait.js'
    import src from './examples/robin/portrait.png'
    const img=new Image()
    img.src=src
    window.paint=async()=>{
      await img.decode()
      document.body.style='margin:0;background:#7ba7b6;line-height:0'
      for(const p of [{},{yaw:20,pitch:-3,light:[.88,-1,.48]},{yaw:-19,roll:5},{blink:1},{mode:'materials'},{mode:'normals'}]){
        const c=document.createElement('canvas')
        c.width=960;c.height=864;c.style.width='480px'
        document.body.append(c)
        const engine=createKite(c,rig,img)
        engine.draw(p)
        console.log('err',c.getContext('webgl2').getError())
      }
    }
  `,resolveDir:process.cwd()},bundle:true,write:false,loader:{'.png':'dataurl'}})
  await page.addScriptTag({content:outputFiles[0].text})
  await page.evaluate(()=>window.paint())
  await page.screenshot({path:'dist/pose-check.jpg',quality:96})
}finally{await browser.close()}
