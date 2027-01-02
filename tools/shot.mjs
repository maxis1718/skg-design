// Screenshot the built page. Usage: npm run shot -- "<?query#hash>" [out.png] [x,y,w,h] [--mobile] [--power]
// e.g. npm run shot -- "?master=b#object-master-bed" qa/master.png 160,170,320,540
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {execSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),argv=process.argv.slice(2);
const flags=argv.filter(a=>a.startsWith('--')),[route='#floor',out='qa/shot.png',clip]=argv.filter(a=>!a.startsWith('--'));
let pw;try{pw=createRequire(import.meta.url)('playwright');}catch{pw=createRequire(path.join(execSync('npm root -g').toString().trim(),'x.js'))('playwright');}
const mobile=flags.includes('--mobile'),b=await pw.chromium.launch(),p=await b.newPage({viewport:mobile?{width:390,height:844}:{width:1300,height:1100},deviceScaleFactor:2});
p.on('pageerror',e=>{console.error('PAGE ERROR',e.message);process.exitCode=1;});
await p.goto(pathToFileURL(path.join(root,'dist/index.html')).href+route);await p.waitForTimeout(1000);
if(flags.includes('--power')){await p.click('#toggle-power');await p.waitForTimeout(300);}
const [x,y,width,height]=(clip||'').split(',').map(Number);
fs.mkdirSync(path.dirname(path.resolve(out)),{recursive:true});
await p.screenshot({path:out,...(clip?{clip:{x,y,width,height}}:{})});await b.close();console.log(path.resolve(out));
