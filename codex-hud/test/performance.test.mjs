import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import fsp from 'node:fs/promises';import os from 'node:os';import path from 'node:path';
import {SessionReader} from '../dist/reader.js';
const row=(type,payload)=>JSON.stringify({type,payload})+'\n';
function fixture(t){const root=fs.mkdtempSync(path.join(os.tmpdir(),'hud-performance-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true,maxRetries:5,retryDelay:50}));return root;}

test('idle reader validates both hash phases without duplicate reads or an increment buffer',async t=>{
 const root=fixture(t),file=path.join(root,'session.jsonl');fs.writeFileSync(file,row('session_meta',{id:'reader-perf'})+row('event_msg',{type:'ignored',padding:'x'.repeat(200)}).repeat(100));
 const reader=new SessionReader(file,'reader-perf');await reader.read();let reads=0,bytes=0,increments=0;
 const open=fsp.open,alloc=Buffer.alloc;
 t.mock.method(fsp,'open',async(...args)=>{const handle=await open(...args),read=handle.read.bind(handle);handle.read=async(...values)=>{const result=await read(...values);reads++;bytes+=result.bytesRead;return result;};return handle;});
 t.mock.method(Buffer,'alloc',function(size,...args){if(size===64*1024)increments++;return alloc(size,...args);});
 const snapshot=await reader.read();assert.equal(snapshot.sessionId,'reader-perf');assert.equal(reads,4);assert.equal(bytes,4*4096);assert.equal(increments,0);
});

test('reader still rejects a prefix changed while reading appended data',async t=>{
 const root=fixture(t),file=path.join(root,'session.jsonl'),meta=row('session_meta',{id:'reader-perf'});fs.writeFileSync(file,meta+row('event_msg',{type:'ignored',padding:'x'.repeat(200)}).repeat(100));
 const reader=new SessionReader(file,'reader-perf');await reader.read();fs.appendFileSync(file,row('turn_context',{model:'new-model'}));
 const open=fsp.open;let changed=false;
 t.mock.method(fsp,'open',async(...args)=>{const handle=await open(...args),read=handle.read.bind(handle);handle.read=async(buffer,...values)=>{const result=await read(buffer,...values);if(!changed&&buffer.length===64*1024){changed=true;const fd=fs.openSync(file,'r+');try{fs.writeSync(fd,Buffer.from(meta.replace('reader-perf','foreign-log')),0,Buffer.byteLength(meta),0);}finally{fs.closeSync(fd);}}return result;};return handle;});
 const snapshot=await reader.read();assert.equal(changed,true);assert.equal(snapshot.model,undefined);assert.ok(snapshot.errors.some(message=>message.includes('changed during read')));
});
