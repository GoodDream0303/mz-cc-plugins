import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {defaultConfig,validateConfig,importClaude,saveConfig,loadConfig,set,get,preset,definitions,configPath,resetAppearance} from '../dist/config.js';
import {defaultLayout,visibleFields} from '../dist/statusline-layout.js';



test('fresh and reset layouts share the new defaults while saved preferences win',()=>{
 const fresh=defaultConfig();
 const old=validateConfig({language:'zh-Hans',startup:{enabled:true},host:{psmuxPath:'custom.exe'},
  gitStatus:{showDirty:true},terminal:{dynamicHeight:false},display:{showTools:false,showFiveHourUsage:true}});
 assert.equal(old.display.showTools,false);
 assert.equal(old.display.showFiveHourUsage,true);
 const reset=resetAppearance(set(old,'nativeLayout.context','tokens'));
 assert.equal(reset.language,'zh-Hans');
 for(const config of [fresh,reset]){
  for(const key of ['host','startup','terminal'])assert.equal(key in config,false);
  const layout=defaultLayout(config);
  assert.deepEqual(layout.rows[0].slice(0,4),['model','status','context','thread']);
  assert.equal(layout.context,'barPercent');assert.equal(layout.barLength,8);
  assert.equal(config.display.showFiveHourUsage,false);assert.equal(config.display.showSevenDayUsage,true);
  assert.equal(config.display.showEffortLevel,true);assert.equal(config.gitStatus.showDirty,false);
  const fields=visibleFields(config);
  assert.equal(fields.last,false);
  for(const key of ['context','limits','tools','agents','todos','session'])assert.equal(fields[key],true,key);
 }
 assert.equal(set(fresh,'display.contextValue','percent').nativeLayout.context,'percent');
});
test('legacy controls retire on save without changing native settings or unrelated keys',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hud-upgrade-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const file=path.join(dir,'config.json'),nativeLayout=defaultLayout(defaultConfig());
 nativeLayout.context='remaining';nativeLayout.visibility.last=true;
 const before=JSON.stringify({nativeLayout,language:'zh-Hant',host:{autoStart:'enabled',psmuxPath:'old.exe'},
  terminal:{initialRows:6},startup:{enabled:true},future:{keep:true},display:{toolsMaxVisible:5,showTools:false}});
 fs.writeFileSync(file,before);
 const config=loadConfig(file);
 assert.equal(fs.readFileSync(file,'utf8'),before);
 assert.throws(()=>set(config,'host.autoStart','enabled'),/Retired/);
 saveConfig(file,set(config,'maxWidth',90));
 const saved=JSON.parse(fs.readFileSync(file,'utf8'));
 assert.deepEqual(saved.nativeLayout,nativeLayout);assert.equal(saved.language,'zh-Hant');
 assert.equal(saved.display.showTools,false);assert.equal(saved.future.keep,true);
 assert.equal('toolsMaxVisible' in saved.display,false);
 for(const key of ['host','startup','terminal'])assert.equal(key in saved,false);
 assert.equal(fs.readFileSync(file+'.bak','utf8'),before);
});
test('config defaults and configuration labels are English while user text is preserved',()=>{
 assert.equal(get(defaultConfig(),'language'),'en');assert.ok(definitions.every(d=>!/[\u3400-\u9fff]/.test(d.label)));
 const config=set(defaultConfig(),'display.customLine','列出 Codex 常用插件');assert.equal(get(config,'display.customLine'),'列出 Codex 常用插件');
});

test('a selected profile configuration follows its child environment and rejects relative overrides',()=>{
 const custom=path.join(os.tmpdir(),'hud-selected','config.json');
 assert.equal(configPath({LOCALAPPDATA:os.tmpdir(),MZ_HUD_CONFIG_FILE:custom}),custom);
 assert.throws(()=>configPath({MZ_HUD_CONFIG_FILE:'relative.json'}),/absolute/i);
});

test('config import preserves explicit false and zero and maps the CLI version flag',()=>{
  const {config,report}=importClaude({display:{showTools:false,showAgents:true,showTodos:true,showMcp:true,showSessionTokens:true,sevenDayThreshold:0,showClaudeCodeVersion:true,showCost:true},gitStatus:{enabled:true,showDirty:false},extraFuture:{x:7}});
  assert.equal(get(config,'display.showTools'),false);
  assert.equal(get(config,'display.showAgents'),true);
  assert.equal(get(config,'display.sevenDayThreshold'),0);
  assert.equal(get(config,'display.showCodexVersion'),true);
  assert.equal(get(config,'gitStatus.showDirty'),false);
  assert.deepEqual(config.extraFuture,{x:7});
  assert.ok(report.some(r=>r.key==='display.showCost'&&r.status==='unavailable'));
  assert.ok(report.some(r=>r.key==='extraFuture.x'&&r.status==='unknown'));
});
test('config validation rejects wrong types, ranges, enums and prototype pollution',()=>{
  for(const value of [{display:{showTools:'false'}},{display:{showFiveHourUsage:'false'}},{display:{showSevenDayUsage:'false'}},{maxWidth:-1},{language:'xx'},{display:{usageThreshold:101}},JSON.parse('{"__proto__":{"polluted":true}}')]) assert.throws(()=>validateConfig(value));
  assert.throws(()=>set(defaultConfig(),'display.__proto__.x',1));
  assert.equal({}.polluted,undefined);
});

test('quota config preserves explicit switches and thresholds when filling missing defaults',()=>{
 const config=validateConfig({display:{showUsage:false,showFiveHourUsage:false,showSevenDayUsage:false,usageThreshold:35,sevenDayThreshold:80}});
 assert.equal(get(config,'display.showUsage'),false);assert.equal(get(config,'display.showFiveHourUsage'),false);assert.equal(get(config,'display.showSevenDayUsage'),false);
 assert.equal(get(config,'display.usageThreshold'),35);assert.equal(get(config,'display.sevenDayThreshold'),80);
 const essential=preset('essential',config);assert.equal(get(essential,'display.showUsage'),true);assert.equal(get(essential,'display.showFiveHourUsage'),true);assert.equal(get(essential,'display.showSevenDayUsage'),true);
});
test('config atomic save roundtrips unknown values and keeps first backup on later writes',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hud-config-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,'config.json');fs.writeFileSync(file,'{"future":{"keep":true}}');
  saveConfig(file,set(loadConfig(file),'display.showTools',true));
  const backup=fs.readFileSync(file+'.bak','utf8');
  saveConfig(file,set(loadConfig(file),'display.showTools',false));
  assert.equal(fs.readFileSync(file+'.bak','utf8'),backup);
  assert.deepEqual(loadConfig(file).future,{keep:true});
  assert.equal(get(loadConfig(file),'display.showTools'),false);
  const before=fs.readFileSync(file,'utf8');assert.throws(()=>saveConfig(file,{language:7}));assert.equal(fs.readFileSync(file,'utf8'),before);
});
test('config invalid JSON is reported without changing the original file',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hud-bad-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));const file=path.join(dir,'config.json');fs.writeFileSync(file,'{bad');
  assert.throws(()=>loadConfig(file));assert.equal(fs.readFileSync(file,'utf8'),'{bad');
});
test('config presets are independent and preserve unknown advanced settings',()=>{
  const base=defaultConfig();base.extra={v:1};const minimal=preset('minimal',base);
  assert.equal(get(minimal,'display.showModel'),false);assert.equal(get(minimal,'display.showContextBar'),true);assert.equal(get(minimal,'display.showTools'),false);
  assert.deepEqual(minimal.extra,{v:1});assert.equal(get(preset('full',base),'display.showTools'),true);assert.equal(get(preset('full',base),'display.showCost'),false);
});
test('accepted near-limit config saves within the physical byte limit and reloads losslessly',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hud-size-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));const file=path.join(dir,'config.json');const config=defaultConfig();config.future='';config.future='x'.repeat(65504-Buffer.byteLength(JSON.stringify(config)));assert.equal(Buffer.byteLength(JSON.stringify(config)),65504);assert.ok(Buffer.byteLength(JSON.stringify(config,null,2)+'\n')>65536);
 saveConfig(file,config);assert.ok(fs.statSync(file).size<=65536);assert.equal(loadConfig(file).future,config.future);
});
test('normalized config that exceeds the byte limit cannot replace an existing file',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hud-oversize-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));const file=path.join(dir,'config.json');saveConfig(file,defaultConfig());const before=fs.readFileSync(file,'utf8');
 assert.throws(()=>saveConfig(file,{future:'x'.repeat(64000)}),/64 KiB/);assert.equal(fs.readFileSync(file,'utf8'),before);assert.ok(!fs.existsSync(file+'.bak'));
});
