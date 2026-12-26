import { addDays, isoDate, parseDate } from "@/lib/time";
import { COLORS } from "@/lib/templates";
import { FIELD_TYPES, type FieldDef, type FieldValues, type Marker, type MarkerInput, type Reminder, type Template, type User } from "@/lib/types";

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); this.name = "ApiError"; }
}
type LocalData = { markers: Marker[]; templates: Template[] };
const USER_KEY = "gamepoint.local-user";
const DATA_KEY = "gamepoint.local-data";

function migrateLegacyStorage() {
  for (const [oldKey, newKey] of [
    ["pinfold.local-user", USER_KEY],
    ["pinfold.local-data", DATA_KEY],
  ]) {
    const oldValue = localStorage.getItem(oldKey);
    if (oldValue !== null) {
      if (localStorage.getItem(newKey) === null) localStorage.setItem(newKey, oldValue);
      localStorage.removeItem(oldKey);
    }
  }
}
const uid = () => globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2);
const obj = (v: unknown): Record<string, unknown> => v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : {};
const readUser = (): User | null => { try { const raw = localStorage.getItem(USER_KEY); return raw ? JSON.parse(raw) as User : null; } catch { return null; } };
const readData = (): LocalData => {
  try {
    const v = JSON.parse(localStorage.getItem(DATA_KEY) ?? "{}") as Partial<LocalData>;
    return { markers: Array.isArray(v.markers) ? v.markers : [], templates: Array.isArray(v.templates) ? v.templates : [] };
  } catch { return { markers: [], templates: [] }; }
};
const writeData = (data: LocalData) => {
  try { localStorage.setItem(DATA_KEY, JSON.stringify(data)); }
  catch { throw new ApiError("Browser storage is full. Export a backup and remove some markers.", 507); }
};
function cleanMarker(raw: unknown): MarkerInput | null {
  const v = obj(raw), lat = Number(v.lat), lng = Number(v.lng);
  if (typeof v.lat !== "number" || typeof v.lng !== "number" || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  const reminders: Reminder[] = Array.isArray(v.reminders) ? v.reminders.slice(0, 6).flatMap((item): Reminder[] => {
    const r = obj(item); if (r.kind === "arrive" || r.kind === "leave") return [{ kind: r.kind }];
    const minutes = Number(r.minutes); return r.kind === "before" && minutes >= 0 && minutes <= 525600 ? [{ kind: "before", minutes }] : [];
  }) : [];
  return {
    templateKey: typeof v.templateKey === "string" ? v.templateKey.slice(0, 60) : "custom",
    data: obj(v.data) as unknown as FieldValues, lat, lng,
    placeName: typeof v.placeName === "string" ? v.placeName.slice(0, 200) : "",
    address: typeof v.address === "string" ? v.address.slice(0, 400) : "",
    date: typeof v.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v.date) ? v.date : "",
    time: typeof v.time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v.time) ? v.time : "",
    status: v.status === "completed" || v.status === "cancelled" ? v.status : "open",
    recurrence: ["daily","weekly","monthly","yearly"].includes(String(v.recurrence)) ? v.recurrence as MarkerInput["recurrence"] : "none",
    reminders,
  };
}
function cleanTemplate(raw: unknown, key: string): Template | null {
  const v = obj(raw), name = typeof v.name === "string" ? v.name.trim().slice(0,60) : "";
  if (!name) return null;
  const fields: FieldDef[] = Array.isArray(v.fields) ? v.fields.slice(0,30).flatMap((item,i): FieldDef[] => {
    const f = obj(item), label = typeof f.label === "string" ? f.label.trim().slice(0,60) : "";
    const type = FIELD_TYPES.find((t) => t === f.type); if (!label || !type) return [];
    const options = Array.isArray(f.options) ? f.options.filter((x): x is string => typeof x === "string").slice(0,30) : [];
    const roles = ["title","kind","person","building","room","department","subject"];
    const role = typeof f.role === "string" && roles.includes(f.role) ? f.role as FieldDef["role"] : undefined;
    return [{ key: typeof f.key === "string" ? f.key.slice(0,40) : "f"+i, label, type, ...(options.length ? {options} : {}), ...(role ? {role} : {}) }];
  }) : [];
  const color = typeof v.color === "string" && /^#[0-9a-f]{6}$/i.test(v.color) ? v.color : COLORS[0];
  return { key, name, icon: typeof v.icon === "string" ? v.icon : "star", color, fields, dateLabel: typeof v.dateLabel === "string" ? v.dateLabel : "Date", custom: true };
}
function seedDemo(today: string, hour: number): LocalData {
  const base = /^\d{4}-\d{2}-\d{2}$/.test(today) ? parseDate(today) : new Date(), day = (n: number) => isoDate(addDays(base,n));
  const examId = uid(), now = new Date().toISOString();
  const exam: Template = { key: examId, name: "University exam", icon: "school", color: "#e5484d", dateLabel: "Date", custom: true, fields: [
    {key:"title",label:"Subject",type:"text",role:"title"},{key:"prof",label:"Professor",type:"person",role:"person"},{key:"room",label:"Room",type:"text",role:"room"},{key:"prep",label:"Preparation",type:"longtext"},
  ]};
  const make = (templateKey: string,lat: number,lng: number,placeName: string,data: FieldValues,extra: Partial<MarkerInput> = {}): Marker => ({
    id:uid(),templateKey,data,lat,lng,placeName,address:"London",date:"",time:"",status:"open",recurrence:"none",reminders:[],createdAt:now,updatedAt:now,...extra,
  });
  return { templates:[exam], markers:[
    make("meeting",51.50495,-0.01955,"Company HQ",{people:"Mark",room:"A3"},{date:day(hour<17?0:1),time:"17:00",reminders:[{kind:"before",minutes:30}]}),
    make("appointment",51.5202,-0.1487,"Harley Street Clinic",{kind:"Dentist",who:"Dr. Okafor",instructions:"Bring insurance card."},{date:day(1),time:"09:30"}),
    make("task",51.5154,-0.1419,"Oxford Circus",{title:"Return headphones",priority:"High"},{date:day(2)}),
    make("event",51.5067,-0.1163,"Southbank Centre",{title:"Jazz night",participants:"Ana, Luis"},{date:day(4),time:"20:00"}),
    make("note",51.5136,-0.1365,"Soho",{title:"Best flat white",info:"Small counter by the window. Cash not needed."}),
    make(examId,51.5246,-0.134,"UCL Main Building",{title:"Statistics II",prof:"Prof. Lind",room:"G12",prep:"Chapters 4–7."},{date:day(9),time:"10:00"}),
    make("task",51.5101,-0.134,"Piccadilly",{title:"Pick up parcel"},{date:day(-1)}),
    make("custom",51.5055,-0.0754,"Tower Bridge",{kind:"Photo spot",title:"Sunrise shot",_icon:"camera",_color:"#2383c4"}),
  ]};
}
function placeOf(feature: {geometry?: {coordinates?: [number,number]};properties?: Record<string,string|undefined>}) {
  const p=feature.properties??{},street=[p.street,p.housenumber].filter(Boolean).join(" ");
  const name=p.name||street||p.district||p.city||p.country||"",address=[...new Set([street,p.district,p.city,p.state,p.country])].filter(x=>x&&x!==name).join(", ");
  const c=feature.geometry?.coordinates;return c?{name,address,lng:c[0],lat:c[1]}:null;
}
async function geocode(target: URL) {
  const q=target.searchParams,lat=Number(q.get("lat")),lng=Number(q.get("lng")),hasPoint=q.has("lat")&&Number.isFinite(lat)&&Number.isFinite(lng),term=(q.get("q")??"").trim().slice(0,200);
  if(!term&&!hasPoint)throw new ApiError("Missing search query",400);
  const url=new URL(term?"https://photon.komoot.io/api/":"https://photon.komoot.io/reverse");
  if(term){url.searchParams.set("q",term);url.searchParams.set("limit","6");}
  if(hasPoint){url.searchParams.set("lat",String(lat));url.searchParams.set("lon",String(lng));}
  url.searchParams.set("lang","en");
  try{const r=await fetch(url.toString(),{signal:AbortSignal.timeout(6000)});if(!r.ok)throw new ApiError("Place search is unavailable",502);const data=await r.json() as {features?:Array<{geometry?:{coordinates?:[number,number]};properties?:Record<string,string|undefined>}>};return {places:(data.features??[]).map(placeOf).filter((p):p is NonNullable<typeof p>=>!!p)};}
  catch(e){if(e instanceof ApiError)throw e;throw new ApiError("Place search is unavailable",502);}
}
export async function api<T=unknown>(url:string,method="GET",body?:unknown):Promise<T>{
  const verb=method.toUpperCase(),target=new URL(url,window.location.origin),path=target.pathname,payload=obj(body);
  if(path==="/api/auth"){
    if(verb==="GET")return {user:readUser()} as T;
    if(verb==="POST"){if(payload.action!=="guest")throw new ApiError("Online accounts are not available in this static edition.",501);const user:User={id:uid(),email:null,isGuest:true};localStorage.setItem(USER_KEY,JSON.stringify(user));writeData(payload.demo?seedDemo(String(payload.today??""),Number(payload.hour)||0):{markers:[],templates:[]});return {user} as T;}
    if(verb==="DELETE"){localStorage.removeItem(USER_KEY);localStorage.removeItem(DATA_KEY);localStorage.removeItem("gamepoint.cache");localStorage.removeItem("gamepoint.fired");localStorage.removeItem("pinfold.cache");localStorage.removeItem("pinfold.fired");return {ok:true} as T;}
  }
  if(path==="/api/data"&&verb==="GET")return readData() as T;
  if(path==="/api/geocode"&&verb==="GET")return await geocode(target) as T;
  if(path==="/api/markers"&&verb==="POST"){
    const input=cleanMarker(payload);if(!input)throw new ApiError("A valid map location is required",400);
    const data=readData(),id=typeof payload.id==="string"?payload.id:uid();if(data.markers.some(m=>m.id===id))throw new ApiError("Marker already exists",409);
    const now=new Date().toISOString(),marker:Marker={...input,id,createdAt:typeof payload.createdAt==="string"?payload.createdAt:now,updatedAt:now};writeData({...data,markers:[...data.markers,marker]});return {marker} as T;
  }
  if(path.startsWith("/api/markers/")&&path!=="/api/markers/bulk"){
    const id=decodeURIComponent(path.slice("/api/markers/".length)),data=readData(),current=data.markers.find(m=>m.id===id);if(!current)throw new ApiError("Marker not found",404);
    if(verb==="PATCH"){const input=cleanMarker({...current,...payload});if(!input)throw new ApiError("Invalid marker",400);const marker:Marker={...input,id,createdAt:current.createdAt,updatedAt:new Date().toISOString()};writeData({...data,markers:data.markers.map(m=>m.id===id?marker:m)});return {marker} as T;}
    if(verb==="DELETE"){writeData({...data,markers:data.markers.filter(m=>m.id!==id)});return {ok:true} as T;}
  }
  if(path==="/api/markers/bulk"&&verb==="POST"){
    const data=readData(),ids=Array.isArray(payload.ids)?payload.ids.filter((id):id is string=>typeof id==="string"):[];
    if(!ids.length)throw new ApiError("Nothing selected",400);
    if(payload.action==="delete")writeData({...data,markers:data.markers.filter(m=>!ids.includes(m.id))});
    else if(payload.action==="complete"){const now=new Date().toISOString();writeData({...data,markers:data.markers.map(m=>ids.includes(m.id)?{...m,status:"completed",updatedAt:now}:m)});}
    else throw new ApiError("Unknown bulk action",400);return {ok:true} as T;
  }
  if(path==="/api/templates"&&verb==="POST"){
    const data=readData(),key=typeof payload.key==="string"&&payload.key?payload.key:uid(),template=cleanTemplate(payload,key);if(!template)throw new ApiError("Give the template a name",400);
    const exists=data.templates.some(t=>t.key===key);writeData({...data,templates:exists?data.templates.map(t=>t.key===key?template:t):[...data.templates,template]});return {key} as T;
  }
  if(path==="/api/templates"&&verb==="DELETE"){
    const key=target.searchParams.get("key")??"",data=readData(),template=data.templates.find(t=>t.key===key);if(!template)throw new ApiError("Template not found",404);
    const titleField=template.fields.find(f=>f.role==="title"),valueText=(v:unknown)=>v===true?"Yes":typeof v==="string"?v:Array.isArray(v)?v.join(", "):"";
    const markers=data.markers.map(m=>{if(m.templateKey!==key)return m;const extra=template.fields.filter(f=>f!==titleField).map(f=>({label:f.label,value:valueText(m.data[f.key])})).filter(x=>x.value);return {...m,templateKey:"custom",data:{kind:template.name,title:titleField?valueText(m.data[titleField.key]):"",_icon:template.icon,_color:template.color,_extra:extra},updatedAt:new Date().toISOString()};});
    writeData({markers,templates:data.templates.filter(t=>t.key!==key)});return {ok:true} as T;
  }
  if(path==="/api/account"&&verb==="GET"){const data=readData();return {app:"gamepoint",version:1,exportedAt:new Date().toISOString(),...data} as T;}
  if(path==="/api/account"&&verb==="POST"){
    const source=obj(body);if(source.app!=="gamepoint"&&source.app!=="pinfold"||!Array.isArray(source.markers))throw new ApiError("Not a Gamepoint backup file",400);
    const data=readData(),keyMap=new Map<string,string>();
    const templates=(Array.isArray(source.templates)?source.templates:[]).slice(0,100).flatMap(raw=>{const oldKey=String(obj(raw).key??""),key=uid(),template=cleanTemplate(raw,key);if(!template)return [];keyMap.set(oldKey,key);return [template];});
    const now=new Date().toISOString(),markers=(source.markers as unknown[]).slice(0,2000).flatMap((raw):Marker[]=>{const input=cleanMarker(raw);return input?[{...input,templateKey:keyMap.get(input.templateKey)??input.templateKey,id:uid(),createdAt:now,updatedAt:now}]:[];});
    writeData({templates:[...data.templates,...templates],markers:[...data.markers,...markers]});return {imported:markers.length} as T;
  }
  if(path==="/api/account"&&verb==="DELETE"){localStorage.removeItem(USER_KEY);localStorage.removeItem(DATA_KEY);localStorage.removeItem("gamepoint.cache");localStorage.removeItem("gamepoint.fired");localStorage.removeItem("pinfold.cache");localStorage.removeItem("pinfold.fired");return {ok:true} as T;}
  throw new ApiError("This operation is not available in the static edition",404);
}
