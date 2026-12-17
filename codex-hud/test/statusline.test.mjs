import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync,execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {setTimeout as delay} from 'node:timers/promises';
import {StatuslineData} from '../dist/statusline-data.js';
import {SessionReader} from '../dist/reader.js';
import {defaultLayout,validateLayout} from '../dist/statusline-layout.js';
import {validateConfig} from '../dist/config.js';
import {displayWidth} from '../dist/terminal-text.js';
import {renderStatusline} from '../dist/statusline-render.js';

const settings=validateConfig({gitStatus:{showDirty:true},display:{showFiveHourUsage:true,showProject:true,showModel:true,showSessionName:true,showEffortLevel:true,effortFormat:'text',
 showTokenBreakdown:true,showTools:true,showAgents:true,showTodos:true,showSessionTokens:true}});
const thread={
 id:'fixture-12345678',name:'构建与测试',model:{display_name:'Model',reasoning_level:'high'},
 workspace:{cwd:'C:\\projects\\示例'},agent:{state:'working'},
 usage:{context:{used_percentage:6,used_tokens:40739,context_window_size:475000},
  total:{total_input_tokens:3000,cache_read_input_tokens:512,output_tokens:40}}
};
const account={rate_limits:[
 {limit_id:'other',primary_limit:{window_minutes:300,used_percent:99}},
 {limit_id:'codex',primary_limit:{window_minutes:300,used_percent:32.5,resets_at:4500},
  secondary_limit:{window_minutes:10080,used_percent:101,resets_at:180000}}
]};
const plain=node=>typeof node==='string'?node:node.children.map(plain).join('');

test('idle native footer keeps limits and cumulative usage together and collapses the empty activity row',()=>{
 const tree=renderStatusline({thread,account},0,true,{},settings);
 assert.equal(tree.type,'col');assert.equal(tree.props.gap,0);assert.equal(tree.children.length,2);
 for(const row of tree.children){assert.equal(row.props.maxLines,1);assert.ok(row.children[0].props.color);}
 const [status,limits]=tree.children.map(plain);
 assert.match(status,/Model high.*working.*Context ░░░░░░░░ 6%.*#12345678.*示例.*构建与测试/);
 assert.match(limits,/5h 32\.5%.*7d 101%.*Reset 5h 1h 15m.*7d 2d 2h/);
 assert.doesNotMatch(limits,/Window|40\.7k|475\.0k/);
 assert.doesNotMatch(limits,/99%/);
 assert.match(limits,/Session ↓3k ↺512 ↑40$/);
 assert.match(plain(renderStatusline({thread,account},4500000,false,{},settings)),/5h pending/);
});

test('missing data, zeroes, control sequences and long labels stay bounded',()=>{
 const tree=renderStatusline({thread:{id:'blank-00000000',name:'\x1b[31m标题\n'+'x\u0301'.repeat(30000),
  usage:{context:{used_percentage:0},total:{output_tokens:0}}}},0,false,{},settings);
 const content=plain(tree);
 assert.match(content,/Context ░░░░░░░░ 0%.*标题.*Limits —.*Session ↓— ↺— ↑0/);
 assert.doesNotMatch(content,/[\x00-\x1f]/);
 assert.doesNotMatch(JSON.stringify(tree),/"color"/);
 assert.ok(Buffer.byteLength(content)<16384);
 assert.equal(renderStatusline(null),'HUD · waiting for thread');
});

test('stdio MCP discovery, notifications, invalid requests and interleaved A/B/resume A reads',t=>{
 const uri='ui://mz-codex-hud/footer';
 const request=(id,method,params)=>JSON.stringify({jsonrpc:'2.0',id,method,params});
 const read=(id,state)=>request(id,'resources/read',{uri,_meta:{'com.openai/codex-statusline-state':state}});
 const messages=[
  request(0,'initialize',{protocolVersion:'2025-06-18'}),request(undefined,'notifications/initialized'),
  request(1,'tools/list'),request(2,'resources/list'),read(3,{thread,account}),
  read(4,{thread:{id:'fixture-87654321',workspace:thread.workspace}}),
  '{',request(5,'resources/read',{uri:'ui://wrong'}),request(6,'unknown'),
  read('resume',{thread:{...thread,agent:{state:'ready'}}})
 ];
 const home=fixture(t).root,file=path.join(home,'config.json');
 fs.writeFileSync(file,JSON.stringify(settings));
 const child=spawnSync(process.execPath,['dist/statusline-server.js'],{
  cwd:new URL('../',import.meta.url),input:messages.join('\r\n')+'\r\n',encoding:'utf8',timeout:5000,
  env:{...process.env,CODEX_HOME:home,MZ_HUD_ORIGIN:'',MZ_HUD_CONFIG_FILE:file}
 });
 assert.equal(child.status,0,child.stderr);assert.equal(child.stderr,'');
 const responses=child.stdout.trim().split(/\r?\n/).map(line=>JSON.parse(line));
 assert.deepEqual(responses.map(r=>r.id),[0,1,2,3,4,null,5,6,'resume']);
 assert.equal(responses[0].result.protocolVersion,'2025-06-18');
 const [tool]=responses[1].result.tools;
 assert.deepEqual(tool._meta['openai/ui'].entrypoints,[{type:'statusline',resourceUri:uri}]);
 assert.equal(responses[2].result.resources[0].uri,uri);
 function footer(index){
  const {contents}=responses[index].result;assert.equal(contents.length,1);
  assert.equal(contents[0].uri,uri);assert.equal(contents[0].mimeType,'application/json');
  return plain(JSON.parse(contents[0].text));
 }
 assert.match(footer(3),/working.*#12345678.*5h 32\.5%/);
 assert.match(footer(4),/#87654321.*Limits —/);
 assert.doesNotMatch(footer(4),/12345678|构建与测试|working|512/);
 assert.deepEqual(responses.slice(5,8).map(r=>r.error.code),[-32700,-32602,-32601]);
 assert.match(footer(8),/ready.*#12345678.*Limits —/);
});

const row=(type,payload,ms=0)=>JSON.stringify({type,payload,timestamp:new Date(1700000000000+ms).toISOString()})+'\n';
const event=(type,fields={},ms)=>row('event_msg',{type,...fields},ms);
const progress=message=>event('agent_message',{phase:'commentary',message});
function fixture(t){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'hud-statusline-'));
 const data=new StatuslineData(root);
 t.after(()=>{data.close();fs.rmSync(root,{recursive:true,force:true,maxRetries:5});});
 const file=id=>path.join(root,'rollout-fixture-'+id+'.jsonl');
 const start=(id,body='')=>fs.writeFileSync(file(id),row('session_meta',{id,cwd:root})+event('task_started')+body);
 const read=(id=thread.id,working=true)=>data.read(id,root,working);
 const display=(extras,mode='working',now=1700000003000)=>plain(renderStatusline({
  thread:{...thread,workspace:{cwd:root},agent:{state:mode}},account
 },now,false,extras,settings));
 return {root,file,start,read,display,data};
}
async function until(read,ready){
 const deadline=Date.now()+4000;
 while(Date.now()<deadline){
  const result=read();
  if(ready(result))return result;
  await delay(25);
 }
 assert.fail('Background update did not arrive');
}

test('verified activity supplements the live thread without exposing private content or overriding official usage',async t=>{
 const {root,file,start,read,display}=fixture(t);
 execFileSync('git',['init','-q','-b','hud-test',root],{windowsHide:true});
 const plan=[{step:'done',status:'completed'},{step:'Next step',status:'in_progress'}];
 start(thread.id,
  row('response_item',{type:'function_call',call_id:'plan',name:'update_plan',arguments:JSON.stringify({plan})})+
  row('response_item',{type:'function_call_output',call_id:'plan',output:'PRIVATE'})+
  event('item_started',{item:{type:'McpToolCall',id:'m',server:'PRIVATE',tool:'PRIVATE'}})+
  event('item_completed',{item:{type:'SubAgentActivity',id:'s',agent_thread_id:'child-one',agent_path:'/root/test',kind:'started'}})+
  event('token_count',{info:{last_token_usage:{input_tokens:532,cached_input_tokens:117,output_tokens:9},model_context_window:111,
   total_token_usage:{input_tokens:999}},rate_limits:{primary:{used_percent:88,window_minutes:300}}})+
  row('response_item',{type:'message',role:'user',content:[{text:'PRIVATE'}]})+
  event('agent_reasoning',{text:'PRIVATE'})+event('agent_message',{phase:'final_answer',message:'PRIVATE'}));
 const child=row('session_meta',{id:'child-one',source:{subagent:{thread_spawn:{parent_thread_id:thread.id}}}});
 fs.writeFileSync(file('child-one'),child+event('task_started',{},1000));
 const first=await until(read,x=>x.git&&x.snapshot?.agents[0]?.status==='running');
 const text=display(first);
 assert.match(text,/Context ░░░░░░░░ 6%.*hud-test\*.*5h 32\.5%.*Last ↓532 ↺117 ↑9.*Session ↓3k.*Next step.*Tools 1\/2 ◐ MCP.*Agents 1\/1.*Tasks 1\/2/);
 assert.doesNotMatch(text,/PRIVATE|88%|999/);
 fs.appendFileSync(file('child-one'),event('task_complete',{},2000));
 fs.appendFileSync(file(thread.id),progress('公开进度')+event('item_completed',{item:{type:'McpToolCall',id:'m',server:'PRIVATE',tool:'PRIVATE',status:'failed'}},2000));
 const next=await until(read,x=>x.snapshot?.progress?.message&&x.snapshot.agents[0].status==='done');
 assert.match(display(next),/公开进度.*Tools 0\/2 ✗ MCP !1.*Agents 0\/1/);
 assert.doesNotMatch(display(next,'ready'),/公开进度/);
 assert.doesNotMatch(display(next,'working',1700000063000),/Tools/);
 fs.appendFileSync(file(thread.id),event('task_complete',{},3000));
 const end=await until(read,x=>x.snapshot?.status==='idle');
 assert.doesNotMatch(display(end),/公开进度|Next step/);
});

test('a delayed log read cannot block the footer or publish to another thread in the same directory',async t=>{
 const {start,read,display}=fixture(t);
 const other='second-12345678';
 start(thread.id,progress('From A'));start(other,progress('From B'));
 let release,started;
 const gate=new Promise(resolve=>{release=resolve;});
 const waiting=new Promise(resolve=>{started=resolve;});
 const original=SessionReader.prototype.read;
 t.mock.method(SessionReader.prototype,'read',async function(){
  if(this.sessionId===thread.id){started();await gate;}
  return original.call(this);
 });
 assert.match(display(read()),/Context ░░░░░░░░ 6%/);
 try{
  assert.equal(await Promise.race([waiting.then(()=>true),delay(2000,false,{ref:false})]),true);
  assert.equal(read().snapshot,undefined);
  assert.equal(read(other).snapshot,undefined);
  const b=await until(()=>read(other),x=>x.snapshot);
  assert.equal(b.snapshot.progress.message,'From B');
  assert.doesNotMatch(display(b),/From B/);
 }finally{release();}
 await delay(100);
 assert.equal(read(other).snapshot.progress.message,'From B');
 assert.equal(read().snapshot,undefined);
 assert.match(display(await until(read,x=>x.snapshot)),/From A/);
});

test('ambiguous, prefix-only, foreign and replaced headers cannot supply activity',async t=>{
 const {root,file,start,read,display}=fixture(t);
 const id=thread.id;
 start(id,progress('Verified'));
 fs.copyFileSync(file(id),path.join(root,'duplicate-'+id+'.jsonl'));
 fs.writeFileSync(file('foreign'),row('session_meta',{id})+event('task_started')+progress('PRIVATE'));
 for(const candidate of [id,id.slice(0,-2),'foreign']){
  assert.equal(read(candidate).snapshot,undefined);await delay(120);
  assert.equal(read(candidate).snapshot,undefined);
 }
 fs.unlinkSync(path.join(root,'duplicate-'+id+'.jsonl'));
 const initial=await until(read,x=>x.snapshot);
 assert.match(display(initial),/Verified/);
 fs.writeFileSync(file(id),event('task_started')+progress('PRIVATE'));
 const cleared=await until(read,x=>!x.snapshot);
 assert.doesNotMatch(display(cleared),/PRIVATE|Verified/);
});

test('native display honors both Chinese locales, custom bars, color thresholds and narrow lines',()=>{
 const options={...thread,usage:{...thread.usage,context:{...thread.usage.context,used_percentage:80}}};
 for(const language of ['zh-Hans','zh-Hant']){
  const config=validateConfig({language,colors:{warning:208,usage:'#2969ac',barFilled:'+',barEmpty:'-'},
   display:{showFiveHourUsage:true,contextValue:'remaining',usageValue:'remaining',showSevenDayUsage:false,showSessionTokens:true,
    showSessionName:true,showResetLabel:false}});
  const tree=renderStatusline({thread:options,account},0,true,{},config);
  const content=plain(tree);
  assert.match(content,/上下文 20%.*#12345678.*构建与测试.*5h 67\.5%.*\+\+\+\+\+---/);
  assert.match(content,language==='zh-Hant'?/處理中.*額度.*會話 ↓3k ↺512 ↑40/:/处理中.*额度.*会话 ↓3k ↺512 ↑40/);
  assert.doesNotMatch(content,/7d|重置|Session|Model/);
  assert.equal(tree.children[0].children.find(part=>plain(part).startsWith('上下文')).props.color,'#ff8700');
  assert.equal(tree.children[1].children[0].props.color,'#2969ac');
  const narrow=renderStatusline({thread:options,account},0,false,{},{...config,maxWidth:42});
  assert.ok(narrow.children.every(row=>displayWidth(plain(row))<=42));
  assert.match(plain(narrow),/#12345678/);
  assert.doesNotMatch(JSON.stringify(narrow),/"color"/);
 }
});
test('disabled groups stay hidden and Codex identity preferences remain available',()=>{
 const config=validateConfig({display:{showUsage:false,showProgress:false,showContextBar:false,showTokenBreakdown:false,showEffortLevel:false,showSessionTokens:false},
  gitStatus:{enabled:false}});
 const extras={snapshot:{sessionId:thread.id,cwd:thread.workspace.cwd,status:'working',progress:{message:'hidden'},tools:[],todos:[],agents:[],latest:{input:2}},git:{branch:'hidden'}};
 const state={thread,account,config:{statusline_items:['model-with-reasoning','current-dir','thread-name']}};
 const tree=renderStatusline(state,0,true,extras,config);
 assert.equal(tree.children.length,1);
 assert.match(plain(tree),/Model high.*示例.*构建与测试/);
 assert.doesNotMatch(plain(tree),/hidden|Last|Context|Limits|Window|Session /);
});
test('packaged provider is discoverable and modes only change future pane startup',t=>{
 const {root}=fixture(t);
 const product=path.resolve(import.meta.dirname,'..');
 const json=file=>JSON.parse(fs.readFileSync(path.join(product,file),'utf8'));
 const plugin=json('.codex-plugin/plugin.json');
 const mcp=json(plugin.mcpServers).mcpServers['mz-codex-hud'];
 assert.equal(plugin.version,json('package.json').version);
 assert.equal(mcp.command,'node');assert.equal(mcp.cwd,'.');
 assert.ok(mcp.env_vars.includes('MZ_HUD_ORIGIN'));
 const file=path.join(root,'prefs.json');
 fs.writeFileSync(file,JSON.stringify({language:'zh-Hans',startup:{enabled:false},host:{autoStart:'enabled'},future:{keep:1}}));
 const env={...process.env,CODEX_HOME:root,MZ_HUD_CONFIG_FILE:file,MZ_HUD_ORIGIN:''};
 const mode=name=>execFileSync(process.execPath,['bin/hud.mjs','mode',name],{cwd:product,env,encoding:'utf8'});
 const read=()=>JSON.parse(fs.readFileSync(file,'utf8'));
 const first=read();
 assert.match(mode('native'),/\/statusline/);
 assert.equal(read().host.autoStart,'disabled');
 const rpc=(id,method,params)=>JSON.stringify({jsonrpc:'2.0',id,method,params});
 const input=[rpc(0,'initialize',{}),rpc(1,'resources/read',{uri:'ui://mz-codex-hud/footer',_meta:{'com.openai/codex-statusline-state':{thread,account}}})].join('\n')+'\n';
 const run=origin=>{
  const lines=execFileSync(process.execPath,mcp.args,{cwd:product,input,env:{...env,MZ_HUD_ORIGIN:origin},encoding:'utf8'}).trim().split('\n');
  assert.equal(JSON.parse(lines[0]).result.serverInfo.version,plugin.version);
  return plain(JSON.parse(JSON.parse(lines[1]).result.contents[0].text));
 };
 assert.match(run(''),/上下文 ░░░░░░░░ 6%/);
 assert.match(run('live-pane'),/窗格.*\/statusline/);
 assert.match(mode('pane'),/Default status line/);
 assert.equal(read().host.autoStart,'enabled');assert.equal(read().startup.enabled,false);
 assert.equal(read().language,first.language);assert.deepEqual(read().future,first.future);
 assert.equal(fs.existsSync(path.join(root,'config.toml')),false);
});

test('Codex context selectors resolve to one native field in all formats, even after moving or hiding it',()=>{
 const state={thread,config:{statusline_items:['context-remaining','used-tokens','context-used','context-window-size']}};
 const layout=defaultLayout(settings);
 const text=plain(renderStatusline(state,0,false,{},settings));
 assert.match(text,/working │ Context ░░░░░░░░ 6%/);
 assert.doesNotMatch(text,/Window|40\.7k|475\.0k/);
 layout.rows[0].splice(layout.rows[0].indexOf('context'),1);layout.rows[1].unshift('context');
 layout.barLength=5;layout.separator='→';layout.colors.context='#123abc';
 const values={percent:'Context 6%',remaining:'Context 94% left',tokens:'Context 40.7k / 475.0k',bar:'Context ░░░░░',barPercent:'Context ░░░░░ 6%',both:'Context 6% (40.7k / 475.0k)'};
 for(const [mode,value]of Object.entries(values)){
  layout.context=mode;
  const config=validateConfig({...settings,nativeLayout:layout});
  const tree=renderStatusline(state,0,true,{},config);
  assert.equal(plain(tree).split('Context').length,2);
  const last=tree.children.at(-1).children;
  assert.equal(plain(last[0]),value);
  assert.equal(last[0].props.color,'#123abc');
  assert.equal(last[1],' → ');
  assert.doesNotMatch(plain(tree),/Window/);
 }
 layout.visibility.context=false;
 assert.doesNotMatch(plain(renderStatusline(state,0,false,{},{...settings,nativeLayout:layout})),/Context|Window|475\.0k/);
 layout.rows[0].push('context');
 assert.throws(()=>validateLayout(layout),/Invalid native/);
});

test('weekly-only quota displays the period once and respects the quota style',()=>{
 const weekly={rate_limits:[{limit_id:'codex',secondary_limit:{window_minutes:10080,used_percent:63,resets_at:86400}}]};
 const layout=defaultLayout(settings);layout.limits='percent';
 const limits=plain(renderStatusline({thread,account:weekly},0,true,{},{...settings,nativeLayout:layout}).children[1]);
 assert.equal(limits,'Limits 7d 63% │ Reset 1d 0h │ Session ↓3k ↺512 ↑40');
});

test('token fields support independent formats, legacy layouts and a hidden Last by default',()=>{
 const snapshot={sessionId:thread.id,tools:[],todos:[],agents:[],latest:{input:1500,cached:750,output:200}};
 const output=(config,target=thread)=>plain(renderStatusline({thread:target},0,false,{snapshot},config));
 const fresh=output(validateConfig({}));
 assert.doesNotMatch(fresh,/Last/);assert.match(fresh,/Session ↓3k ↺512 ↑40/);
 const layout=defaultLayout(settings);
 delete layout.session;delete layout.last;
 assert.match(output(validateConfig({...settings,nativeLayout:layout})),/Last ↓1.5k ↺750 ↑200.*Session ↓3k ↺512 ↑40/);
 const last=['in 1.5k cache 750 out 200','I:1.5k C:750 O:200','↓1.5k ↺750 ↑200','1.5k/750/200','1.7k'];
 const session=['in 3.0k cache 512 out 40','I:3k C:512 O:40','↓3k ↺512 ↑40','3k/512/40','3.04k'];
 const modes=['full','short','icon','minimal','total'];
 for(const [i,mode] of modes.entries()){
  const j=(i+1)%modes.length;
  const config=validateConfig({...settings,nativeLayout:{...layout,last:mode,session:modes[j]}});
  const text=output(config);
  assert.ok(text.endsWith('Last '+last[i]+' │ Session '+session[j]),text);
 }
 layout.session='total';
 assert.match(output({...settings,nativeLayout:layout},{...thread,usage:{total:{output_tokens:0}}}),/Session —$/);
 assert.match(output({...settings,nativeLayout:layout},{...thread,usage:{total:{total_input_tokens:0,output_tokens:0}}}),/Session 0$/);
 assert.throws(()=>validateLayout({...layout,last:'invalid'}),/Invalid native/);
 assert.throws(()=>validateLayout({...layout,session:3}),/Invalid native/);
});

test('progress can use the freed space without displacing activity or overriding custom rows',()=>{
 const message='正在核对调整后的会话统计和进度显示，确认长消息在第三行可以完整显示。';
 const snapshot={sessionId:thread.id,status:'working',progress:{message},tools:[],agents:[],todos:[]};
 const rows=config=>renderStatusline({thread,account},0,false,{snapshot},config).children.map(plain);
 const config=validateConfig({maxWidth:100});
 const [,stats,activity]=rows(config);
 assert.match(stats,/Session ↓3k/);
 assert.equal(activity,message);
 snapshot.progress.message=message.repeat(2);
 snapshot.todos.push({step:'Check',status:'in_progress'});
 const shared=rows(config)[2];
 assert.ok(displayWidth(shared)<=100);
 assert.match(shared,/… │ Tasks 0\/1$/);
 const custom=defaultLayout(config);
 custom.rows[1].pop();custom.rows[2].push('session');
 const moved=rows({...config,nativeLayout:custom});
 assert.doesNotMatch(moved[1],/Session/);
 assert.match(moved[2],/Tasks 0\/1 │ Session ↓3k/);
});
