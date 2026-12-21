import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import {spawnSync} from 'node:child_process';import os from 'node:os';
import {cleanEnvironment,copyPackagedRuntime} from './support/clean-env.mjs';
const root=path.resolve(import.meta.dirname,'..');
test('offline native package works in a Unicode path with no launcher, hooks or backend',t=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'hud-offline-'));t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
 const cwd=path.join(tmp,'安装 目录');
 copyPackagedRuntime(root,cwd);
 const json=file=>JSON.parse(fs.readFileSync(path.join(cwd,file),'utf8'));
 const plugin=json('.codex-plugin/plugin.json'),pkg=json('package.json'),lock=json('package-lock.json');
 for(const v of [plugin.version,lock.version,lock.packages[''].version])assert.equal(v,pkg.version);
 assert.equal(plugin.hooks,undefined);
 for(const dir of ['backend','hooks','native','node_modules','src'])assert.equal(fs.existsSync(path.join(cwd,dir)),false,dir);
 assert.deepEqual(fs.readdirSync(path.join(cwd,'bin')).sort(),['hud.mjs','inspect-provider.py']);
 const env=cleanEnvironment(tmp);
 function run(args,input){
  const r=spawnSync(process.execPath,args,{cwd,env,input,encoding:'utf8',timeout:5000});
  assert.equal(r.status,0,r.stderr);assert.equal(r.stderr,'');return r.stdout;
 }
 const doctor=JSON.parse(run(['bin/hud.mjs','doctor']));
 assert.equal(doctor.version,pkg.version);assert.equal(doctor.config,'defaults');
 assert.equal(doctor.installed,null);assert.equal(doctor.enabled,null);
 assert.equal(doctor.selected,null);assert.equal(doctor.runningVersions,null);
 const help=run(['bin/hud.mjs','help']);
 assert.match(help,/\n  configure\n/);assert.match(help,/\/statusline/);
 assert.doesNotMatch(help,/psmux|watch|mode |--launch|setup --profile|--plain|\n  list/);
 const mcp=json(plugin.mcpServers).mcpServers[doctor.provider];
 const input=['initialize','tools/list','resources/read'].map((method,id)=>JSON.stringify({jsonrpc:'2.0',id,method,
  params:{uri:'ui://mz-codex-hud/footer',_meta:{'com.openai/codex-statusline-state':{thread:{id:'test-12345678'}}}}})).join('\n')+'\n';
 const [init,tools,read]=run(mcp.args,input).trim().split('\n').map(line=>JSON.parse(line).result);
 assert.equal(init.serverInfo.version,pkg.version);
 assert.equal(tools.tools[0].name,'statusline');assert.match(read.contents[0].text,/#12345678/);
 assert.equal(fs.existsSync(path.join(env.LOCALAPPDATA,'mz-codex-hud','config.json')),false);
});
test('marketplace onboarding resolves to a shipped skill without source or build dependencies',t=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'hud-onboarding-'));t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
 for(const item of ['.codex-plugin','skills'])fs.cpSync(path.join(root,item),path.join(tmp,item),{recursive:true});
 const manifest=JSON.parse(fs.readFileSync(path.join(tmp,'.codex-plugin','plugin.json'),'utf8'));
 const skills=path.resolve(tmp,manifest.skills);
 const names=fs.readdirSync(skills,{recursive:true}).filter(file=>path.basename(file)==='SKILL.md')
  .map(file=>fs.readFileSync(path.join(skills,file),'utf8').match(/^name:\s*(\S+)/m)?.[1]).sort();
 assert.deepEqual(names,['hud-configure','hud-doctor','hud-setup']);
 assert.equal(typeof manifest.onboardingSkill,'string','marketplace setup has no onboarding target');
 const skill=path.resolve(tmp,manifest.onboardingSkill);assert.ok(skill.startsWith(tmp+path.sep));
 assert.ok(fs.statSync(skill).isFile());assert.equal(path.basename(skill),'SKILL.md');assert.equal(path.basename(path.dirname(skill)),'hud-setup','marketplace setup must not invoke the manual start skill');
});
