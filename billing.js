/* PlateWise billing (Paddle). Load AFTER the page's main script. */
(() => {
  const CFG = {
    env: "sandbox",                       // "production" when you go live
    token: "test_e1533324556918a73b0920d6727	
",     // test_... or live_...  (public, safe here)
    monthly: "pri_01m8xxf1wrppxn07fkg74g0d7p",    // pri_...
    yearly: "pri_01m8xxjefce52b1t9bzwa8ecvy",      // pri_...
  };
  const ready = () => window.Paddle && !Object.values(CFG).some(v => v.startsWith("PASTE"));
  const say = m => alert(m);
  let started = false;

  function init() {
    if (started) return;
    if (CFG.env === "sandbox") Paddle.Environment.set("sandbox");
    Paddle.Initialize({ token: CFG.token, eventCallback: e => { if (e.name === "checkout.completed") unlock(); } });
    started = true;
  }

  // The webhook sets app_metadata.pro; refresh the session until it shows up.
  async function unlock() {
    for (let i = 0; i < 10; i++) {
      await new Promise(r => setTimeout(r, 2000));
      const { data } = await sb.auth.refreshSession();
      if (data.session?.user.app_metadata?.pro) {
        Paddle.Checkout.close();
        say("Welcome to PlateWise Pro!");
        location.reload();
        return;
      }
    }
    say("Payment received. Pro can take a few minutes to appear; reload the page shortly.");
  }

  window.checkout = async plan => {
    if (!ready()) return say("Subscriptions aren’t open yet. Please check back soon.");
    const { data } = sb ? await sb.auth.getSession() : { data: {} };
    const u = data.session?.user;
    if (!u) return say("Please log in first.");
    if (u.app_metadata?.pro) return say("You already have Pro. Use Settings to manage it.");
    init();
    document.getElementById("plans").hidden = true;
    Paddle.Checkout.open({
      items: [{ priceId: CFG[plan], quantity: 1 }],
      customer: { email: u.email },
      customData: { user_id: u.id },
      settings: { displayMode: "overlay", allowLogout: false },
    });
  };

  // "Manage subscription" button in Settings (only for people who have subscribed).
  const anchor = document.getElementById("supportUs");
  if (anchor && sb) {
    const b = document.createElement("button");
    b.className = "btn alt"; b.style.cssText = "width:100%;margin-top:8px";
    b.textContent = "Manage subscription"; b.hidden = true;
    anchor.after(b);
    const show = s => { b.hidden = !s?.user.app_metadata?.paddle_customer_id; };
    sb.auth.getSession().then(r => show(r.data.session));
    sb.auth.onAuthStateChange((_, s) => show(s));
    b.onclick = async () => {
      b.disabled = true;
      const { data, error } = await sb.functions.invoke("paddle-portal");
      b.disabled = false;
      if (error || !data?.url) return say("Couldn’t open subscription settings. Try again.");
      location.href = data.url;
    };
  }
})();
