import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  const url = Deno.env.get("SUPABASE_URL")!;

  // 1. Siapa pemanggilnya?
  const authHeader = req.headers.get("Authorization") ?? "";
  const userClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: { user } } = await userClient.auth.getUser();
  if (!user) return json({ error: "Unauthorized" }, 401);

  // 2. Apakah admin aktif?
  const { data: caller } = await userClient
    .from("profiles")
    .select("role, status")
    .eq("id", user.id)
    .single();
  if (caller?.role !== "admin" || caller?.status !== "active") {
    return json({ error: "Forbidden" }, 403);
  }

  // 3. Validasi input
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Body harus JSON" }, 400);
  }

  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  const fullName = String(body.full_name ?? "").trim();
  const phone = body.phone ? String(body.phone).trim() : null;
  const departmentId = body.department_id ? String(body.department_id) : null;
  const role = body.role === "admin" ? "admin" : "employee";

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json({ error: "Email tidak valid" }, 400);
  }
  if (password.length < 8) {
    return json({ error: "Password minimal 8 karakter" }, 400);
  }
  if (fullName.length < 2) {
    return json({ error: "Nama lengkap wajib diisi" }, 400);
  }

  // 4. Buat akun login (client admin, hanya di server)
  const adminClient = createClient(
    url,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const { data: created, error: createError } =
    await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
  if (createError || !created.user) {
    return json(
      { error: createError?.message ?? "Gagal membuat akun" },
      400,
    );
  }

  // 5. Buat profil; kalau gagal, batalkan akun login
  const { error: profileError } = await adminClient.from("profiles").insert({
    id: created.user.id,
    full_name: fullName,
    email,
    phone,
    department_id: departmentId,
    role,
    status: "active",
    must_change_password: true,
  });
  if (profileError) {
    await adminClient.auth.admin.deleteUser(created.user.id);
    return json({ error: "Gagal membuat profil: " + profileError.message }, 400);
  }

  // 6. Catat audit
  await adminClient.from("audit_logs").insert({
    actor_id: user.id,
    action: "create_employee",
    target_table: "profiles",
    target_id: created.user.id,
    details: { email, role },
  });

  return json({ id: created.user.id, email, role }, 201);
});
