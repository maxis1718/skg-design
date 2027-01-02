// One-shot verification: prune unused English keys → build → list missing English → check. Usage: npm run verify
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {collectKeys} from './i18n-keys.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),dict=path.join(root,'src/i18n.json');
JSON.parse(fs.readFileSync(path.join(root,'src/project.json'),'utf8'));
const keys=new Set(collectKeys(root)),d=JSON.parse(fs.readFileSync(dict,'utf8')),before=Object.keys(d.en).length;
const missing=[...keys].filter(k=>!(k in d.en));
if(missing.length){console.error('缺英文（補進 src/i18n.json 的 en）：\n'+JSON.stringify(missing,null,1));process.exit(1);}
d.en=Object.fromEntries(Object.entries(d.en).filter(([k])=>keys.has(k)));
if(Object.keys(d.en).length!==before){fs.writeFileSync(dict,JSON.stringify(d,null,1)+'\n');console.log('pruned',before-Object.keys(d.en).length,'unused i18n keys');}
fs.mkdirSync(path.join(root,'qa'),{recursive:true});
const py=spawnSync('python3',[path.join(root,'tools/build.py')],{cwd:root,encoding:'utf8'}); // refreshes RECORD_INDEX.md
if(py.status)console.warn('build.py skipped — RECORD_INDEX.md not refreshed: '+(py.stderr||py.error?.message||'').trim().split('\n').pop());
for(const s of ['build.mjs','check.mjs']){const r=spawnSync(process.execPath,[path.join(root,'tools',s)],{cwd:root,encoding:'utf8'});
 if(r.status){console.error(s+' failed:\n'+(r.stderr||r.stdout).split('\n').filter(l=>!/node:internal/.test(l)).slice(0,25).join('\n'));process.exit(1);}
 if(s==='check.mjs')console.log(r.stdout.trim());}
