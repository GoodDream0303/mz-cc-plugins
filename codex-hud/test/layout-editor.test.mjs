import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createInterface} from 'node:readline';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {cleanEnvironment,copyPackagedRuntime} from './support/clean-env.mjs';

test('packaged layout editor previews a draft and saves only validated native preferences', {timeout:20000}, async t=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'hud-layout-test-'));
 const root=path.join(tmp,'installed'),file=path.join(tmp,'hud.json');
 const before=JSON.stringify({future:{preserve:1},host:{autoStart:'disabled'},language:'zh-Hans'});
 fs.writeFileSync(file,before);
 copyPackagedRuntime(path.resolve(import.meta.dirname,'..'),root);
 const child=spawn(process.execPath,['bin/hud.mjs','layout','--no-open','--config',file],{
  env:cleanEnvironment(tmp),cwd:root,windowsHide:true,stdio:['ignore','pipe','pipe']
 });
 const closed=once(child,'exit');
 t.after(async()=>{
  if(child.exitCode===null)child.kill();
  await closed;
  fs.rmSync(tmp,{recursive:true,force:true,maxRetries:3});
 });
 const lines=createInterface({input:child.stdout});
 const {value}=await lines[Symbol.asyncIterator]().next();
 const url=new URL(value);
 assert.equal(url.hostname,'127.0.0.1');
 const call=(route,body={},token=url.hash.slice(1))=>fetch(url.origin+'/'+route,{
  method:'POST',headers:{Origin:url.origin,'X-Hud-Editor':token,'Content-Type':'application/json'},body:JSON.stringify(body)
 });
 for(const asset of ['/','/editor.css','/editor.js','/icon.svg'])assert.equal((await fetch(url.origin+asset)).status,200);
 assert.equal((await call('init',{},'')).status,403);
 const {layout}=await (await call('init')).json();
 assert.equal(layout.session,'icon');
 layout.session='total';layout.last='minimal';layout.visibility.last=true;
 layout.context='tokens';
 layout.rows[1].push(...layout.rows[0].splice(layout.rows[0].indexOf('context'),1));
 layout.visibility.thread=false;
 const response=await call('preview',{layout,working:true,width:120});
 assert.equal(response.status,200);
 const rows=await response.json();
 const text=rows.map(row=>row.map(span=>span.text).join(''));
 assert.match(text[1],/上下文 78\.0k \/ 212\.0k/);
 assert.match(text[1],/最近 77.2k\/68.1k\/800/);
 assert.match(text[1],/会话 1.22M/);
 assert.match(text[2],/^正在核对发布说明/);
 assert.doesNotMatch(text[2],/会话/);
 assert.doesNotMatch(text.join(''),/33%|窗口|#2f441a8e|5h/);
 assert.equal(fs.readFileSync(file,'utf8'),before);
 const invalid=structuredClone(layout);
 invalid.rows[0].push('context');
 assert.equal((await call('save',{layout:invalid})).status,400);
 assert.equal((await call('save',{layout:{...layout,host:{autoStart:'enabled'}}})).status,400);
 assert.equal(fs.readFileSync(file,'utf8'),before);
 assert.equal((await call('save',{layout})).status,200);
 const saved=JSON.parse(fs.readFileSync(file,'utf8'));
 assert.deepEqual(saved.nativeLayout,layout);
 assert.equal(saved.future.preserve,1);
 assert.equal(saved.host.autoStart,'disabled');
 fs.writeFileSync(file,JSON.stringify({...saved,language:'zh-Hant'}));
 assert.equal((await call('save',{layout})).status,409);
 assert.equal(JSON.parse(fs.readFileSync(file,'utf8')).language,'zh-Hant');
 await call('close');
 assert.equal((await closed)[0],0);
});
