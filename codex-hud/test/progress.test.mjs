import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import {SessionReader} from '../dist/reader.js';import {displayWidth} from '../dist/terminal-text.js';
const row=(type,payload,at=1000)=>JSON.stringify({type,payload,timestamp:new Date(at).toISOString()})+'\n';
function fixture(t){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'hud-public-progress-'));t.after(()=>{assert.equal(path.dirname(path.resolve(root)),path.resolve(os.tmpdir()));fs.rmSync(root,{recursive:true,force:true});});
 const file=path.join(root,'progress.jsonl');fs.writeFileSync(file,row('session_meta',{id:'progress-thread',cwd:root})+row('event_msg',{type:'task_started'}));
 return {root,file,reader:new SessionReader(file,'progress-thread'),append:(type,payload,at)=>fs.appendFileSync(file,row(type,payload,at))};
}
for(const [source,type,payload] of [
 ['legacy event','event_msg',{type:'agent_message',phase:'commentary',message:'正在核对\n\t会话绑定'}],
 ['assistant response','response_item',{type:'message',role:'assistant',phase:'commentary',content:[{type:'output_text',text:'正在核对\n\t会话绑定'}]}],
 ['canonical item','event_msg',{type:'item_completed',item:{type:'AgentMessage',phase:'commentary',content:[{type:'Text',text:'正在核对\n\t会话绑定'}]}}],
])test('public progress reads and normalizes explicit commentary from '+source,async t=>{
 const f=fixture(t);f.append(type,payload);assert.equal((await f.reader.read()).progress?.message,'正在核对 会话绑定');
});
test('progress excludes reasoning, user/final/partial messages, other threads and unclassified text',async t=>{
 const f=fixture(t);f.append('event_msg',{type:'agent_message',phase:'commentary',message:'Public progress'});
 for(const payload of [{type:'agent_reasoning',text:'PRIVATE REASONING'},{type:'agent_reasoning_raw_content',text:'PRIVATE RAW'},{type:'agent_message',phase:'final_answer',message:'PRIVATE FINAL'},{type:'agent_message',phase:'partial_answer',message:'PRIVATE PARTIAL'},{type:'agent_message',message:'PRIVATE UNCLASSIFIED'},{type:'agent_message',thread_id:'other-thread',phase:'commentary',message:'PRIVATE FOREIGN'}])f.append('event_msg',payload);
 for(const payload of [{type:'reasoning',summary:[{type:'summary_text',text:'PRIVATE REASONING'}]},{type:'message',role:'user',phase:'commentary',content:[{type:'input_text',text:'PRIVATE USER'}]},{type:'message',role:'assistant',phase:'final_answer',content:[{type:'output_text',text:'PRIVATE FINAL'}]},{type:'message',role:'assistant',channel:'analysis',phase:'commentary',content:[{type:'output_text',text:'PRIVATE ANALYSIS'}]}])f.append('response_item',payload);
 const snapshot=await f.reader.read();assert.equal(snapshot.progress?.message,'Public progress');assert.doesNotMatch(JSON.stringify(snapshot),/PRIVATE/);
});
test('only the latest bounded public excerpt is retained and terminal controls are removed',async t=>{
 const f=fixture(t);f.append('event_msg',{type:'agent_message',phase:'commentary',message:'Old progress'});f.append('event_msg',{type:'agent_message',phase:'commentary',message:'\x1b[31m'+('检查😀 '.repeat(2000))+'\x1b[0m'});
 const message=(await f.reader.read()).progress?.message;assert.ok(message?.startsWith('检查😀 '));assert.ok(displayWidth(message)<=4096);assert.doesNotMatch(message,/Old progress|[\x00-\x1f\x7f]/);
});
test('ordinary long public commentary retains its ending beyond the former 200-cell excerpt',async t=>{
 const f=fixture(t),message='正在核对合成会话的来源与界面刷新行为。'.repeat(18)+'随后验证换行后的计时与分页。';f.append('event_msg',{type:'agent_message',phase:'commentary',message});
 assert.equal((await f.reader.read()).progress?.message,message);
});
test('progress captures only a plan refreshed during the active turn',async t=>{
 const f=fixture(t);f.append('response_item',{type:'function_call',call_id:'plan-1',name:'update_plan',arguments:JSON.stringify({plan:[{step:'Verify binding',status:'in_progress'}]})});assert.equal((await f.reader.read()).progress?.step,'Verify binding');
 f.append('event_msg',{type:'task_started'},2000);let snapshot=await f.reader.read();assert.equal(snapshot.progress,undefined);assert.equal(snapshot.todos[0].step,'Verify binding');
 f.append('response_item',{type:'function_call',call_id:'plan-2',name:'update_plan',arguments:JSON.stringify({plan:[{step:'Verify binding',status:'completed'}]})},2100);snapshot=await f.reader.read();assert.equal(snapshot.progress?.step,undefined);
});
test('turn start, completion, interruption and compaction clear public progress',async t=>{
 for(const type of ['task_started','task_complete','turn_aborted','context_compacted','compact_boundary']){
  const f=fixture(t);f.append('event_msg',{type:'agent_message',phase:'commentary',message:'Old progress'});assert.equal((await f.reader.read()).progress?.message,'Old progress');f.append('event_msg',{type},2000);assert.equal((await f.reader.read()).progress,undefined,type);
  if(type==='task_complete'||type==='turn_aborted'){f.append('event_msg',{type:'agent_message',phase:'commentary',message:'Late progress'},2100);assert.equal((await f.reader.read()).progress,undefined);}
 }
});
test('log replacement clears progress before replaying a new turn',async t=>{
 const f=fixture(t);f.append('event_msg',{type:'agent_message',phase:'commentary',message:'Old progress'});assert.equal((await f.reader.read()).progress?.message,'Old progress');
 fs.writeFileSync(f.file,row('session_meta',{id:'progress-thread'})+row('event_msg',{type:'task_started'},2000));assert.equal((await f.reader.read()).progress,undefined);
});
