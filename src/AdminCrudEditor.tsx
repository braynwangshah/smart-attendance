import { useEffect, useState } from "react";
import { ArrowLeft, Save } from "lucide-react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { supabase } from "./supabase";
import MapPicker from "./MapPicker";

type Row=Record<string,any>;
type Resource="lokasi"|"shift"|"hari-libur"|"perusahaan"|"kategori-pekerja";
const resources:Record<Resource,{table:string;title:string;back:string}>={
  lokasi:{table:"projects",title:"Lokasi",back:"/pengaturan?tab=projects"},
  shift:{table:"shifts",title:"Shift",back:"/pengaturan?tab=shifts"},
  "hari-libur":{table:"holidays",title:"Hari libur",back:"/pengaturan?tab=holidays"},
  perusahaan:{table:"company_settings",title:"Pengaturan perusahaan",back:"/pengaturan?tab=company"},
  "kategori-pekerja":{table:"worker_categories",title:"Kategori pekerja",back:"/pengaturan?tab=worker-categories"},
};
const defaults:Record<Resource,Row>={
  lokasi:{project_code:"",project_name:"",address:"",latitude:-5.1477,longitude:119.4327,radius_meters:150,timezone:"Asia/Makassar",status:"active"},
  shift:{shift_name:"",check_in_time:"08:00",check_out_time:"17:00",late_tolerance_minutes:10,is_active:true},
  "hari-libur":{holiday_date:new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Makassar",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date()),name:""},
  perusahaan:{company_name:"Perusahaan",timezone:"Asia/Makassar",late_tolerance_minutes:10},
  "kategori-pekerja":{name:"",description:"",is_active:true},
};

export default function AdminCrudEditor(){
  const {resource:rawResource,id}=useParams();const resource=rawResource as Resource;const config=resources[resource];const navigate=useNavigate();const location=useLocation();
  const returnTo=(location.state as {returnTo?:string}|null)?.returnTo||config?.back||"/pengaturan";
  const [row,setRow]=useState<Row>({});const [loading,setLoading]=useState(true);const [saving,setSaving]=useState(false);const [error,setError]=useState("");const [notice,setNotice]=useState("");const [mapOpen,setMapOpen]=useState(false);
  useEffect(()=>{let live=true;async function load(){if(!supabase||!config||!id){setError("Formulir ini tidak tersedia.");setLoading(false);return;}setLoading(true);let record:Row=id==="baru"?defaults[resource]:{};let loadError="";if(id!=="baru"){const {data,error:queryError}=await supabase.from(config.table).select("*").eq("id",id).maybeSingle();if(queryError||!data)loadError="Data tidak ditemukan atau tidak dapat dimuat.";else record=data;}if(live){setRow(record);setError(loadError);setLoading(false);}}void load();return()=>{live=false;};},[config,id,resource]);
  function set(key:string,value:unknown){setRow(current=>({...current,[key]:value}));}
  const value=(key:string,fallback="")=>row[key]==null?fallback:String(row[key]);const back=()=>navigate(returnTo);
  async function save(event:React.FormEvent<HTMLFormElement>){event.preventDefault();if(!supabase||!config||!id)return;setSaving(true);setError("");setNotice("");let values:Row;
    switch(resource){
      case "lokasi":values={project_code:value("project_code").trim(),project_name:value("project_name").trim(),address:value("address").trim(),latitude:Number(value("latitude")),longitude:Number(value("longitude")),radius_meters:Number(value("radius_meters")),timezone:value("timezone"),status:value("status")};break;
      case "shift":values={shift_name:value("shift_name").trim(),check_in_time:value("check_in_time"),check_out_time:value("check_out_time"),late_tolerance_minutes:Number(value("late_tolerance_minutes")),is_active:Boolean(row.is_active)};break;
      case "hari-libur":values={holiday_date:value("holiday_date"),name:value("name").trim()};break;
      case "perusahaan":values={company_name:value("company_name").trim(),timezone:value("timezone"),late_tolerance_minutes:Number(value("late_tolerance_minutes"))};break;
      case "kategori-pekerja":values={name:value("name").trim(),description:value("description").trim()||null,is_active:Boolean(row.is_active)};break;
      default:setSaving(false);return;
    }
    const result=id==="baru"?await supabase.from(config.table).insert(values):await supabase.from(config.table).update(values).eq("id",id);setSaving(false);if(result.error){setError("Perubahan belum tersimpan. Periksa isian dan coba lagi.");return;}setNotice("Perubahan berhasil disimpan.");window.setTimeout(back,450);
  }
  if(!config)return <section className="form-card"><h1>Formulir tidak ditemukan</h1><Link className="button secondary" to="/pengaturan">Kembali</Link></section>;
  if(loading)return <div className="loading-screen">Memuat formulir…</div>;
  if(error&&!Object.keys(row).length)return <section className="form-card"><h1>{error}</h1><button className="button secondary" onClick={back}>Kembali</button></section>;
  const field=(key:string,label:string,type="text",required=true,extra:Record<string,unknown>={})=><label key={key}>{label}<input type={type} value={value(key)} onChange={event=>set(key,event.target.value)} required={required} {...extra}/></label>;
  const isEditing=id!=="baru";const title=(isEditing?"Edit ":"Tambah ")+config.title.toLocaleLowerCase();
  return <><div className="page-title-row"><div><p className="eyebrow">ADMIN · FORMULIR</p><h1>{title}</h1><p className="muted">Lengkapi data lalu simpan perubahan.</p></div><button type="button" className="button secondary" onClick={back}><ArrowLeft size={17}/> Batal</button></div>
    {error&&<div className="notice error" role="alert">{error}</div>}{notice&&<div className="notice" role="status">{notice}</div>}
    <form className="form-card form-grid" onSubmit={event=>void save(event)}>
      {resource==="lokasi"&&<>{field("project_code","Kode lokasi")}{field("project_name","Nama lokasi")}{field("address","Alamat")}{field("latitude","Latitude","number",true,{step:"any",min:-90,max:90})}{field("longitude","Longitude","number",true,{step:"any",min:-180,max:180})}<button type="button" className="button secondary map-picker-button" onClick={()=>setMapOpen(true)}>Pilih titik dari peta</button>{field("radius_meters","Radius (meter)","number",true,{min:1})}<label>Status<select value={value("status")} onChange={event=>set("status",event.target.value)}><option value="active">Aktif</option><option value="inactive">Nonaktif</option><option value="completed">Selesai</option></select></label></>}
      {resource==="shift"&&<>{field("shift_name","Nama shift")}{field("check_in_time","Jam masuk","time")}{field("check_out_time","Jam pulang","time")}{field("late_tolerance_minutes","Toleransi terlambat (menit)","number",true,{min:0})}<label className="checkbox-label"><input type="checkbox" checked={Boolean(row.is_active)} onChange={event=>set("is_active",event.target.checked)}/>Shift aktif</label></>}
      {resource==="hari-libur"&&<>{field("name","Nama hari libur")}{field("holiday_date","Tanggal","date")}</>}
      {resource==="perusahaan"&&<>{field("company_name","Nama perusahaan")}<label>Zona waktu<select value={value("timezone","Asia/Makassar")} onChange={event=>set("timezone",event.target.value)}><option>Asia/Makassar</option><option>Asia/Jakarta</option><option>Asia/Jayapura</option></select></label>{field("late_tolerance_minutes","Toleransi terlambat (menit)","number",true,{min:0})}</>}
      {resource==="kategori-pekerja"&&<>{field("name","Nama jenis pekerja")}<label className="wide-label">Keterangan<textarea rows={4} value={value("description")} onChange={event=>set("description",event.target.value)} placeholder="Keterangan singkat (opsional)"/></label><label className="checkbox-label"><input type="checkbox" checked={Boolean(row.is_active)} onChange={event=>set("is_active",event.target.checked)}/>Kategori aktif dan tersedia saat absen</label></>}
      <div className="form-actions"><button type="button" className="button secondary" onClick={back}>Batal</button><button className="button primary" disabled={saving}>{saving?"Menyimpan…":<><Save size={17}/> Simpan perubahan</>}</button></div>
    </form>
    {resource==="lokasi"&&mapOpen&&<MapPicker latitude={Number(value("latitude"))} longitude={Number(value("longitude"))} onSelect={(latitude,longitude,place)=>setRow(current=>({...current,latitude:latitude.toFixed(6),longitude:longitude.toFixed(6),...(place?{project_name:place.name,address:place.address}:{})}))} onClose={()=>setMapOpen(false)}/>}
  </>;
}
