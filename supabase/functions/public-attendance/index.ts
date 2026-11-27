import { bodyJson, HttpError, json, options, requirePost, serviceClient, sha256 } from "../_shared/http.ts";
import { haversineMeters, isLate, localParts, parsePhoto } from "../_shared/attendance.ts";

const normalizeName=(value:string)=>value.trim().replace(/\s+/g," ").toLocaleLowerCase("id-ID");
const minutes=(value:string)=>{const [h,m]=value.slice(0,5).split(":").map(Number);return h*60+m;};
async function projectForPoint(admin:any,latitude:number,longitude:number,accuracy:number){
  const {data:projects,error}=await admin.from("projects").select("id,project_name,address,latitude,longitude,radius_meters,timezone,status").eq("status","active");
  if(error)throw new HttpError(500,"Lokasi kerja belum bisa diperiksa. Coba lagi.");
  const allowance=Math.min(50,accuracy);const matches=(projects||[]).map((p:Record<string,any>)=>({...p,distance:haversineMeters(latitude,longitude,Number(p.latitude),Number(p.longitude))})).filter((p:Record<string,any>)=>p.distance<=Number(p.radius_meters)+allowance).sort((a:Record<string,any>,b:Record<string,any>)=>a.distance-b.distance);
  if(!matches.length)throw new HttpError(403,"Kamu belum berada di radius lokasi kerja. Aktifkan lokasi perangkat dan coba lagi di tempat kerja.");return matches[0];
}

Deno.serve(async(req)=>{
  const pre=options(req);if(pre)return pre;
  let uploadedPath:string|null=null;let storage:any=null;
  try{
    requirePost(req);const admin=serviceClient();const body=await bodyJson(req);
    const {data:settings}=await admin.from("company_settings").select("timezone").limit(1).maybeSingle();
    const defaultTimezone=String(settings?.timezone||"Asia/Makassar");
    if(body.action==="server_time")return json({now:new Date().toISOString(),timezone:defaultTimezone});

    const name=String(body.name||"").trim().replace(/\s+/g," ");
    if(name.length<2||name.length>80||name.includes("@"))throw new HttpError(400,"Masukkan nama yang benar (2–80 karakter), tanpa email.");
    const nameNormalized=normalizeName(name);const type=body.type;
    if(type!=="check_in"&&type!=="check_out")throw new HttpError(400,"Pilih absen masuk atau absen pulang.");
    const latitude=Number(body.latitude),longitude=Number(body.longitude),accuracy=Number(body.accuracy);
    if(!Number.isFinite(latitude)||Math.abs(latitude)>90||!Number.isFinite(longitude)||Math.abs(longitude)>180)throw new HttpError(400,"Lokasi tidak terbaca. Izinkan akses lokasi lalu coba lagi.");
    if(!Number.isFinite(accuracy)||accuracy<0)throw new HttpError(400,"Lokasi tidak terbaca. Ambil lokasi lagi lalu coba.");
    if(body.action==="photo_context"){
      let contextProject:Record<string,any>|null=null;
      if(type==="check_in")contextProject=await projectForPoint(admin,latitude,longitude,accuracy);
      else{
        const today=localParts(new Date(),defaultTimezone).workDate;const previous=new Date(`${today}T12:00:00Z`);previous.setUTCDate(previous.getUTCDate()-1);const previousDate=previous.toISOString().slice(0,10);
        const {data:open,error}=await admin.from("attendance").select("project_id").eq("employee_name_normalized",nameNormalized).is("employee_id",null).is("check_out_at",null).gte("work_date",previousDate).lte("work_date",today).order("work_date",{ascending:false}).limit(1).maybeSingle();
        if(error)throw new HttpError(500,"Lokasi kerja belum bisa diperiksa. Coba lagi.");if(!open)throw new HttpError(400,"Absen masuk untuk nama ini belum tercatat. Pilih Absen Masuk terlebih dahulu.");
        const {data,error:projectError}=await admin.from("projects").select("id,project_name,address,latitude,longitude,radius_meters,timezone,status").eq("id",open.project_id).maybeSingle();if(projectError||!data)throw new HttpError(500,"Lokasi absen masuk belum bisa diperiksa.");contextProject=data;
      }
      const distance=haversineMeters(latitude,longitude,Number(contextProject.latitude),Number(contextProject.longitude));if(distance>Number(contextProject.radius_meters)+Math.min(50,accuracy))throw new HttpError(403,"Kamu belum berada di radius lokasi kerja. Aktifkan lokasi perangkat dan coba lagi di tempat kerja.");
      return json({now:new Date().toISOString(),timezone:String(contextProject.timezone||defaultTimezone),project_name:contextProject.project_name,address:contextProject.address,latitude,longitude});
    }
    if(body.action!=="submit")throw new HttpError(400,"Permintaan absensi tidak dikenal.");
    const workerCategoryId=String(body.worker_category_id||"");
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(workerCategoryId))throw new HttpError(400,"Pilih jenis pekerja sebelum mengirim absensi.");
    const {data:workerCategory,error:categoryError}=await admin.from("worker_categories").select("id,name,is_active").eq("id",workerCategoryId).maybeSingle();
    if(categoryError)throw new HttpError(500,"Jenis pekerja belum bisa diperiksa. Coba lagi.");
    if(!workerCategory?.is_active)throw new HttpError(400,"Jenis pekerja ini sudah tidak aktif. Pilih kategori yang tersedia.");
    const photo=parsePhoto(body.photo);
    let project:Record<string,any>|null=null;let shift:Record<string,any>|null=null;let attendance:Record<string,any>|null=null;
    let workDate="",localTime="",timezone=defaultTimezone;

    if(type==="check_out"){
      const today=localParts(new Date(),defaultTimezone).workDate;
      const previous=new Date(`${today}T12:00:00Z`);previous.setUTCDate(previous.getUTCDate()-1);const previousDate=previous.toISOString().slice(0,10);
      const {data:open,error}=await admin.from("attendance").select("id,project_id,shift_id,work_date,check_in_at,check_out_at,status,worker_category_id,worker_category_name").eq("employee_name_normalized",nameNormalized).is("employee_id",null).is("check_out_at",null).gte("work_date",previousDate).lte("work_date",today).order("work_date",{ascending:false}).limit(1).maybeSingle();
      if(error)throw new HttpError(500,"Data absen masuk belum bisa diperiksa. Coba lagi.");
      if(!open)throw new HttpError(400,"Absen masuk untuk nama ini belum tercatat. Pilih Absen Masuk terlebih dahulu.");attendance=open;
      if(open.worker_category_id&&open.worker_category_id!==workerCategory.id||!open.worker_category_id&&open.worker_category_name&&normalizeName(open.worker_category_name)!==normalizeName(workerCategory.name))throw new HttpError(400,"Pilih jenis pekerja yang sama seperti saat absen masuk.");
      const [{data:p,error:projectError},{data:s,error:shiftError}]=await Promise.all([
        admin.from("projects").select("id,project_name,latitude,longitude,radius_meters,timezone,status").eq("id",open.project_id).maybeSingle(),
        admin.from("shifts").select("id,check_in_time,check_out_time,late_tolerance_minutes,is_active").eq("id",open.shift_id).maybeSingle(),
      ]);
      if(projectError||!p)throw new HttpError(500,"Lokasi absen masuk belum bisa diperiksa.");if(shiftError||!s)throw new HttpError(500,"Jadwal absen pulang belum bisa diperiksa.");project=p;shift=s;
      timezone=String(project.timezone||defaultTimezone);const parts=localParts(new Date(),timezone);workDate=String(open.work_date);localTime=parts.time;
      const nowMinutes=minutes(localTime),checkoutMinutes=minutes(String(shift.check_out_time)),checkinMinutes=minutes(String(shift.check_in_time));
      const overnight=checkoutMinutes<checkinMinutes;const canCheckOut=overnight?parts.workDate>workDate&&nowMinutes>=checkoutMinutes:parts.workDate===workDate&&nowMinutes>=checkoutMinutes;
      if(!canCheckOut)throw new HttpError(403,`Absen pulang baru bisa dilakukan mulai pukul ${String(shift.check_out_time).slice(0,5)} waktu setempat.`);
    }else{
      project=await projectForPoint(admin,latitude,longitude,accuracy);
      timezone=String(project.timezone||defaultTimezone);const parts=localParts(new Date(),timezone);workDate=parts.workDate;localTime=parts.time;
      const {data:shifts,error:shiftsError}=await admin.from("shifts").select("id,check_in_time,check_out_time,late_tolerance_minutes,is_active").eq("is_active",true);
      if(shiftsError)throw new HttpError(500,"Jadwal kerja belum bisa diperiksa. Coba lagi.");if(!shifts?.length)throw new HttpError(400,"Jadwal kerja belum disiapkan admin.");
      const nowMinutes=minutes(localTime);shift=shifts.map((s:Record<string,any>)=>({...s,startDistance:Math.min(Math.abs(nowMinutes-minutes(String(s.check_in_time))),1440-Math.abs(nowMinutes-minutes(String(s.check_in_time))))})).sort((a:Record<string,any>,b:Record<string,any>)=>a.startDistance-b.startDistance)[0];
    }

    const distance=haversineMeters(latitude,longitude,Number(project.latitude),Number(project.longitude));
    const allowedDistance=Number(project.radius_meters)+Math.min(50,accuracy);
    if(distance>allowedDistance)throw new HttpError(403,"Lokasi kamu di luar radius lokasi kerja yang tercatat saat absen masuk. Aktifkan GPS lalu coba lagi di lokasi tersebut.");
    storage=admin.storage.from("attendance-photos");const extension=photo.extension;uploadedPath=`${workDate.slice(0,4)}/${workDate.slice(5,7)}/public/${(await sha256(nameNormalized)).slice(0,24)}/${type}-${crypto.randomUUID()}.${extension}`;
    const imageBuffer=photo.bytes.buffer.slice(photo.bytes.byteOffset,photo.bytes.byteOffset+photo.bytes.byteLength) as ArrayBuffer;
    const {error:uploadError}=await storage.upload(uploadedPath,new Blob([imageBuffer],{type:photo.mime}),{contentType:photo.mime,upsert:false});
    if(uploadError)throw new HttpError(500,"Foto belum berhasil dikirim. Periksa koneksi lalu coba lagi.");
    const now=new Date();const timestamp=now.toISOString();let attendanceId="";let status="present";
    if(type==="check_in"){
      status=isLate(localTime,String(shift.check_in_time),Number(shift.late_tolerance_minutes)||0)?"late":"present";
      const {data:inserted,error}=await admin.from("attendance").insert({employee_id:null,employee_name:name,employee_name_normalized:nameNormalized,worker_category_id:workerCategory.id,worker_category_name:workerCategory.name,project_id:project.id,shift_id:shift.id,work_date:workDate,check_in_at:timestamp,check_in_photo_path:uploadedPath,status}).select("id").single();
      if(error||!inserted)throw new HttpError(error?.code==="23505"?409:500,error?.code==="23505"?"Absen masuk dengan nama ini sudah tercatat hari ini.":"Absen masuk belum tersimpan. Coba lagi.");attendanceId=inserted.id;
    }else{
      attendanceId=String(attendance!.id);status=String(attendance!.status||"present");
      const {data:updated,error}=await admin.from("attendance").update({check_out_at:timestamp,check_out_photo_path:uploadedPath,worker_category_id:attendance!.worker_category_id||workerCategory.id,worker_category_name:attendance!.worker_category_name||workerCategory.name}).eq("id",attendanceId).is("check_out_at",null).select("id").maybeSingle();
      if(error||!updated)throw new HttpError(409,"Absen pulang sudah tercatat. Muat ulang halaman untuk melihat status terbaru.");
    }
    const categorySnapshot=type==="check_out"?String(attendance!.worker_category_name||workerCategory.name):workerCategory.name;
    const {error:eventError}=await admin.from("attendance_events").insert({attendance_id:attendanceId,employee_id:null,employee_name:name,worker_category_name:categorySnapshot,event_type:type,occurred_at:timestamp,latitude,longitude,photo_path:uploadedPath,device_info:String(req.headers.get("user-agent")||"").slice(0,500)});
    if(eventError){if(type==="check_in")await admin.from("attendance").delete().eq("id",attendanceId);else await admin.from("attendance").update({check_out_at:null,check_out_photo_path:null}).eq("id",attendanceId).eq("check_out_at",timestamp);throw new HttpError(500,"Kehadiran belum tersimpan lengkap. Silakan kirim ulang.");}
    uploadedPath=null;return json({ok:true,type,work_date:workDate,recorded_at:timestamp,status});
  }catch(e){if(uploadedPath&&storage)try{await storage.remove([uploadedPath]);}catch{}return json({error:e instanceof HttpError?e.message:"Kehadiran belum tersimpan. Periksa koneksi lalu coba lagi."},e instanceof HttpError?e.status:500);}
});
