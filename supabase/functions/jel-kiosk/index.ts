// jel-kiosk: вход гостевого планшета (роль kiosk). Зовёт только функция jel-link кассы - общим ключом jel_pos_token.
// new - создать отдельный вход и отдать сессию; off - погасить вход планшета. Таблицы и правила не меняются.
import { createClient } from "npm:@supabase/supabase-js@2";

const URL_ = Deno.env.get("SUPABASE_URL")!;
const opt = { auth: { persistSession: false, autoRefreshToken: false } };
const db = createClient(URL_, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, opt);
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
const MAIL = /^kiosk-[0-9a-f-]{36}@device\.degirmen-navoi\.kz$/;

async function same(a: string, b: string) {
  const h = async (x: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(x)));
  const [x, y] = [await h(a), await h(b)];
  return x.every((v, i) => v === y[i]);
}

Deno.serve(async (req) => {
  // deno-lint-ignore no-explicit-any
  let b: any = {};
  try { b = await req.json(); } catch { /* пусто */ }
  const { data: tk } = await db.from("paloma_config").select("v").eq("k", "jel_pos_token").maybeSingle();
  if (!tk?.v || !(await same(String(b.token ?? ""), tk.v))) return json({ ok: false, error: "forbidden" }, 403);
  try {
    if (b.op === "new") {
      const email = `kiosk-${crypto.randomUUID()}@device.degirmen-navoi.kz`, password = crypto.randomUUID() + crypto.randomUUID();
      const u = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name: "Планшет для гостей" } });
      if (u.error) throw u.error;
      const id = u.data.user.id;
      const p = await db.from("profiles").update({ role: "kiosk" }).eq("id", id).select("id");
      if (p.error || !p.data?.length) { await db.auth.admin.deleteUser(id); throw p.error ?? new Error("no profile"); }
      const s = await createClient(URL_, Deno.env.get("SUPABASE_ANON_KEY")!, opt).auth.signInWithPassword({ email, password });
      if (s.error) throw s.error;
      return json({ ok: true, user: id, access_token: s.data.session!.access_token, refresh_token: s.data.session!.refresh_token });
    }
    if (b.op === "off") {
      const u = await db.auth.admin.getUserById(String(b.user ?? ""));
      if (u.error || !MAIL.test(u.data.user?.email ?? "")) return json({ ok: false, error: "not_kiosk" });
      const p = await db.from("profiles").update({ role: "guest" }).eq("id", u.data.user!.id);
      if (p.error) throw p.error;
      const x = await db.auth.admin.updateUserById(u.data.user!.id, { ban_duration: "876000h" });
      if (x.error) throw x.error;
      return json({ ok: true });
    }
    return json({ ok: false, error: "unknown_op" }, 400);
  } catch (e) {
    console.error("jel-kiosk", (e as Error).message);
    return json({ ok: false, error: "failed" }, 500);
  }
});
