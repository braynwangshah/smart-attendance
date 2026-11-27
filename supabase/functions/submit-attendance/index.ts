import { authenticate, bodyJson, HttpError, json, options, requirePost } from "../_shared/http.ts";
import { haversineMeters, isLate, localParts, parsePhoto, resolveQr } from "../_shared/attendance.ts";

Deno.serve(async(req)=>{const pre=options(req);if(pre)return pre;let uploadedPath:string|null=null;let storage:any=null;try{
  requirePost(req);const {user,profile,admin}=await authenticate(req);if(profile.role!=="employee")throw new HttpError(403,"Absen hanya dapat dikirim oleh akun karyawan.");
  const body=await bodyJson(req);const type=body.type; if(type!=="check_in"&&type!=="check_out")throw new HttpError(400,"Jenis absen tidak valid.");
  const latitude=Number(body.latitude),longitude=Number(body.longitude),accuracy=Number(body.accuracy);
  if(!Number.isFinite(latitude)||Math.abs(latitude)>90||!Number.isFinite(longitude)||Math.abs(longitude)>180)throw new HttpError(400,"Lokasi GPS tidak valid.");
  if(!Number.isFinite(accuracy)||accuracy<0)throw new HttpError(400,"Data akurasi GPS tidak valid. Ambil lokasi lagi lalu coba.");
  const {data:settings}=await admin.from("company_settings").select("timezone").limit(1).maybeSingle();const timezone=settings?.timezone||"Asia/Jakarta";const now=new Date();const {workDate,time}=localParts(now,timezone);const qrSession=await resolveQr(admin,String(body.qr_token||""),now);
  const {data:assignment,error:assignmentError}=await admin.from("employee_assignments").select("id, project_id, shift_id, effective_from, effective_until, status").eq("user_id",user.id).eq("project_id",qrSession.project_id).eq("status","active").lte("effective_from",workDate).or(`effective_until.is.null,effective_until.gte.${workDate}`).order("effective_from",{ascending:false}).limit(1).maybeSingle();
  if(assignmentError||!assignment)throw new HttpError(403,"Penugasan aktif untuk hari ini tidak ditemukan. Hubungi admin.");
  const [{data:project,error:projectError},{data:shift,error:shiftError}]=await Promise.all([admin.from("projects").select("id, project_name, latitude, longitude, radius_meters, status").eq("id",assignment.project_id).maybeSingle(),admin.from("shifts").select("id, check_in_time, check_out_time, late_tolerance_minutes, is_active").eq("id",assignment.shift_id).maybeSingle()]);
  if(projectError||!project||project.status!=="active")throw new HttpError(403,"Lokasi penugasan tidak aktif. Hubungi admin.");if(shiftError||!shift||!shift.is_active)throw new HttpError(403,"Shift tidak aktif. Hubungi admin.");
  const [{data:holiday},{data:leave}]=await Promise.all([admin.from("holidays").select("id,name").eq("holiday_date",workDate).maybeSingle(),admin.from("leave_requests").select("id").eq("employee_id",user.id).eq("status","approved").lte("start_date",workDate).gte("end_date",workDate).limit(1).maybeSingle()]);
  if(holiday)throw new HttpError(403,`Hari ini libur${holiday.name?`: ${holiday.name}`:""}. Kehadiran tidak perlu dicatat.`);if(leave)throw new HttpError(403,"Pengajuan izinmu sudah disetujui untuk hari ini.");
  if(qrSession.project_id!==project.id)throw new HttpError(400,"Kode QR ini bukan untuk lokasi penugasanmu.");
  const distance=haversineMeters(latitude,longitude,Number(project.latitude),Number(project.longitude));
  // Phone GPS is an estimate, not an exact point. Let its uncertainty overlap
  // the configured geofence, capped at 50 m so a very poor fix cannot expand it indefinitely.
  const gpsAllowance=Math.min(50,Math.max(0,accuracy));
  const allowedDistance=Number(project.radius_meters)+gpsAllowance;
  if(distance>allowedDistance)throw new HttpError(403,`Titik GPS terukur sekitar ${Math.round(distance)} m dari lokasi, sedangkan batasnya ${Math.round(allowedDistance)} m. Coba ambil lokasi lagi atau pastikan lokasi kerja yang dipilih admin sudah benar.`);
  const photo=parsePhoto(body.photo);
  const {data:existing,error:attendanceReadError}=await admin.from("attendance").select("id, check_in_at, check_out_at, status").eq("employee_id",user.id).eq("work_date",workDate).maybeSingle();if(attendanceReadError)throw new HttpError(500,"Data kehadiran belum bisa diperiksa.");
  if(type==="check_in"&&existing?.check_in_at)throw new HttpError(409,"Absen masuk hari ini sudah tercatat.");if(type==="check_out"&&!existing?.check_in_at)throw new HttpError(409,"Absen masuk belum tercatat. Catat absen masuk terlebih dahulu.");if(type==="check_out"&&existing?.check_out_at)throw new HttpError(409,"Absen pulang hari ini sudah tercatat.");
  const timestamp=now.toISOString();const [year,month]=workDate.split("-");const suffix=type==="check_in"?"check-in":"check-out";uploadedPath=`${year}/${month}/${user.id}/${suffix}.${photo.extension}`;storage=admin.storage.from("attendance-photos");const imageBuffer=photo.bytes.buffer.slice(photo.bytes.byteOffset,photo.bytes.byteOffset+photo.bytes.byteLength) as ArrayBuffer;const {error:uploadError}=await storage.upload(uploadedPath,new Blob([imageBuffer],{type:photo.mime}),{contentType:photo.mime,upsert:false});if(uploadError)throw new HttpError(500,"Foto belum berhasil diunggah. Periksa koneksi lalu coba lagi.");
  let attendanceId=existing?.id as string|undefined;let created=false;let previousStatus=existing?.status;
  const late=type==="check_in"&&isLate(time,String(shift.check_in_time),Number(shift.late_tolerance_minutes)||0);
  if(type==="check_in"){
    const {data:inserted,error}=await admin.from("attendance").insert({employee_id:user.id,project_id:project.id,shift_id:shift.id,work_date:workDate,check_in_at:timestamp,check_in_photo_path:uploadedPath,status:late?"late":"present"}).select("id").single();if(error||!inserted)throw new HttpError(409,"Absen masuk belum tersimpan. Muat ulang halaman dan periksa status hari ini.");attendanceId=inserted.id;created=true;
  }else{
    const checkIn=new Date(existing!.check_in_at).getTime();if(now.getTime()<=checkIn)throw new HttpError(409,"Waktu absen pulang harus setelah absen masuk.");const {data:updated,error}=await admin.from("attendance").update({check_out_at:timestamp,check_out_photo_path:uploadedPath}).eq("id",existing!.id).is("check_out_at",null).select("id").maybeSingle();if(error||!updated)throw new HttpError(409,"Absen pulang hari ini sudah tercatat. Muat ulang halaman untuk melihat status terbaru.");
  }
  const {error:eventError}=await admin.from("attendance_events").insert({attendance_id:attendanceId,employee_id:user.id,event_type:type,occurred_at:timestamp,latitude,longitude,photo_path:uploadedPath,device_info:String(req.headers.get("user-agent")||"").slice(0,500)});
  if(eventError){if(type==="check_in"&&created)await admin.from("attendance").delete().eq("id",attendanceId);if(type==="check_out")await admin.from("attendance").update({check_out_at:null,check_out_photo_path:null,status:previousStatus}).eq("id",attendanceId).eq("check_out_at",timestamp);throw new HttpError(500,"Kehadiran belum tersimpan lengkap. Silakan kirim ulang.");}
  uploadedPath=null;return json({ok:true,work_date:workDate,type,status:type==="check_in"?(late?"late":"present"):previousStatus||"present",recorded_at:timestamp});
}catch(e){if(uploadedPath&&storage)try{await storage.remove([uploadedPath]);}catch{}return json({error:e instanceof HttpError?e.message:"Kehadiran belum tersimpan. Periksa koneksi lalu coba lagi."},e instanceof HttpError?e.status:500);}});
