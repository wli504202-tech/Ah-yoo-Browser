'use strict';
/* Binary assets are stored in GitHub as .b64 text (large ones split into .b64.partN); restore after npm install. Existing files are not overwritten. */
const fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..');
function restore(dest,b64){if(fs.existsSync(dest)||!b64)return;fs.writeFileSync(dest,Buffer.from(b64.replace(/\s/g,''),'base64'));console.log('restored',path.relative(root,dest));}
function walk(d){for(const e of fs.readdirSync(d,{withFileTypes:true})){if(e.name==='node_modules'||e.name==='dist')continue;const p=path.join(d,e.name);if(e.isDirectory())walk(p);else if(e.name.endsWith('.b64'))restore(p.slice(0,-4),fs.readFileSync(p,'utf8'));else if(e.name.endsWith('.b64.part1')){let b64='';for(let i=1;fs.existsSync(p.replace(/part1$/,'part'+i));i++)b64+=fs.readFileSync(p.replace(/part1$/,'part'+i),'utf8');restore(p.slice(0,-10),b64);}}}
walk(root);
