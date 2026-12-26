"use client";

import { useState } from "react";
import { MapPinned } from "lucide-react";
import { isoDate } from "@/lib/time";
import type { User } from "@/lib/types";
import { api } from "./api";

export default function AuthDialog({ onDone }: { onDone: (user: User) => void }) {
  const [busy,setBusy]=useState(false),[error,setError]=useState("");
  const start=async(demo:boolean)=>{setBusy(true);setError("");try{const result=await api<{user:User}>("/api/auth","POST",{action:"guest",demo,today:isoDate(new Date()),hour:new Date().getHours()});onDone(result.user);}catch(reason){setError((reason as Error).message);}finally{setBusy(false);}};
  return (
    <div className="mobile-auth-backdrop absolute inset-0 z-50 grid place-items-center overflow-y-auto bg-ink/35 p-4" role="dialog" aria-modal="true" aria-label="Open Gamepoint">
      <div className="mobile-auth-card ui-panel-enter w-full max-w-sm overflow-hidden rounded-xl bg-ink text-white shadow-2xl">
        <div className="h-1 bg-signal"/><div className="p-6">
          <div className="flex items-center gap-3"><span className="grid size-12 place-items-center rounded-lg bg-signal text-ink"><MapPinned size={28}/></span><div><h1 className="font-display text-4xl font-bold uppercase leading-none">Gamepoint</h1><p className="text-sm text-slate-400">Your life, on the map.</p></div></div>
          <p className="mt-5 text-sm leading-relaxed text-slate-300">A personal map for meetings, appointments, tasks, events and notes. Your data stays in this browser.</p>
          <button className="btn-primary mt-6 w-full !py-3 !text-base" disabled={busy} onClick={()=>start(true)}>Explore the demo map</button>
          <button className="btn mt-2 w-full bg-white/10 hover:bg-white/20" disabled={busy} onClick={()=>start(false)}>Start with an empty map</button>
          {error&&<p className="mt-3 text-sm font-semibold text-red-400" role="alert">{error}</p>}
          <p className="mt-4 text-xs leading-relaxed text-slate-500">This public edition has no online accounts or cloud sync. Export a backup from Settings to move your map to another device.</p>
        </div>
      </div>
    </div>
  );
}
