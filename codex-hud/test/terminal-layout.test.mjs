import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {validateConfig} from '../dist/config.js';
import {validateLayout} from '../dist/statusline-layout.js';
import {TerminalLayout} from '../dist/terminal-layout.js';
import {displayWidth} from '../dist/terminal-text.js';

test('keyboard moves one field, keeps selection and edits a draft of the browser layout',()=>{
 const config=validateConfig({display:{showSessionTokens:true}});
 const first=new TerminalLayout(config);
 first.key('',{name:'left'});
 first.key('',{name:'left'});
 first.key('+',{});
 first.key('',{name:'tab'});
 first.key('c',{name:'c'});
 first.key(']',{});
 first.key(',',{});
 assert.equal(first.selected,'context');
 assert.equal(first.layout.rows[1].at(-1),'context');
 assert.equal(first.layout.context,'tokens');
 assert.equal(first.layout.rows.flat().filter(k=>k==='context').length,1);
 assert.equal(first.layout.barLength,9);
 assert.equal(first.layout.separator,'·');
 assert.match(first.layout.colors.context,/^#[0-9a-f]{6}$/);
 validateLayout(first.layout);
 assert.equal(config.nativeLayout,undefined);
 const saved=structuredClone(first.layout);
 const second=new TerminalLayout({...config,nativeLayout:first.layout});
 assert.match(second.screen(130,25,false)[2],/Context 78.0k \/ 212.0k/);
 second.key('',{name:'tab',shift:true});
 assert.equal(second.layout.rows[0].at(-1),'context');
 second.key('',{name:'space'});
 assert.doesNotMatch(second.screen(130,25,false).slice(0,4).join(''),/Context/);
 second.key('',{name:'r'});
 assert.equal(second.layout.context,'barPercent');
 for(let i=0;i<3;i++)second.key('',{name:'u'});
 assert.deepEqual(second.layout,saved);
 assert.deepEqual(first.layout,saved);
});

test('keyboard editor keeps labels and selection visible when scrolled and resized',()=>{
 for(const language of ['en','zh-Hans','zh-Hant']){
  const editor=new TerminalLayout(validateConfig({language}));
  editor.key('v',{name:'v'});
  assert.match(editor.screen(120,30,false).slice(0,4).join(''),/Checking release|正在核/);
  for(let i=0;i<editor.layout.rows.flat().length;i++){
   const lines=editor.screen(42,14,false);
   assert.ok(lines.length<=14&&lines.every(s=>displayWidth(s)<42&&!s.includes('\x1b')));
   assert.equal(lines.filter(s=>s.startsWith('›')).length,1);
   assert.doesNotMatch(lines.join(''),/undefined/);
   if(editor.selected==='limits'){
    editor.key('',{name:'left'});
    assert.equal(editor.layout.limits,'bar');
   }
   editor.key('',{name:'down'});
  }
  assert.equal(editor.selected,'context');
  assert.equal(editor.key(undefined,{name:'escape',meta:true}),'cancel');
  assert.equal(editor.key('\x03',{name:'c',ctrl:true}),'cancel');
  assert.equal(editor.key('q',{name:'q'}),'cancel');
  assert.equal(editor.key('s',{name:'s'}),'save');
 }
});

test('terminal editor refuses a pipe without opening a browser or accepting piped keys',()=>{
 const result=spawnSync(process.execPath,['bin/hud.mjs','layout','--terminal'],{
  cwd:new URL('../',import.meta.url),input:'s',encoding:'utf8',timeout:5000
 });
 assert.equal(result.status,1);assert.match(result.stderr,/interactive terminal/);
 assert.equal(result.stdout,'');
});

test('Last and Session cycle independently in the keyboard preview',()=>{
 const editor=new TerminalLayout(validateConfig({}));
 const text=()=>editor.screen(150,32,false).slice(0,4).join('\n');
 assert.doesNotMatch(text(),/Last /);
 assert.match(text(),/Session ↓1.2M ↺980k ↑18.2k/);
 editor.selected='last';
 editor.key('',{name:'right'});
 assert.match(text(),/Last 77.2k\/68.1k\/800/);
 editor.selected='session';
 editor.key('',{name:'left'});
 assert.match(text(),/Session I:1.2M C:980k O:18.2k/);
 assert.equal(editor.layout.last,'minimal');
 validateLayout(editor.layout);
});
