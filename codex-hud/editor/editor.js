'use strict';
const $=id=>document.getElementById(id);
const token=location.hash.slice(1);
const words={
 title:['布局编辑器','佈局編輯器','Layout editor'],save:['保存布局','儲存佈局','Save layout'],reset:['恢复默认','恢復預設','Reset layout'],
 preview:['实时预览','即時預覽','Live preview'],sample:['模拟数据','模擬資料','Sample data'],idle:['空闲','閒置','Idle'],work:['工作中','工作中','Working'],
 layout:['字段排列','欄位排列','Field order'],hint:['拖动字段调整顺序或换行。点击字段编辑，划线表示已隐藏。','拖曳欄位調整順序或換行。點選欄位編輯，刪除線表示已隱藏。','Drag across rows or select a field to edit. Struck-through fields are hidden.'],
 undo:['撤销','復原','Undo'],length:['进度条长度','進度條長度','Bar length'],separator:['分隔符','分隔符','Separator'],
 row:['所在行','所在行','Row'],visible:['显示','顯示','Show'],left:['← 左移','← 左移','← Earlier'],right:['右移 →','右移 →','Later →'],
 format:['显示方式','顯示方式','Display format'],color:['字段颜色','欄位色彩','Field color'],inherit:['跟随主题','跟隨主題','Use default'],
 barRemaining:['进度条与剩余','進度條與剩餘','Bar + left'],
 local:['仅本机 · 关闭页面后服务退出','僅本機 · 關閉頁面後服務退出','Local only · Close this tab to stop the editor'],
 context:['上下文','上下文','Context'],thread:['会话 ID','會話 ID','Thread ID'],model:['模型与推理','模型與推理','Model & effort'],
 status:['运行状态','執行狀態','Run state'],project:['目录','目錄','Directory'],git:['Git 分支','Git 分支','Git branch'],
 sessionName:['会话名称','會話名稱','Thread name'],permissions:['权限','權限','Permissions'],provider:['模型提供方','模型提供者','Provider'],
 version:['版本','版本','Version'],limits:['额度','額度','Rate limits'],resetTime:['重置时间','重置時間','Reset time'],
 last:['最近请求','最近請求','Last request'],progress:['公开进度','公開進度','Progress'],tools:['工具','工具','Tools'],
 agents:['子代理','子代理','Agents'],todos:['待办','待辦','Tasks'],session:['会话用量','會話用量','Session usage'],
 duration:['时长','時長','Duration'],started:['开始时间','開始時間','Start time'],response:['最后响应','最後回應','Last response'],
 compactions:['压缩次数','壓縮次數','Compactions'],custom:['自定义文本','自訂文字','Custom text'],
 percent:['已用百分比','已用百分比','Used'],remaining:['剩余百分比','剩餘百分比','Remaining'],tokens:['Token 数','Token 數','Tokens'],
 bar:['进度条','進度條','Bar'],barPercent:['进度条与百分比','進度條與百分比','Bar + %'],both:['百分比与 Token','百分比與 Token','% + tokens'],
 one:['上下文只占一个位置，切换样式会替换原来的显示。','上下文只佔一個位置，切換樣式會取代原來的顯示。','Context appears once. Changing format replaces its contents.'],
 dynamic:['仅在有数据时显示。预览使用示例会话，颜色以终端主题为准。','僅在有資料時顯示。預覽使用範例會話，色彩依終端主題而定。','Shown when data is available. Actual colors depend on the terminal theme.'],
 edited:['有未保存的更改','有未儲存的變更','Unsaved changes'],saved:['已保存，HUD 将自动刷新','已儲存，HUD 將自動更新','Saved · HUD refreshes automatically'],
 failed:['无法完成操作，请检查设置或重新打开编辑器。','無法完成操作，請檢查設定或重新開啟編輯器。','Check settings or reopen the editor.'],
 conflict:['配置已被其他程序修改，请刷新页面后重新编辑。','設定已被其他程式修改，請重新載入後編輯。','Configuration changed elsewhere. Reload before editing.'],
 empty:['暂无可显示字段','暫無可顯示欄位','No fields available'],cols:[' 列',' 欄',' cols']
};
const modes={percent:'CTX 33%',remaining:'CTX 67% left',tokens:'CTX 78.0k / 212.0k',bar:'CTX ███░░░░░',barPercent:'CTX ███░░░░░ 33%',both:'33% (78k/212k)'};
const languages=['zh-Hans','zh-Hant','en'];
let lang=navigator.language.startsWith('zh')?(/TW|HK|Hant/i.test(navigator.language)?1:0):2;
let layout,initial,selected='context',working=false,historyStack=[],drag,requestId=0,persisted='',saving=false;
const tr=key=>words[key][lang];
const name=key=>tr(key==='reset'?'resetTime':key);
const changed=()=>JSON.stringify(layout)!==persisted;
function message(key,error=false){
 $('msg').textContent=key?tr(key):'';
 $('msg').classList.toggle('error',error);
}
async function api(route,value={}){
 const response=await fetch('/'+route,{method:'POST',headers:{'x-hud-editor':token,'content-type':'application/json'},body:JSON.stringify(value),keepalive:route==='close'});
 if(!response.ok)throw Error(response.status===409?'conflict':'failed');
 return response.json();
}
const palette={cyan:'#67e8f9',green:'#63df99',yellow:'#ffd078',magenta:'#db9fff',red:'#ff847a','status-metadata':'#a8bbbd'};
async function preview(){
 const id=++requestId;
 try{
  const rows=await api('preview',{layout,working,width:Number($('width').value)});
  if(id!==requestId)return;
  $('display').replaceChildren();
  if(!rows.length)$('display').textContent=tr('empty');
  for(const row of rows){
   const line=document.createElement('div');
   for(const item of row){
    const span=document.createElement('span');
    span.textContent=item.text;
    span.style.color=palette[item.color]||item.color||'#678183';
    line.append(span);
   }
   $('display').append(line);
  }
 }catch{if(id===requestId)message('failed',true);}
}
function remember(){
 historyStack.push(structuredClone(layout));
 if(historyStack.length>50)historyStack.shift();
}
function mark(){
 $('undo').disabled=!historyStack.length;
 $('save').disabled=saving||!changed();
 message(changed()?'edited':'');
 preview();
}
function visible(key){return layout.visibility[key]??initial.visible[key];}
function locationOf(key){const r=layout.rows.findIndex(row=>row.includes(key));return [r,layout.rows[r].indexOf(key)];}
function move(key,row,index){
 const [old,at]=locationOf(key);
 if(old===row&&index>at)index--;
 if(old===row&&index===at)return;
 remember();
 layout.rows[old].splice(at,1);
 layout.rows[row].splice(index,0,key);
 selected=key;render();
}
function offset(delta){
 const [row,index]=locationOf(selected);
 move(selected,row,index+(delta<0?-1:2));
}
function clearDrop(){document.querySelectorAll('.before,.after,.over').forEach(el=>el.classList.remove('before','after','over'));}
function dropPlace(e,row){
 const chip=e.target.closest('.chip');
 if(!chip)return [layout.rows[row].length,false];
 const rect=chip.getBoundingClientRect(),after=e.clientX>rect.left+rect.width/2;
 return [layout.rows[row].indexOf(chip.dataset.key)+Number(after),after];
}
function choice(key,row){
 const chip=document.createElement('button');
 chip.className='chip'+(key===selected?' chosen':'')+(visible(key)?'':' off');
 chip.dataset.key=key;
 const text=document.createElement('span');text.textContent=name(key);chip.append(text);
 chip.draggable=true;
 chip.setAttribute('aria-pressed',String(selected===key));
 chip.onclick=()=>{selected=key;render();document.querySelector('.chosen').focus({preventScroll:true});};
 chip.ondragstart=e=>{drag=key;e.dataTransfer.setData('text/plain',key);e.dataTransfer.effectAllowed='move';};
 chip.ondragend=()=>{drag=null;clearDrop();};
 return chip;
}
function rowName(index){return lang===2?'Row '+(index+1):'第 '+(index+1)+' 行';}
function render(){
 document.documentElement.lang=languages[lang];
 $('locale').value=languages[lang];
 document.querySelectorAll('[data-t]').forEach(el=>{el.textContent=tr(el.dataset.t);});
 for(const option of $('width').options){const n=parseInt(option.value);option.value=n;option.textContent=n+tr('cols');}
 $('rows').replaceChildren();$('row').replaceChildren();
 layout.rows.forEach((keys,index)=>{
  $('row').add(new Option(rowName(index),index));
  const lane=document.createElement('div'),title=document.createElement('strong'),items=document.createElement('div');
  lane.className='lane';items.className='items';title.textContent=rowName(index);
  items.append(...keys.map(key=>choice(key,index)));
  lane.append(title,items);$('rows').append(lane);
  lane.ondragover=e=>{
   if(!drag)return;
   e.preventDefault();clearDrop();lane.classList.add('over');
   const [,after]=dropPlace(e,index);
   e.target.closest('.chip')?.classList.add(after?'after':'before');
  };
  lane.ondrop=e=>{
   if(!drag)return;
   e.preventDefault();
   const [at]=dropPlace(e,index);
   move(drag,index,at);drag=null;clearDrop();
  };
 });
 const [row,index]=locationOf(selected);
 $('field').textContent=name(selected);
 $('row').value=String(row);
 $('left').disabled=index===0;$('right').disabled=index===layout.rows[row].length-1;
 $('show').checked=visible(selected);
 $('length').value=layout.barLength;$('bars').value=layout.barLength;
 $('separator').value=layout.separator;
 $('formats').hidden=selected!=='context'&&selected!=='limits';
 $('choices').replaceChildren();
 const formats=selected==='limits'?{percent:'7d 63%',remaining:'7d 37% left',bar:'7d █████░░░',barPercent:'7d 63% █████░░░',barRemaining:'7d 37% left ███░░░░░'}:modes;
 for(const [key,example] of Object.entries(formats)){
  const button=document.createElement('button'),code=document.createElement('code');
  button.className='choice';button.dataset.format=key;button.textContent=tr(key);code.textContent=example;button.append(code);
  button.setAttribute('aria-pressed',String(key===layout[selected]));
  button.onclick=()=>{remember();layout[selected]=key;layout.visibility[selected]=true;render();};
  $('choices').append(button);
 }
 $('color').value=layout.colors[selected]||'#47be97';
 $('hex').textContent=layout.colors[selected]||'—';
 $('note').textContent=tr(selected==='context'?'one':'dynamic');
 $('idle').setAttribute('aria-pressed',String(!working));$('work').setAttribute('aria-pressed',String(working));
 mark();
}
async function start(){
 initial=await api('init');
 layout=initial.layout;persisted=JSON.stringify(layout);
 $('locale').onchange=()=>{lang=languages.indexOf($('locale').value);render();};
 $('idle').onclick=()=>{working=false;render();};
 $('work').onclick=()=>{working=true;render();};
 $('width').onchange=preview;
 $('undo').onclick=()=>{if(historyStack.length){layout=historyStack.pop();render();}};
 $('reset').onclick=()=>{remember();layout=structuredClone(initial.defaults);render();};
 $('left').onclick=()=>offset(-1);$('right').onclick=()=>offset(1);
 $('row').onchange=()=>{const target=Number($('row').value);move(selected,target,layout.rows[target].length);};
 $('show').onchange=()=>{remember();layout.visibility[selected]=$('show').checked;render();};
 $('length').oninput=()=>{remember();layout.barLength=Number($('length').value);$('bars').value=layout.barLength;mark();};
 $('separator').oninput=()=>{remember();layout.separator=$('separator').value;mark();};
 $('color').oninput=()=>{remember();layout.colors[selected]=$('color').value;$('hex').textContent=layout.colors[selected];mark();};
 $('clearColor').onclick=()=>{remember();delete layout.colors[selected];render();};
 $('save').onclick=async()=>{
  const snapshot=JSON.stringify(layout);saving=true;$('save').disabled=true;
  try{await api('save',{layout});persisted=snapshot;message(changed()?'edited':'saved');}
  catch(error){message(error.message==='conflict'?'conflict':'failed',true);}
  finally{saving=false;$('save').disabled=!changed();}
 };
 window.addEventListener('beforeunload',e=>{if(changed()){e.preventDefault();e.returnValue='';}});
 window.addEventListener('pagehide',()=>{api('close').catch(()=>{});});
 setInterval(()=>api('ping').catch(()=>message('failed',true)),30000);
 render();
}
start().catch(()=>message('failed',true));
