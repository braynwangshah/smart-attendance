import { authenticate, audit, bodyJson, HttpError, json, options, requireAdmin, requirePost, validUuid } from "../_shared/http.ts";

Deno.serve(async(req)=>{
  const pre=options(req);if(pre)return pre;
  try{
    requirePost(req);const {user,admin,profile}=await authenticate(req);requireAdmin(profile);
    const body=await bodyJson(req);const id=body.correction_id,decision=body.decision;
    if(!validUuid(id)||!(decision==="approved"||decision==="rejected"))throw new HttpError(400,"Data persetujuan tidak valid.");
    const {data:correction,error}=await admin.from("attendance_corrections").select("id,attendance_id,requested_by,corrected_check_in_at,corrected_check_out_at,reason,status").eq("id",id).maybeSingle();
    if(error||!correction)throw new HttpError(404,"Pengajuan koreksi tidak ditemukan.");if(correction.status!=="pending")throw new HttpError(409,"Pengajuan ini sudah ditinjau.");
    if(decision==="approved"){
      const {data:attendance,error:aError}=await admin.from("attendance").select("id,check_in_at,check_out_at").eq("id",correction.attendance_id).maybeSingle();
      if(aError||!attendance)throw new HttpError(404,"Catatan absensi terkait tidak ditemukan.");
      const inAt=correction.corrected_check_in_at||attendance.check_in_at;const outAt=correction.corrected_check_out_at||attendance.check_out_at;
      if(inAt&&outAt&&new Date(outAt)<=new Date(inAt))throw new HttpError(400,"Waktu pulang harus setelah waktu masuk.");
    }
    const reviewedAt=new Date().toISOString();const {data:claimed,error:claimError}=await admin.from("attendance_corrections").update({status:decision,reviewed_by:user.id,reviewed_at:reviewedAt}).eq("id",id).eq("status","pending").select("id").maybeSingle();
    if(claimError||!claimed)throw new HttpError(409,"Pengajuan ini sudah ditinjau admin lain.");
    if(decision==="approved"){
      const updates:Record<string,string>={};if(correction.corrected_check_in_at)updates.check_in_at=correction.corrected_check_in_at;if(correction.corrected_check_out_at)updates.check_out_at=correction.corrected_check_out_at;
      if(Object.keys(updates).length){const {error:updateError}=await admin.from("attendance").update(updates).eq("id",correction.attendance_id);if(updateError){await admin.from("attendance_corrections").update({status:"pending",reviewed_by:null,reviewed_at:null}).eq("id",id).eq("status","approved");throw new HttpError(500,"Koreksi absensi belum bisa diterapkan.");}}
    }
    const {error:notifyError}=await admin.from("notifications").insert({user_id:correction.requested_by,title:decision==="approved"?"Koreksi absensi disetujui":"Koreksi absensi ditolak",body:decision==="approved"?"Admin menyetujui dan menerapkan koreksi absensimu.":"Admin menolak pengajuan koreksi absensimu."});
    await audit(admin,user.id,"review_attendance_correction","attendance_corrections",id,{decision});
    return json({ok:true,notification_sent:!notifyError});
  }catch(e){return json({error:e instanceof HttpError?e.message:"Koreksi belum bisa ditinjau."},e instanceof HttpError?e.status:500);}
});
