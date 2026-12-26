"use client";

import { useRef,useState } from "react";
import { Download,LogOut,Trash2,Upload } from "lucide-react";
import type { User } from "@/lib/types";
import { api } from "./api";

export type Prefs={theme:"day"|"night";h24:boolean;alerts:boolean;showDone:boolean};
type Props={user:User;prefs:Prefs;setPrefs:(p:Prefs)=>void;onLogout:()=>void;onChanged:()=>void;onDeleted:()=>void;notice:(text:string)=>void};
function Toggle({label,on,set}:{label:string;on:boolean;set:(v:boolean)=>void}){
  return <button role="switch" aria-checked={on} className="flex w-full items-center justify-between py-2.5 text-left font-semibold" onClick={()=>set(!on)}>{label}<span className={`relative h-6 w-11 rounded-full transition-colors ${on?"bg-signal":"bg-white/20"}`}><span className={`absolute top-0.5 size-5 rounded-full bg-white transition-all ${on?"left-[22px]":"left-0.5"}`}/></span></button>;
}
const head="mt-5 mb-1 text-xs font-bold uppercase tracking-widest text-slate-500";
export default function Settings({user,prefs,setPrefs,onLogout,onChanged,onDeleted,notice}:Props){
  const file=useRef<HTMLInputElement>(null),[danger,setDanger]=useState(false);
  const [permission,setPermission]=useState(()=>typeof Notification==="undefined"?"unsupported":Notification.permission);
  const exportData=async()=>{try{const data=await api("/api/account"),blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json"}),a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="pinfold-backup.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}catch(e){notice((e as Error).message);}};
  const importData=async(selected:File)=>{try{const result=await api<{imported:number}>("/api/account","POST",JSON.parse(await selected.text()));notice("Imported "+result.imported+" markers");onChanged();}catch(e){notice(e instanceof SyntaxError?"That file isn't valid JSON":(e as Error).message);}};
  return <div className="px-2 pb-4">
    <p className={head}>Storage</p><p className="font-semibold">This browser only</p><p className="mt-1 text-xs leading-relaxed text-slate-400">Your map is saved locally on this device. It is not uploaded or synchronised with other visitors.</p>
    <div className="mt-2 flex gap-2"><button className="btn flex-1 bg-white/10" onClick={onLogout}><LogOut size={16}/> Clear map and exit</button></div>
    <p className={head}>Map</p><Toggle label="Night map" on={prefs.theme==="night"} set={v=>setPrefs({...prefs,theme:v?"night":"day"})}/><Toggle label="24-hour time" on={prefs.h24} set={h24=>setPrefs({...prefs,h24})}/><Toggle label="Show completed" on={prefs.showDone} set={showDone=>setPrefs({...prefs,showDone})}/>
    <p className={head}>Notifications</p><Toggle label="Reminders" on={prefs.alerts} set={alerts=>setPrefs({...prefs,alerts})}/>
    {permission==="default"&&<button className="btn w-full bg-white/10" onClick={()=>Notification.requestPermission().then(setPermission).catch(()=>{})}>Allow system notifications</button>}
    <p className="mt-1 text-xs text-slate-400">{permission==="denied"?"System notifications are blocked in your browser. ":""}Reminders run while Pinfold is open. For alerts when it is closed, add a marker to your device calendar.</p>
    <p className={head}>Your data</p><p className="mb-2 text-xs leading-relaxed text-slate-400">Export a JSON backup before clearing browser data or changing devices. Import restores a backup into this browser.</p>
    <div className="flex gap-2"><button className="btn flex-1 bg-white/10" onClick={exportData}><Download size={16}/> Export</button><button className="btn flex-1 bg-white/10" onClick={()=>file.current?.click()}><Upload size={16}/> Import</button><input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={e=>{const x=e.target.files?.[0];if(x)importData(x);e.target.value="";}}/></div>
    {!danger?<button className="mt-3 flex items-center gap-2 text-sm font-semibold text-red-400" onClick={()=>setDanger(true)}><Trash2 size={15}/> Delete local data</button>:<div className="mt-3 space-y-2 rounded-lg border border-red-500/50 p-3"><p className="text-sm">This permanently erases this browser&apos;s Pinfold data. Export a backup first if you need to keep it.</p><div className="flex gap-2"><button type="button" className="btn flex-1 bg-white/10" onClick={()=>setDanger(false)}>Keep</button><button type="button" className="btn flex-1 bg-red-600" onClick={async()=>{try{await api("/api/account","DELETE");onDeleted();}catch(e){notice((e as Error).message);}}}>Erase data</button></div></div>}
    <p className="mt-4 truncate text-xs text-slate-500" aria-hidden="true">{user.isGuest?"Local browser profile":user.email}</p>
  </div>;
}
