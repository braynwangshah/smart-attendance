import { authenticate, bodyJson, HttpError, json, options, requirePost } from "../_shared/http.ts";
import { localParts, resolveQr } from "../_shared/attendance.ts";
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

Deno.serve(async(req)=>{const pre=options(req);if(pre)return pre;try{requirePost(req);const {user,admin,profile}=await authenticate(req);if(profile.role!=="employee")throw new HttpError(403,"QR hanya dapat digunakan oleh karyawan.");const body=await bodyJson(req);const token=String(body.qr_token||"");const qr=await verifyQrForEmployee(admin,token,user.id);return json({valid:true,project_id:qr.project_id});}catch(e){return json({error:e instanceof HttpError?e.message:"QR belum bisa diperiksa."},e instanceof HttpError?e.status:500);}});

async function verifyQrForEmployee(admin:SupabaseClient,token:string,userId:string){
  const {data:setting}=await admin.from("company_settings").select("timezone").limit(1).maybeSingle();const {workDate}=localParts(new Date(),setting?.timezone||"Asia/Jakarta");
  const session=await resolveQr(admin,token);
  const {data:assignment,error}=await admin.from("employee_assignments").select("id").eq("user_id",userId).eq("project_id",session.project_id).eq("status","active").lte("effective_from",workDate).or(`effective_until.is.null,effective_until.gte.${workDate}`).limit(1).maybeSingle();
  if(error||!assignment)throw new HttpError(403,"Kamu tidak memiliki penugasan aktif di lokasi QR ini.");return session;
}
