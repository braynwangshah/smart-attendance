import { createClient, type SupabaseClient, type User } from "npm:@supabase/supabase-js@2";

export const corsHeaders={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
export class HttpError extends Error { constructor(public status:number,message:string){super(message);} }
export function json(body:unknown,status=200){return new Response(JSON.stringify(body),{status,headers:{...corsHeaders,"Content-Type":"application/json"}});}
export function options(req:Request){return req.method==="OPTIONS"?new Response("ok",{headers:corsHeaders}):null;}
export function requirePost(req:Request){if(req.method!=="POST")throw new HttpError(405,"Metode permintaan tidak didukung.");}
export async function bodyJson(req:Request):Promise<Record<string,unknown>>{try{const v=await req.json();if(!v||typeof v!=="object"||Array.isArray(v))throw new Error();return v as Record<string,unknown>;}catch{throw new HttpError(400,"Isi permintaan tidak terbaca.");}}
export function serviceClient(){const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");if(!url||!key)throw new HttpError(500,"Pengaturan server belum lengkap.");return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});}
export async function authenticate(req:Request){
  const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),auth=req.headers.get("Authorization")||"";
  if(!url||!anon||!auth.startsWith("Bearer "))throw new HttpError(401,"Silakan masuk kembali.");
  const userClient=createClient(url,anon,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error}=await userClient.auth.getUser();if(error||!data.user)throw new HttpError(401,"Sesi masuk tidak valid. Silakan masuk kembali.");
  const admin=serviceClient();const {data:profile,error:profileError}=await admin.from("profiles").select("id, full_name, email, role, status, must_change_password, department_id").eq("id",data.user.id).maybeSingle();
  if(profileError||!profile)throw new HttpError(403,"Profil akun tidak ditemukan.");
  if(profile.status!=="active")throw new HttpError(403,"Akun tidak aktif. Hubungi admin.");
  return {user:data.user as User,profile,userClient,admin};
}
export function requireAdmin(profile:{role:string}){if(profile.role!=="admin")throw new HttpError(403,"Fitur ini hanya untuk admin.");}
export function audit(admin:SupabaseClient,actorId:string,action:string,targetTable:string|null,targetId:string|null,details:Record<string,unknown>={}){
  return admin.from("audit_logs").insert({actor_id:actorId,action,target_table:targetTable,target_id:targetId,details});
}
export function validUuid(v:unknown):v is string{return typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);}
export async function sha256(value:string){const bytes=new TextEncoder().encode(value);const digest=await crypto.subtle.digest("SHA-256",bytes);return [...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,"0")).join("");}
