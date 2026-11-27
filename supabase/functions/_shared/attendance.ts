import { HttpError } from "./http.ts";
export function localParts(date:Date,timezone:string){const parts=new Intl.DateTimeFormat("en-CA",{timeZone:timezone,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"}).formatToParts(date);const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));return {workDate:`${p.year}-${p.month}-${p.day}`,time:`${p.hour}:${p.minute}:${p.second}`};}
export function haversineMeters(lat1:number,lon1:number,lat2:number,lon2:number){const rad=(n:number)=>n*Math.PI/180;const dLat=rad(lat2-lat1),dLon=rad(lon2-lon1);const a=Math.sin(dLat/2)**2+Math.cos(rad(lat1))*Math.cos(rad(lat2))*Math.sin(dLon/2)**2;return 6371000*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a));}
export function isLate(actualTime:string,shiftTime:string,tolerance:number){const mins=(s:string)=>{const [h,m]=s.split(":").map(Number);return h*60+m;};return mins(actualTime)>mins(shiftTime)+tolerance;}
export async function resolveQr(admin:any,token:string,now=new Date()){
  if(!token||token.length>512)throw new HttpError(400,"Kode QR tidak valid.");
  const {sha256}=await import("./http.ts");const hash=await sha256(token);
  const {data,error}=await admin.from("qr_sessions").select("id, project_id, expires_at").eq("token_hash",hash).maybeSingle();
  if(error)throw new HttpError(500,"Kode QR belum bisa diperiksa.");
  if(!data||!data.project_id||new Date(data.expires_at)<=now)throw new HttpError(400,"Kode QR salah atau sudah kedaluwarsa. Minta admin menampilkan kode baru.");
  return data;
}
export async function verifyQr(admin:any,token:string,projectId:string,now=new Date()){const data=await resolveQr(admin,token,now);if(data.project_id!==projectId)throw new HttpError(400,"Kode QR ini bukan untuk lokasi penugasanmu.");return data;}
export function parsePhoto(input:unknown):{bytes:Uint8Array;mime:string;extension:string}{
  if(!input||typeof input!=="object")throw new HttpError(400,"Foto selfie wajib disertakan.");
  const v=input as Record<string,unknown>;const mime=String(v.mime_type||v.type||"").toLowerCase();const base64=String(v.base64||"");
  const map:Record<string,string>={"image/jpeg":"jpg","image/png":"png","image/webp":"webp"};if(!map[mime])throw new HttpError(400,"Format foto harus JPEG, PNG, atau WebP.");
  const raw=base64.replace(/^data:[^,]+,/,"");if(!raw||raw.length>7_000_000)throw new HttpError(400,"Ukuran foto terlalu besar. Ambil ulang foto dengan ukuran lebih kecil.");
  let binary:string;try{binary=atob(raw);}catch{throw new HttpError(400,"Data foto tidak terbaca.");}
  if(binary.length>5*1024*1024)throw new HttpError(413,"Foto maksimal 5 MB.");
  const bytes=Uint8Array.from(binary,c=>c.charCodeAt(0));
  const isJpeg=mime==="image/jpeg"&&bytes[0]===0xff&&bytes[1]===0xd8;
  const isPng=mime==="image/png"&&bytes[0]===0x89&&String.fromCharCode(...bytes.slice(1,4))==="PNG";
  const isWebp=mime==="image/webp"&&String.fromCharCode(...bytes.slice(0,4))==="RIFF"&&String.fromCharCode(...bytes.slice(8,12))==="WEBP";
  if(!isJpeg&&!isPng&&!isWebp)throw new HttpError(400,"Isi foto tidak sesuai dengan format filenya.");
  return {bytes,mime,extension:map[mime]};
}
