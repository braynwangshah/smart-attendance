import { lazy, Suspense, useState } from "react";
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { Activity, CalendarDays, ClipboardList, Home, LogOut, Menu, Settings, ShieldCheck, X } from "lucide-react";
import { useAuth } from "./auth";
import { supabase } from "./supabase";
const PublicAttendance=lazy(()=>import("./PublicAttendance"));
const AdminApprovals=lazy(()=>import("./AdminPages").then(m=>({default:m.AdminApprovals})));
const AdminAudit=lazy(()=>import("./AdminPages").then(m=>({default:m.AdminAudit})));
const AdminDashboard=lazy(()=>import("./AdminPages").then(m=>({default:m.AdminDashboard})));
const AdminCrudEditor=lazy(()=>import("./AdminCrudEditor"));
const AdminReports=lazy(()=>import("./AdminReports"));
const AdminSettings=lazy(()=>import("./AdminPages").then(m=>({default:m.AdminSettings})));

function SignIn() {
  const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const nav = useNavigate();
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError("");
    if (!supabase) { setError("Aplikasi belum terhubung. Atur VITE_SUPABASE_URL dan VITE_SUPABASE_PUBLISHABLE_KEY."); return; }
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) setError("Email atau kata sandi belum cocok. Periksa kembali lalu coba lagi."); else nav("/");
  }
  return <main className="login-page"><div className="login-card"><div className="brand-mark"><Activity size={23}/></div><p className="eyebrow">SMART ATTENDANCE</p><h1>Selamat datang</h1><p className="muted">Masuk untuk melihat jadwal dan mencatat kehadiran.</p>{error && <div className="notice error">{error}</div>}<form onSubmit={submit} className="stack"><label>Email<input autoComplete="username" type="email" value={email} onChange={e=>setEmail(e.target.value)} required placeholder="nama@perusahaan.id" /></label><label>Kata sandi<input autoComplete="current-password" type="password" value={password} onChange={e=>setPassword(e.target.value)} required placeholder="Masukkan kata sandi" /></label><button className="button primary full" disabled={busy}>{busy ? "Sedang masuk…" : "Masuk"}</button></form><p className="small muted center">Akun dibuat oleh admin perusahaan.</p></div></main>;
}

function ChangePassword() {
  const [password, setPassword] = useState(""); const [message, setMessage] = useState(""); const [busy, setBusy] = useState(false); const { refreshProfile } = useAuth();
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setMessage("");
    if (password.length < 8 || !supabase) { setMessage("Kata sandi harus minimal 8 karakter."); return; }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    if (error) setMessage("Kata sandi belum berhasil diganti. Coba lagi.");
    else {
      const { error: markError } = await supabase.functions.invoke("mark-password-changed");
      if (markError) setMessage("Kata sandi sudah diganti, tetapi status akun belum tersimpan. Hubungi admin.");
      else { await refreshProfile(); setMessage("Kata sandi berhasil diganti."); }
    }
    setBusy(false);
  }
  return <main className="login-page"><div className="login-card"><div className="brand-mark"><ShieldCheck size={23}/></div><h1>Ganti kata sandi</h1><p className="muted">Untuk keamanan, buat kata sandi baru sebelum melanjutkan.</p>{message && <div className="notice">{message}</div>}<form onSubmit={submit} className="stack"><label>Kata sandi baru<input type="password" minLength={8} autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} required /></label><button className="button primary full" disabled={busy}>{busy ? "Menyimpan…" : "Simpan kata sandi"}</button></form></div></main>;
}

const adminLinks = [{to:"/",label:"Ringkasan",icon:Home},{to:"/pengaturan",label:"Pengaturan",icon:Settings},{to:"/persetujuan",label:"Persetujuan",icon:ClipboardList},{to:"/laporan",label:"Data Absensi",icon:CalendarDays},{to:"/audit",label:"Log aktivitas",icon:Activity}];

function Shell({ children }: { children: React.ReactNode }) {
  const { profile } = useAuth(); const nav = useNavigate(); const loc = useLocation(); const [open,setOpen]=useState(false);
  const links=adminLinks;
  async function logout(){await supabase?.auth.signOut();nav("/masuk");}
  return <div className="app-shell"><aside className={`sidebar ${open?"shown":""}`}><div className="side-brand"><span className="brand-mark small-mark"><Activity size={19}/></span><span>Hadir<span className="brand-dot">.</span></span><button className="icon-button close-menu" onClick={()=>setOpen(false)} aria-label="Tutup menu"><X/></button></div><div className="side-caption">MENU</div><nav>{links.map(({to,label,icon:Icon})=><Link key={to} to={to} onClick={()=>setOpen(false)} className={`nav-link ${loc.pathname===to?"active":""}`}><Icon size={19}/>{label}</Link>)}</nav><div className="side-bottom"><div className="user-chip"><div className="avatar">{profile?.full_name?.slice(0,1).toUpperCase()||"U"}</div><div className="user-meta"><strong>{profile?.full_name||"Pengguna"}</strong><span>{profile?.role==="admin"?"Admin":"Pengguna"}</span></div><button className="icon-button" onClick={logout} aria-label="Keluar"><LogOut size={18}/></button></div></div></aside>{open&&<button className="scrim" aria-label="Tutup menu" onClick={()=>setOpen(false)}/>}<section className="main-panel"><header className="topbar"><button className="icon-button mobile-menu" aria-label="Buka menu" onClick={()=>setOpen(true)}><Menu/></button><div className="top-title">Portal Kehadiran</div><div className="top-date">{new Intl.DateTimeFormat("id-ID",{weekday:"long",day:"numeric",month:"long"}).format(new Date())}</div></header><main className="content">{children}</main></section></div>;
}

function RouterContent(){const {session,profile,loading}=useAuth();const loc=useLocation();if(loading)return <div className="loading-screen">Memuat halaman…</div>;if(loc.pathname==="/masuk")return <SignIn/>;if(!session)return <Suspense fallback={<div className="loading-screen">Memuat halaman…</div>}><PublicAttendance/></Suspense>;if(profile?.role!=="admin")return <Suspense fallback={<div className="loading-screen">Memuat halaman…</div>}><PublicAttendance/></Suspense>;if(profile.status!=="active")return <div className="login-page"><div className="login-card"><h1>Akun admin tidak aktif</h1><p className="muted">Hubungi pengelola project untuk bantuan.</p></div></div>;if(profile.must_change_password&&loc.pathname!=="/ganti-kata-sandi")return <Navigate to="/ganti-kata-sandi" replace/>;if(loc.pathname==="/ganti-kata-sandi")return <ChangePassword/>;
return <Shell><Suspense fallback={<div className="loading-screen">Memuat halaman…</div>}><Routes><Route path="/" element={<AdminDashboard/>}/><Route path="/pengaturan" element={<AdminSettings/>}/><Route path="/admin/edit/:resource/:id" element={<AdminCrudEditor/>}/><Route path="/persetujuan" element={<AdminApprovals/>}/><Route path="/laporan" element={<AdminReports/>}/><Route path="/audit" element={<AdminAudit/>}/><Route path="*" element={<Navigate to="/" replace/>}/></Routes></Suspense></Shell>}
export default function App(){return <RouterContent/>}
