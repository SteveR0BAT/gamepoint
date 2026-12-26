"use client";

import { useRef,useState } from "react";
import { ClipboardPaste,Copy,Crown,Download,Lock,LogOut,Palette,Trash2,Upload } from "lucide-react";
import { DEFAULT_CUSTOM_THEME, getThemeColors, THEME_PRESETS, type ThemeColors, type ThemeId } from "@/lib/themes";
import type { User } from "@/lib/types";
import { api } from "./api";

export type Prefs={theme:"day"|"night";palette:ThemeId;customColors:ThemeColors;gamepointPlus:boolean;h24:boolean;alerts:boolean;showDone:boolean};
type Props={user:User;prefs:Prefs;setPrefs:(p:Prefs)=>void;onLogout:()=>void;onChanged:()=>void;onDeleted:()=>void;notice:(text:string)=>void};

function Toggle({label,on,set}:{label:string;on:boolean;set:(v:boolean)=>void}){
  return <button role="switch" aria-checked={on} className="flex w-full items-center justify-between py-2.5 text-left font-semibold" onClick={()=>set(!on)}>{label}<span className={`relative h-6 w-11 rounded-full transition-colors ${on?"bg-signal":"bg-white/20"}`}><span className={`absolute top-0.5 size-5 rounded-full bg-white transition-all ${on?"left-[22px]":"left-0.5"}`}/></span></button>;
}

const head="mt-5 mb-1 text-xs font-bold uppercase tracking-widest text-slate-500";

function toBase64Url(bytes:Uint8Array){
  let binary="";
  for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));
  return btoa(binary).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
}
function fromBase64Url(value:string){
  const base64=value.replace(/-/g,"+").replace(/_/g,"/"),padded=base64+"=".repeat((4-base64.length%4)%4),binary=atob(padded),bytes=new Uint8Array(binary.length);
  for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
  return bytes;
}
function compactBackup(data:unknown){
  const backup=data as {templates?:Array<Record<string,unknown>>;markers?:Array<Record<string,unknown>>};
  const templates=(Array.isArray(backup.templates)?backup.templates:[]).map(t=>[
    t.key??"",t.name??"",t.icon??"",t.color??"",
    (Array.isArray(t.fields)?t.fields:[]).map(raw=>{
      const f=raw as Record<string,unknown>;
      return [f.key??"",f.label??"",f.type??"",f.options??null,f.role??null];
    }),
    t.dateLabel??"Date",
  ]);
  const markers=(Array.isArray(backup.markers)?backup.markers:[]).map(m=>[
    m.templateKey??"custom",m.data??{},m.lat??0,m.lng??0,m.placeName??"",m.address??"",
    m.date??"",m.time??"",m.status??"open",m.recurrence??"none",m.reminders??[],
  ]);
  return JSON.stringify([templates,markers]);
}
async function makeTransferCode(data:unknown){
  const json=compactBackup(data);
  if(typeof CompressionStream!=="undefined"){
    const stream=new Blob([json]).stream().pipeThrough(new CompressionStream("gzip"));
    const compressed=new Uint8Array(await new Response(stream).arrayBuffer());
    return "GP1G:"+toBase64Url(compressed);
  }
  return "GP1J:"+toBase64Url(new TextEncoder().encode(json));
}
async function readTransferCode(value:string){
  const code=value.trim().replace(/\s+/g,"");
  let json:string;
  if(code.startsWith("GP1G:") || code.startsWith("PF1G:")){
    if(typeof DecompressionStream==="undefined")throw new Error("This browser cannot read compressed transfer codes. Use the JSON import instead.");
    const bytes=fromBase64Url(code.slice(5));
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
    json=await new Response(stream).text();
  }else if(code.startsWith("GP1J:") || code.startsWith("PF1J:")){
    json=new TextDecoder().decode(fromBase64Url(code.slice(5)));
  }else{
    throw new Error("That is not a Gamepoint transfer code.");
  }
  const compact=JSON.parse(json) as unknown;
  if(!Array.isArray(compact)||compact.length!==2||!Array.isArray(compact[0])||!Array.isArray(compact[1]))throw new Error("The transfer code contents are not valid.");
  const templates=compact[0].flatMap((raw:unknown)=>{
    if(!Array.isArray(raw))return [];
    const [key,name,icon,color,fields,dateLabel]=raw;
    return [{key,name,icon,color,dateLabel,fields:Array.isArray(fields)?fields.flatMap((field:unknown)=>{
      if(!Array.isArray(field))return [];
      const [fieldKey,label,type,options,role]=field;
      return [{key:fieldKey,label,type,...(Array.isArray(options)?{options}:{}),...(typeof role==="string"?{role}:{})}];
    }):[]}];
  });
  const markers=compact[1].flatMap((raw:unknown)=>{
    if(!Array.isArray(raw))return [];
    const [templateKey,data,lat,lng,placeName,address,date,time,status,recurrence,reminders]=raw;
    return [{templateKey,data,lat,lng,placeName,address,date,time,status,recurrence,reminders}];
  });
  return {app:"gamepoint",version:1,templates,markers};
}

export default function Settings({user,prefs,setPrefs,onLogout,onChanged,onDeleted,notice}:Props){
  const file=useRef<HTMLInputElement>(null),[danger,setDanger]=useState(false),[transferCode,setTransferCode]=useState(""),[transferBusy,setTransferBusy]=useState(false);\n  const [redeemOpen,setRedeemOpen]=useState(false),[redeemCode,setRedeemCode]=useState(""),[plusError,setPlusError]=useState("");
  const [permission,setPermission]=useState(()=>typeof Notification==="undefined"?"unsupported":Notification.permission);
  const exportData=async()=>{try{const data=await api("/api/account"),blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json"}),a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="gamepoint-backup.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}catch(e){notice((e as Error).message);}};
  const importData=async(selected:File)=>{try{const result=await api<{imported:number}>("/api/account","POST",JSON.parse(await selected.text()));notice("Imported "+result.imported+" markers");onChanged();}catch(e){notice(e instanceof SyntaxError?"That file isn't valid JSON":(e as Error).message);}};
  const copyTransfer=async()=>{
    setTransferBusy(true);
    try{
      const data=await api("/api/account"),code=await makeTransferCode(data);
      setTransferCode(code);
      try{await navigator.clipboard.writeText(code);notice("Compact transfer code copied");}
      catch{notice("Code generated. Copy it from the text box below.");}
    }catch(e){notice((e as Error).message);}
    finally{setTransferBusy(false);}
  };
  const updateCustomColor=(key:keyof ThemeColors,value:string)=>setPrefs({...prefs,palette:"custom",customColors:{...DEFAULT_CUSTOM_THEME,...prefs.customColors,[key]:value}});
  const enterRedeemCode=(value:string)=>{
    setRedeemCode(value);
    if(value==="Steve"){
      setPrefs({...prefs,gamepointPlus:true});
      setRedeemCode("");setRedeemOpen(false);setPlusError("");
      notice("Gamepoint+ successfully redeemed");
    }
  };
  const importTransfer=async()=>{
    if(!transferCode.trim()){notice("Paste a transfer code first");return;}
    setTransferBusy(true);
    try{
      const backup=await readTransferCode(transferCode),result=await api<{imported:number}>("/api/account","POST",backup);
      notice("Imported "+result.imported+" markers");onChanged();
    }catch(e){notice(e instanceof SyntaxError?"The transfer code is damaged or incomplete":(e as Error).message);}
    finally{setTransferBusy(false);}
  };
  return <div className="px-2 pb-4">
    <p className={head}>Storage</p><p className="font-semibold">This browser only</p><p className="mt-1 text-xs leading-relaxed text-slate-400">Your map is saved locally on this device. It is not uploaded or synchronised with other visitors.</p>
    <div className="mt-3">
      <div className="mb-2 flex items-center gap-2"><Palette size={15} className="text-slate-400"/><p className="text-xs font-bold uppercase tracking-widest text-slate-500">Themes</p></div>
      <div className="grid grid-cols-2 gap-2">
        {THEME_PRESETS.map(option=><button key={option.id} type="button" aria-pressed={prefs.palette===option.id} onClick={()=>setPrefs({...prefs,palette:option.id})} className={`rounded-lg border p-2 text-left transition-colors ${prefs.palette===option.id?"bg-white/10":"border-white/10 hover:bg-white/5"}`} style={{borderColor:prefs.palette===option.id?option.colors.accent:undefined}}>
          <span className="mb-2 flex gap-1">{[option.colors.accent,option.colors.secondary,option.colors.tertiary,option.colors.quaternary,option.colors.background].map((color,i)=><span key={i} className="size-4 rounded-full border border-black/10" style={{backgroundColor:color}}/>)}</span>
          <span className="block text-sm font-bold">{option.name==="Default"?"Default (Default)":option.name}</span>
          <span className="mt-0.5 block text-[10px] leading-snug text-slate-400">{option.description}</span>
        </button>)}
        <button type="button" disabled={!prefs.gamepointPlus} aria-pressed={prefs.palette==="custom"} onClick={()=>setPrefs({...prefs,palette:"custom"})} className={`rounded-lg border p-2 text-left transition-colors ${prefs.palette==="custom"?"bg-white/10":"border-white/10"} ${prefs.gamepointPlus?"hover:bg-white/5":"cursor-not-allowed opacity-45"}`} style={{borderColor:prefs.palette==="custom"?prefs.customColors.accent:undefined}}>
          <span className="mb-2 flex gap-1">{[...Object.values(prefs.customColors??DEFAULT_CUSTOM_THEME)].slice(0,5).map((color,i)=><span key={i} className="size-4 rounded-full border border-black/10" style={{backgroundColor:color}}/>)}</span>
          <span className="flex items-center gap-1 text-sm font-bold">Custom {!prefs.gamepointPlus&&<Lock size={12}/>}</span>
          <span className="mt-0.5 block text-[10px] leading-snug text-slate-400">{prefs.gamepointPlus?"Build your own palette.":"Exclusive to Gamepoint+."}</span>
        </button>
      </div>
      <Toggle label="Dark mode" on={prefs.theme==="night"} set={v=>setPrefs({...prefs,theme:v?"night":"day"})}/>
      {prefs.gamepointPlus&&<div className="mt-2 rounded-lg border border-white/10 bg-black/10 p-3">
        <p className="mb-2 text-xs font-bold uppercase tracking-widest text-slate-400">Custom theme editor</p>
        <div className="grid grid-cols-2 gap-x-3 gap-y-2">
          {([{key:"accent",label:"Accent"},{key:"secondary",label:"Secondary"},{key:"tertiary",label:"Tertiary"},{key:"quaternary",label:"Quaternary"},{key:"background",label:"Map background"},{key:"water",label:"Water"}] as {key:keyof ThemeColors;label:string}[]).map(item=><label key={item.key} className="flex items-center justify-between gap-2 text-xs text-slate-300">{item.label}<input type="color" value={(prefs.customColors??DEFAULT_CUSTOM_THEME)[item.key]} onChange={e=>updateCustomColor(item.key,e.target.value)} className="h-7 w-10 cursor-pointer rounded border-0 bg-transparent p-0"/></label>)}
        </div>
      </div>}
    </div>
    <div className="mt-4 rounded-xl border border-amber-300/20 bg-amber-300/[0.04] p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2"><Crown size={17} className="text-amber-300"/><span className="font-display text-xl font-bold uppercase">Gamepoint+</span></div>
        <span className="text-sm font-bold text-amber-200">$2.99 <span className="text-[10px] font-medium text-slate-400">/ month</span></span>
      </div>
      <p className="mt-1 text-xs leading-relaxed text-slate-400">Unlock custom themes and build a palette that is yours.</p>
      {prefs.gamepointPlus?<p className="mt-3 rounded-md bg-emerald-500/10 px-2 py-1.5 text-xs font-semibold text-emerald-300">Gamepoint+ is active on this browser.</p>:<button type="button" className="btn mt-3 w-full bg-amber-300 text-[#211a0b] hover:bg-amber-200" onClick={()=>setPlusError("Purchases are not available yet. No payment has been taken.")}>Buy Gamepoint+ · $2.99/month</button>}
      {plusError&&<p role="alert" className="mt-2 rounded-md bg-red-500/10 px-2 py-1.5 text-xs font-semibold text-red-300">{plusError}</p>}
      {!prefs.gamepointPlus&&<div className="mt-2 text-right">
        <button type="button" onClick={()=>{setRedeemOpen(v=>!v);setPlusError("");}} className="text-[10px] font-semibold text-slate-500 opacity-25 transition-opacity hover:opacity-100">Redeem</button>
      </div>}
      {redeemOpen&&!prefs.gamepointPlus&&<input value={redeemCode} onChange={e=>enterRedeemCode(e.target.value)} placeholder="Enter code" autoComplete="off" spellCheck={false} aria-label="Gamepoint+ redemption code" className="mt-1 w-full rounded-md border border-white/10 bg-black/20 px-3 py-2 text-sm text-white outline-none focus:border-amber-300"/>}
      <p className="mt-2 text-[10px] leading-relaxed text-slate-500">Purchases are not active yet. Redemption currently activates this browser only.</p>
    </div>
    <div className="mt-2 flex gap-2"><button className="btn flex-1 bg-white/10" onClick={onLogout}><LogOut size={16}/> Clear map and exit</button></div>
    <p className={head}>Map</p><Toggle label="24-hour time" on={prefs.h24} set={h24=>setPrefs({...prefs,h24})}/><Toggle label="Show completed" on={prefs.showDone} set={showDone=>setPrefs({...prefs,showDone})}/>
    <p className={head}>Notifications</p><Toggle label="Reminders" on={prefs.alerts} set={alerts=>setPrefs({...prefs,alerts})}/>
    {permission==="default"&&<button className="btn w-full bg-white/10" onClick={()=>Notification.requestPermission().then(setPermission).catch(()=>{})}>Allow system notifications</button>}
    <p className="mt-1 text-xs text-slate-400">{permission==="denied"?"System notifications are blocked in your browser. ":""}Reminders run while Gamepoint is open. For alerts when it is closed, add a marker to your device calendar.</p>
    <p className={head}>Your data</p><p className="mb-2 text-xs leading-relaxed text-slate-400">Export a JSON backup before clearing browser data or changing devices. Import restores a backup into this browser.</p>
    <div className="flex gap-2"><button className="btn flex-1 bg-white/10" onClick={exportData}><Download size={16}/> Export</button><button className="btn flex-1 bg-white/10" onClick={()=>file.current?.click()}><Upload size={16}/> Import</button><input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={e=>{const x=e.target.files?.[0];if(x)importData(x);e.target.value="";}}/></div>
    <div className="mt-3 border-t border-white/10 pt-3">
      <p className="text-xs font-bold uppercase tracking-widest text-slate-500">Quick transfer</p>
      <p className="mt-1 text-xs leading-relaxed text-slate-400">Create a compact code containing your markers and custom templates. Copy it anywhere, then paste it on the other device.</p>
      <textarea value={transferCode} onChange={e=>setTransferCode(e.target.value)} rows={3} spellCheck={false} autoCapitalize="off" autoCorrect="off" aria-label="Gamepoint transfer code" placeholder="Your transfer code appears here — or paste one here…" className="mt-2 min-h-20 w-full resize-y rounded-lg border border-white/10 bg-black/20 p-2 font-mono text-xs leading-relaxed text-slate-200 placeholder:text-slate-500"/>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button className="btn justify-center bg-signal text-ink" onClick={copyTransfer} disabled={transferBusy}><Copy size={15}/> Copy code</button>
        <button className="btn justify-center bg-white/10" onClick={importTransfer} disabled={transferBusy}><ClipboardPaste size={15}/> Import code</button>
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-slate-500">Transfer codes are compressed, not encrypted. Anyone who has one can read your saved places and notes.</p>
    </div>
    {!danger?<button className="mt-3 flex items-center gap-2 text-sm font-semibold text-red-400" onClick={()=>setDanger(true)}><Trash2 size={15}/> Delete local data</button>:<div className="mt-3 space-y-2 rounded-lg border border-red-500/50 p-3"><p className="text-sm">This permanently erases this browser&apos;s Gamepoint data. Export a backup first if you need to keep it.</p><div className="flex gap-2"><button type="button" className="btn flex-1 bg-white/10" onClick={()=>setDanger(false)}>Keep</button><button type="button" className="btn flex-1 bg-red-600" onClick={async()=>{try{await api("/api/account","DELETE");onDeleted();}catch(e){notice((e as Error).message);}}}>Erase data</button></div></div>}
    <p className="mt-4 truncate text-xs text-slate-500" aria-hidden="true">{user.isGuest?"Local browser profile":user.email}</p>
  </div>;
}
