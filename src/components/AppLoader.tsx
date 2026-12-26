"use client";

import dynamic from "next/dynamic";

// The map needs browser APIs (WebGL, workers), so the app renders on the client only.
const App = dynamic(() => import("./App"), { ssr: false, loading: () => <div className="h-dvh w-full bg-[#e9e6df]" /> });

export default function AppLoader() {
  return <App />;
}
