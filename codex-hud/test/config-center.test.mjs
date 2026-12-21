import test from 'node:test';
import assert from 'node:assert/strict';
import {ConfigCenter} from '../dist/config-center.js';
import {defaultConfig,preferenceValue,set,validateConfig} from '../dist/config.js';
import {defaultLayout,visibleFields} from '../dist/statusline-layout.js';
import {displayWidth} from '../dist/terminal-text.js';

function fixture(config=defaultConfig()){
 const center=new ConfigCenter(config);
 const press=(name,input)=>center.key(input??(name.length===1?name:''),{name,meta:name==='escape'});
 const view=()=>center.screen(115,28,false).join('\n');
 return {config,center,press,view};
}

test('layout and general settings share one draft until save, including switching languages',()=>{
 const {config,center,press,view}=fixture();
 assert.match(view(),/1\. Layout editor.*7\. Browser editor/s);
 press('return');press('left');press('left');press('tab');press('escape');
 assert.match(view(),/Context 78\.0k \/ 212\.0k/);
 press('6');press('right');press('escape');
 assert.match(view(),/配置中心.*上下文 78\.0k \/ 212\.0k/s);
 press('1');assert.match(view(),/Token 数/);press('escape');
 press('5');press('down');press('space');press('escape');
 assert.doesNotMatch(view(),/7d 63%/);
 assert.equal(press('s'),'save');
 assert.equal(center.config.nativeLayout.rows[1].at(-1),'context');
 assert.equal(center.config.language,'zh-Hans');
 assert.equal(center.config.display.showSevenDayUsage,false);
 assert.deepEqual(config,defaultConfig());
});
test('browser can open directly, but a draft must be saved or kept in the center',()=>{
 assert.equal(fixture().press('7'),'browser');
 const {press,view}=fixture();
 press('down');press('return');press('down');press('return');
 press('1');press('2');press('0');press('return');press('escape');
 assert.equal(press('7'),undefined);assert.match(view(),/Unsaved changes/);
 press('escape');press('2');assert.match(view(),/120/);
 press('escape');press('7');assert.equal(press('s'),'browser');
});
test('reset appearance needs confirmation and preserves language and unknown preferences',()=>{
 const original=validateConfig({language:'zh-Hant',maxWidth:67,future:{keep:true}});
 const {press,center}=fixture(set(original,'nativeLayout.context','tokens'));
 press('8');press('escape');assert.equal(center.changed,false);
 press('8');press('y');
 assert.equal(center.config.maxWidth,0);assert.equal(center.config.nativeLayout,undefined);
 for(const key of ['language','future'])assert.deepEqual(center.config[key],original[key]);
 assert.equal(press('q'),'cancel');
});
test('explicit changes supersede corresponding layout overrides without resetting other preferences',()=>{
 const base=defaultConfig(),layout=defaultLayout(base);
 layout.context='bar';layout.visibility.model=true;layout.visibility.tools=false;
 layout.colors={context:'#010203',tools:'#abcdef'};
 const config=validateConfig({...base,nativeLayout:layout});
 assert.equal(preferenceValue(config,'colors.context'),'#010203');
 const next=set(set(set(config,'display.showModel',false),'display.contextValue','tokens'),'colors.context','cyan');
 assert.equal(visibleFields(next,['model']).model,false);
 assert.equal(next.nativeLayout.context,'tokens');
 assert.equal(next.nativeLayout.visibility.tools,false);
 assert.deepEqual(next.nativeLayout.colors,{tools:'#abcdef'});
 assert.equal(preferenceValue(next,'colors.context'),'cyan');
 assert.deepEqual(next.nativeLayout.rows,layout.rows);
 assert.equal(config.nativeLayout.context,'bar');
});
test('all groups fit a narrow terminal, range errors keep the draft, and presets update visibility',()=>{
 for(const language of ['en','zh-Hans','zh-Hant']){
  const {center,press}=fixture(validateConfig({language}));
  for(const n of '1234568'){
   press(n);
   const lines=center.screen(42,14,false);
   assert.ok(lines.length<=14&&lines.every(l=>displayWidth(l)<42&&!l.includes('undefined')));
   press('escape');
  }
  press('2');press('down');press('return');press('-');press('3');press('return');
  assert.equal(center.config.maxWidth,0);
  press('escape');press('up');press('up');press('up');press('up');press('return');
  assert.deepEqual(Object.entries(visibleFields(center.config,['model','thread-name'])).filter(([,value])=>value).map(([key])=>key),['context']);
 }
});

test('explicit layout edits update rendered positions without losing unrelated row moves',()=>{
 const layout=defaultLayout(defaultConfig());
 layout.rows[2].push(layout.rows[1].pop());
 const base=validateConfig({display:{customLine:'Marker'},nativeLayout:layout});
 const first=set(base,'display.customLinePosition','first');
 assert.equal(first.nativeLayout.rows[0][0],'custom');
 assert.equal(first.nativeLayout.rows[2].at(-1),'session');
 assert.match(fixture(first).view(),/\nMarker /);
 const last=set(first,'display.customLinePosition','last');
 assert.equal(last.nativeLayout.rows[2].at(-1),'custom');
 const ordered=set(last,'projectLineOrder',['project','model']);
 const fresh=set(defaultConfig(),'projectLineOrder',['project','model']);
 assert.deepEqual(fresh.nativeLayout.rows[0],ordered.nativeLayout.rows[0]);
 assert.deepEqual(ordered.nativeLayout.rows[0].slice(0,2),['project','model']);
 assert.equal(ordered.nativeLayout.rows[2].at(-1),'custom');
 assert.throws(()=>set(base,'projectLineOrder',['project','typo']));
 assert.throws(()=>set(base,'projectLineOrder',['model','model']));
});
test('format edits reveal the field and an explicit hide still wins afterwards',()=>{
 for(const [key,mode] of [['last','minimal'],['session','total'],['context','percent'],['limits','bar']]){
  const hidden=set(defaultConfig(),'nativeLayout.visibility.'+key,false);
  const changed=set(hidden,'nativeLayout.'+key,mode);
  assert.equal(visibleFields(changed)[key],true);
  assert.equal(visibleFields(set(changed,'nativeLayout.visibility.'+key,false))[key],false);
 }
});
