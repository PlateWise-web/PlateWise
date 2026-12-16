import { createClient } from "npm:@supabase/supabase-js@2";

const SECRET = Deno.env.get("PADDLE_WEBHOOK_SECRET")!;
const PRICES = (Deno.env.get("PADDLE_PRICE_IDS") ?? "").split(",").map((s) => s.trim());
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

async function verify(raw: string, header: string) {
  const parts = header.split(";").map((p) => p.split("="));
  const ts = parts.find(([k]) => k === "ts")?.[1];
  const sigs = parts.filter(([k]) => k === "h1").map(([, v]) => v);
  if (!ts || !sigs.length || Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  for (const h of sigs) {
    if (!/^[0-9a-f]{64}$/i.test(h)) continue;
    const bytes = new Uint8Array(h.match(/../g)!.map((x) => parseInt(x, 16)));
    if (await crypto.subtle.verify("HMAC", key, bytes, enc.encode(`${ts}:${raw}`))) return true;
  }
  return false;
}

Deno.serve(async (req) => {
  const raw = await req.text();
  if (!(await verify(raw, req.headers.get("paddle-signature") ?? ""))) return new Response("bad signature", { status: 401 });

  const event = JSON.parse(raw);
  if (!event.event_type?.startsWith("subscription.")) return new Response("ignored");
  const sub = event.data;
  const userId = sub.custom_data?.user_id;
  if (!userId || !sub.items?.some((i: any) => PRICES.includes(i.price?.id))) return new Response("ignored");

  const { data, error } = await admin.auth.admin.getUserById(userId);
  if (error) return new Response("user lookup failed", { status: error.status === 404 ? 200 : 500 });
  const meta = data.user.app_metadata ?? {};

  // past_due keeps access while Paddle retries the payment
  const pro = ["active", "trialing", "past_due"].includes(sub.status);
  const same = meta.paddle_subscription_id === sub.id;
  if (same && meta.paddle_event_at && Date.parse(event.occurred_at) < Date.parse(meta.paddle_event_at)) return new Response("stale");
  if (!same && meta.pro && !pro) return new Response("other subscription");

  const res = await admin.auth.admin.updateUserById(userId, {
    app_metadata: { pro, paddle_customer_id: sub.customer_id, paddle_subscription_id: sub.id, paddle_event_at: event.occurred_at },
  });
  return res.error ? new Response("update failed", { status: 500 }) : new Response("ok");
});
