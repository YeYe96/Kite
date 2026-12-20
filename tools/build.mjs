import {build} from 'esbuild'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
await mkdir('dist',{recursive:true})
const license=await readFile('LICENSE','utf8')
const banner={js:'/*! Kite v0.1.0\n'+license.trim()+'\n*/'}
const {outputFiles} = await build({
  entryPoints:['examples/app.js'],bundle:true,write:false,format:'iife',banner,
  loader:{'.png':'dataurl'},target:'es2020',legalComments:'none'
})
const html=await readFile('examples/index.html','utf8')
const css=await readFile('examples/style.css','utf8')
const code=outputFiles[0].text.replaceAll('</script>', '<\\/script>')
await writeFile('dist/Kite.html',html.replace('/*STYLE*/',()=>css).replace('/*SCRIPT*/',()=>code))
await build({entryPoints:['src/index.js'],bundle:true,format:'esm',target:'es2020',
  outfile:'dist/kite.mjs',banner})
console.log('Built dist/Kite.html and dist/kite.mjs')
