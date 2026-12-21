import type {Config} from './config.js';

export const projectFields=['model','project','git','sessionName','permissions','provider','version'];
const rows=[
 ['model','status','context','thread',...projectFields.slice(1)],
 ['limits','reset','last','session'],
 ['progress','tools','agents','todos','duration','started','response','compactions','custom']
];
const keys=new Set(rows.flat());
export const formats=['percent','remaining','tokens','bar','barPercent','both'] as const;
export const quotaFormats=['percent','remaining','bar','barPercent','barRemaining'] as const;
export const tokenFormats=['full','short','icon','minimal','total'] as const;
export type TokenFormat=typeof tokenFormats[number];
export interface NativeLayout {
 rows:string[][];
 visibility:Record<string,boolean>;
 colors:Record<string,string>;
 context:typeof formats[number];
 limits:typeof quotaFormats[number];
 last?:TokenFormat;
 session?:TokenFormat;
 barLength:number;
 separator:string;
}
export function validateLayout(value:unknown):asserts value is NativeLayout {
 const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
 const invalid=()=>{throw new Error('Invalid native status line layout');};
 if(!record(value))return invalid();
 const {rows,visibility,colors,context,limits,barLength,separator}=value;
 if(Object.keys(value).some(k=>!['rows','visibility','colors','context','limits','last','session','barLength','separator'].includes(k)))invalid();
 for(const mode of [value.last,value.session])if(mode!==undefined&&!tokenFormats.some(f=>f===mode))invalid();
 if(!Array.isArray(rows)||rows.length!==3||!rows.every(Array.isArray))return invalid();
 const fields=rows.flat();
 if(fields.length!==keys.size||new Set(fields).size!==keys.size||fields.some(key=>!keys.has(key)))invalid();
 if(!record(visibility)||Object.entries(visibility).some(([k,v])=>!keys.has(k)||typeof v!=='boolean'))invalid();
 if(!record(colors)||Object.entries(colors).some(([k,v])=>!keys.has(k)||typeof v!=='string'||!/^#[\da-f]{6}$/i.test(v)))invalid();
 if(!formats.some(f=>f===context)||!quotaFormats.some(f=>f===limits))invalid();
 if(typeof barLength!=='number'||!Number.isInteger(barLength)||barLength<2||barLength>20)invalid();
 if(typeof separator!=='string'||separator.length>4||/[\p{C}\p{Zl}\p{Zp}]/u.test(separator))invalid();
}
export function defaultLayout(config:Config):NativeLayout {
 const display=config.display as Record<string,unknown>;
 const layout=rows.map(row=>row.slice());
 const order=(config.projectLineOrder as string[]).filter(k=>projectFields.includes(k));
 if(order.length)layout[0]=['context','status','thread',...new Set([...order,...projectFields])];
 if(display.customLinePosition==='first'){layout[2].pop();layout[0].unshift('custom');}
 const compact=config.lineLayout==='compact'||Number(config.maxWidth)>0&&Number(config.maxWidth)<80;
 const graph=display.usageBarEnabled&&!display.usageCompact;
 const limits=display.usageValue==='remaining'?(graph?'barRemaining':'remaining'):(graph?'barPercent':'percent');
 const context=display.contextValue==='percent'?'barPercent':display.contextValue as NativeLayout['context'];
 return {rows:layout,visibility:{},colors:{},context,limits,last:'icon',session:'icon',barLength:compact?4:8,separator:compact?'·':'│'};
}

export function visibleFields(config:Config,items:string[]=[]):Record<string,boolean>{
 const d=config.display as Record<string,boolean>;
 const selected=(...names:string[])=>Array.isArray(items)&&names.some(name=>items.includes(name));
 const usage=d.showUsage&&(d.showFiveHourUsage||d.showSevenDayUsage);
 return {
  context:d.showContextBar||selected('context-used','context-remaining','used-tokens','context-window-size'),
  status:true,thread:true,model:d.showModel||selected('model','model-with-reasoning'),
  project:d.showProject||selected('current-dir','project-name'),git:(config.gitStatus as Record<string,boolean>).enabled,
  sessionName:d.showSessionName||selected('thread-name','thread-title'),permissions:selected('permissions'),
  provider:d.showProvider,version:d.showCodexVersion,limits:usage,reset:usage&&d.showResetLabel,
  last:d.showTokenBreakdown,progress:d.showProgress,tools:d.showTools,agents:d.showAgents,todos:d.showTodos,
  session:d.showSessionTokens,duration:d.showDuration,started:d.showSessionStartDate,response:d.showLastResponseAt,
  compactions:d.showCompactions,custom:!!d.customLine,...(config.nativeLayout as NativeLayout|undefined)?.visibility
 };
}
