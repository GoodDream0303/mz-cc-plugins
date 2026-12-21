import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {cleanEnvironment} from './support/clean-env.mjs';

const cli=path.resolve(import.meta.dirname,'../bin/hud.mjs');
function fixture(t){
 const cwd=fs.mkdtempSync(path.join(os.tmpdir(),'hud-cli-'));
 t.after(()=>fs.rmSync(cwd,{recursive:true,force:true}));
 const fallback=path.join(cwd,'fallback.json'),target=path.join(cwd,'target file.json'),source=path.join(cwd,'sample.json');
 const env=cleanEnvironment(cwd,{MZ_HUD_CONFIG_FILE:fallback});
 const original=JSON.stringify({language:'zh-Hant',future:{keep:true}});
 fs.writeFileSync(fallback,original);fs.writeFileSync(target,original);
 fs.writeFileSync(source,JSON.stringify({language:'en',display:{showTools:false}}));
 const run=(...args)=>{
  const r=spawnSync(process.execPath,[cli,...args],{cwd,env,input:'',encoding:'utf8',timeout:5000});
  assert.ifError(r.error);return r;
 };
 return {cwd,env,fallback,target,source,original,run,read:file=>fs.readFileSync(file,'utf8')};
}

test('invalid arguments fail before writing the default or explicit file',t=>{
 const {fallback,target,source,original,run,read}=fixture(t);
 const set=['config','set','language','en'];
 for(const args of [
  [...set,'--config'],[...set,'--config='],[...set,'--config',target,'--config',fallback],
  [...set,'--dry-run'],[...set,'extra'],['config','set','display.customLine','--config',target],
  ['config','sett','language','en'],['config','show','extra'],['config','set','display.showToolz','false'],
  ['config','set','nativeLayout.visibility.typo','true'],['config','set','display.showCost','true'],
  ['import-claude','--yes','--path',source,'--config'],['import-claude','--yes','--path',source,'--config','--yes'],
  ['import-claude','--path',source,'--yes','--dry-run'],['import-claude','--path=','--yes'],
  ['doctor','--yes'],['layout','--terminal','--no-open'],['configure','--plain'],['list']
 ]){
  const r=run(...args);
  assert.equal(r.status,1,args.join(' '));assert.match(r.stderr,/Codex HUD:/);
  assert.equal(r.stdout,'');assert.equal(read(fallback),original);assert.equal(read(target),original);
 }
 for(const file of [target,fallback])assert.equal(fs.existsSync(file+'.bak'),false);
});
test('set and show accept explicit files with spaces, preserve old fields and leave defaults alone',t=>{
 const {target,fallback,original,run,read}=fixture(t);
 const saved=run('config','set','nativeLayout.last','total','--config',target);
 assert.equal(saved.status,0,saved.stderr);
 const shown=run('config','show','--config='+target);
 assert.equal(shown.status,0,shown.stderr);
 const settings=JSON.parse(shown.stdout);
 assert.equal(settings.future.keep,true);
 assert.equal(settings.nativeLayout.last,'total');assert.equal(settings.nativeLayout.visibility.last,true);
 assert.equal(read(fallback),original);
});
test('import previews, then overwrites only the confirmed target',t=>{
 const {target,fallback,source,original,run,read}=fixture(t);
 const args=['import-claude','--path',source,'--config',target];
 const preview=run(...args);
 assert.equal(preview.status,0);assert.match(preview.stdout,/Preview only/);
 assert.equal(read(target),original);
 assert.equal(run(...args,'--yes').status,0);
 assert.equal(JSON.parse(read(target)).display.showTools,false);assert.equal(read(fallback),original);
});

test('doctor distinguishes a disabled registration from unknown or missing state',{skip:process.platform!=='win32'},t=>{
 const {cwd,env,run}=fixture(t);
 const npm=path.join(cwd,'npm fixture');
 const entry=path.join(npm,'node_modules','@openai','codex','bin','codex.js');
 fs.mkdirSync(path.dirname(entry),{recursive:true});
 fs.writeFileSync(path.join(npm,'codex.cmd'),'');
 env.PATH=npm;
 const item={pluginId:'codex-hud@mz-cc-plugins',installed:true,enabled:false,version:'0.13.0'};
 for(const installed of [[item],[],[item,item]]){
  fs.writeFileSync(entry,'console.log('+JSON.stringify(JSON.stringify({installed}))+');');
  const r=run('doctor');
  assert.equal(r.status,0,r.stderr);
  const report=JSON.parse(r.stdout);
  assert.equal(report.installed,[false,true,null][installed.length]);
  assert.equal(report.enabled,installed.length===2?null:false);
  assert.equal(report.installedVersion,installed.length===1?item.version:null);
  assert.equal(report.selected,null);assert.equal(report.runningVersions,null);
 }
});
