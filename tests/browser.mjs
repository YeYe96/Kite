import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'

export async function launch(){
  return chromium.launch({
    ...(process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH} : {channel:'chrome'}),
    headless:true, args:['--enable-unsafe-swiftshader']
  })
}
export const preview = pathToFileURL(resolve('dist/Kite.html')).href
