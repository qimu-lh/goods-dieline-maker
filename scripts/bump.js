#!/usr/bin/env node
// 一次性升版本：node scripts/bump.js 1.7.1
//   同时修改 package.json · src/js 的 APP_VER 常量 · 页脚徽标(src/body.html) 三处，并执行构建。
const fs=require('fs'),path=require('path');
const v=process.argv[2];if(!/^\d+\.\d+\.\d+$/.test(v||'')){console.error('usage: node scripts/bump.js 1.7.1');process.exit(1);}
const ROOT=path.join(__dirname,'..');
const edit=(p,re,to)=>{const s=fs.readFileSync(p,'utf8');if(!re.test(s))throw new Error(p+': pattern not found '+re);fs.writeFileSync(p,s.replace(re,to));console.log('✓',path.relative(ROOT,p));};
edit(path.join(ROOT,'package.json'),/"version": "[^"]+"/,`"version": "${v}"`);
for(const f of fs.readdirSync(path.join(ROOT,'src','js'))){const p=path.join(ROOT,'src','js',f);if(/APP_VER='[^']+'/.test(fs.readFileSync(p,'utf8')))edit(p,/APP_VER='[^']+'/,`APP_VER='${v}'`);}
edit(path.join(ROOT,'src','body.html'),/v\d+\.\d+\.\d+<\/span>/,`v${v}</span>`);
require('child_process').execFileSync('node',[path.join(__dirname,'build.js')],{stdio:'inherit'});
