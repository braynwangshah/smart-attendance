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

  const employeeId = String(body.employee_id ?? "");
  const newPassword = String(body.new_password ?? "");

  if (!/^[0-9a-f-]{36}$/i.test(employeeId)) {
    return json({ error: "employee_id tidak valid" }, 400);
  }
  if (newPassword.length < 8) {
    return json({ error: "Password minimal 8 karakter" }, 400);
  }
  if (employeeId === user.id) {
    return json(
      { error: "Tidak bisa mereset password sendiri lewat fitur ini" },
      400,
    );
  }

  // 4. Pastikan karyawan itu memang ada
  const adminClient = createClient(
    url,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const { data: target } = await adminClient
    .from("profiles")
    .select("id, email, role")
    .eq("id", employeeId)
    .maybeSingle();
  if (!target) return json({ error: "Karyawan tidak ditemukan" }, 404);
  if (target.role !== "employee") {
    return json({ error: "Akun ini bukan akun karyawan" }, 400);
  }

  // 5. Ganti password (hanya bisa di server)
  const { error: updateError } = await adminClient.auth.admin.updateUserById(
    employeeId,
    { password: newPassword },
  );
  if (updateError) {
    return json({ error: "Gagal mengganti password: " + updateError.message }, 400);
  }

  // 6. Tandai harus ganti password saat login berikutnya
  await adminClient
    .from("profiles")
    .update({ must_change_password: true })
    .eq("id", employeeId);

  // 7. Catat audit (password tidak ikut dicatat)
  await adminClient.from("audit_logs").insert({
    actor_id: user.id,
    action: "reset_employee_password",
    target_table: "profiles",
    target_id: employeeId,
    details: { email: target.email },
  });

  return json({ ok: true, id: employeeId });
});
