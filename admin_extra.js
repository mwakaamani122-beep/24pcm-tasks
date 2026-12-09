// Admin extras: wallet overview, user stats, contact buttons, messages, task share links.
import { collection, getDocs, doc, writeBatch, query, where } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

export function extra(c){
  const { db, esc, kes, num, toast, friendly } = c;
  let cache = null, cacheAt = 0;
  const sum = (l, f = x => x) => l.reduce((a, e) => a + num(f(e)), 0);

  async function data(force){
    if (!force && cache && Date.now() - cacheAt < 45000) return cache;
    const get = n => getDocs(collection(db, n)).then(r => r.docs.map(d => ({ id: d.id, ...d.data() })));
    const [led, wds, asg, ords, mreq] = await Promise.all([get("ledger"), get("withdrawals"), get("taskAssignments"), get("orders"),
      getDocs(query(collection(db, "membershipRequests"), where("status", "==", "approved"))).then(r => r.docs.map(d => d.data()))]);
    cache = { led, wds, asg, ords, mreq }; cacheAt = Date.now(); return cache;
  }

  // One worker's numbers. Held (pending) money is the earnings still inside the hold time.
  function bal(led, id){
    const now = Date.now(), l = led.filter(e => e.workerId === id), ms = e => e.availableAtMs || 0;
    const rv = new Set(l.filter(e => e.type === "reversal").map(e => e.assignmentId)), late = new Set(l.filter(e => e.type === "earning" && ms(e) > now).map(e => e.assignmentId));
    const pending = sum(l.filter(e => e.type === "earning" && ms(e) > now && !rv.has(e.assignmentId)), e => e.amount);
    const avail = Math.round(sum(l.filter(e => ms(e) <= now && !(e.type === "reversal" && late.has(e.assignmentId))), e => e.amount) * 100) / 100;
    return { avail, pending, earned: sum(l.filter(e => e.type !== "withdrawal"), e => e.amount), paid: -sum(l.filter(e => e.type === "withdrawal"), e => e.amount), owed: sum(l, e => e.amount) };
  }

  const wa = p => { p = String(p || "").replace(/[^0-9]/g, ""); if (p.startsWith("0")) p = "254" + p.slice(1); else if (/^[71]/.test(p)) p = "254" + p; return p; };
  const linkStyle = "display:inline-block;padding:10px 14px;border:1px solid var(--line);border-radius:10px;color:var(--tx);text-decoration:none;font-size:14px";
  const contact = (u, text) => `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><a href="https://wa.me/${wa(u.phone)}?text=${encodeURIComponent(text || "Hello " + u.name + ", this is 24PCM Tasks. ")}" target="_blank" rel="noopener" style="${linkStyle}">💬 WhatsApp</a><a href="tel:+${wa(u.phone)}" style="${linkStyle}">📞 Call</a><button class="alt" data-msg="${u.id}">📢 Message</button></div>`;

  async function walletHtml(force){
    const D = await data(force), now = Date.now(), users = c.users, tasks = c.tasks;
    const workers = users.filter(u => u.role === "worker"), B = workers.map(w => ({ w, ...bal(D.led, w.id) }));
    const ready = sum(B, b => Math.max(0, b.avail)), held = sum(B, b => b.pending), owed = sum(D.led, e => e.amount);
    const asked = D.wds.filter(w => w.status === "requested"), paidAll = -sum(D.led.filter(e => e.type === "withdrawal"), e => e.amount);
    const monthStart = new Date(now + 10800000).setUTCDate(1), mS = new Date(monthStart).setUTCHours(0, 0, 0, 0) - 10800000;
    const paidMonth = -sum(D.led.filter(e => e.type === "withdrawal" && (e.createdAtMs || 0) >= mS), e => e.amount);
    const real = tasks.filter(t => (t.status === "published" || t.status === "closed") && t.fundedRef && String(t.fundedRef).toUpperCase() !== "OWN");
    const cashIn = sum(real, t => t.budget), memberIn = sum(D.mreq, m => m.amount), hold = cashIn + memberIn - paidAll;
    const reserved = sum(tasks.filter(t => t.status === "published"), t => num(t.reward) * Math.max(0, num(t.positions) - num(t.positionsTaken)));
    const st = (b, l) => `<div class="stat"><b>${b}</b>${l}</div>`;
    const top = B.filter(b => b.avail > 0).sort((x, y) => y.avail - x.avail).slice(0, 8);
    return `<h2 style="margin-top:0">Pay workers</h2><div class="stats">${st(kes(ready), "Ready to pay (available)")}${st(asked.length + " · " + kes(sum(asked, w => w.amount)), "Requests waiting")}${st(kes(held), "Held (24h wait)")}${st(kes(owed), "Total owed to workers")}</div>
      <h2>Cash position</h2><div class="stats">${st(kes(cashIn), "Customers paid (all time)")}${st(kes(memberIn), "Membership income")}${st(kes(paidAll), "Paid to workers")}${st(kes(paidMonth), "Paid this month")}</div>
      <div class="stats">${st(kes(hold), "Cash you should hold")}${st(kes(hold - owed), "Yours after paying all owed")}${st(kes(reserved), "Reserved for unfilled spots")}</div>
      <p class="sub">"Cash you should hold" is customer money plus membership minus what you already paid out. It does not count your own tasks (code OWN).</p>
      <h2>Biggest worker balances</h2>${top.map(b => `<div class="wcard"><div class="top"><b>${esc(b.w.name)}</b><span class="badge ok">${kes(b.avail)}</span></div><p>${esc(b.w.phone)} · held ${kes(b.pending)} · total earned ${kes(b.earned)}</p></div>`).join("") || `<p class="sub">No available balances yet.</p>`}`;
  }

  async function userStats(){
    const D = await data(), out = {};
    c.users.forEach(u => {
      if (u.role === "worker") { const b = bal(D.led, u.id); out[u.id] = { ...b, done: D.asg.filter(a => a.workerId === u.id && a.status === "approved").length, rej: D.asg.filter(a => a.workerId === u.id && a.status === "rejected").length }; }
      else out[u.id] = { orders: D.ords.filter(o => o.customerId === u.id).length, spent: sum(D.ords.filter(o => o.customerId === u.id && o.status === "approved"), o => o.budget) };
    });
    return out;
  }

  const TEMPLATES = {
    Congratulations: "Congratulations {name}! Your work has been excellent. Keep it up and keep earning with 24PCM Tasks. 🎉",
    Warning: "Warning: we found a problem with your recent activity. Please follow the task rules: real screenshots, your own account, one account per person. Repeated problems lead to suspension.",
    Reminder: "Reminder: new tasks are waiting for you on 24PCM Tasks. Open the app and accept a task today.",
    "Thank you": "Thank you for working with 24PCM Tasks. We value you.",
    "Payment sent": "Your payment has been sent. Please check your M-Pesa messages.",
  };

  // Opens the message box. `people` is a list of users, or null to choose a group.
  function composer(people){
    const o = document.createElement("div"); o.style.cssText = "position:fixed;inset:0;background:var(--bg);z-index:60;overflow:auto;padding:16px";
    const groups = [["workers", "All approved workers"], ["members", "All members"], ["customers", "All customers"], ["everyone", "Everyone"]];
    o.innerHTML = `<div class="wrap"><div style="display:flex;justify-content:space-between;align-items:center"><h1 style="margin:0">Send message</h1><button class="alt" id="mx">Close</button></div>
      <label>To</label>${people ? `<div class="note" style="color:var(--tx)">${people.map(p => esc(p.name)).join(", ")}</div>` : `<select id="mg">${groups.map(g => `<option value="${g[0]}">${g[1]}</option>`).join("")}</select>`}
      <label>Quick message</label><div class="chips">${Object.keys(TEMPLATES).map(k => `<button data-tp="${k}">${k}</button>`).join("")}</div>
      <label>Message (max 280 characters, {name} becomes the person's name)</label><textarea id="mt" rows="5" maxlength="280"></textarea>
      <p class="err" id="me"></p><button class="gold" id="ms" style="width:100%">Send</button><p class="sub" style="margin-top:8px">They see it under the 🔔 in their app.</p></div>`;
    document.body.appendChild(o);
    const $q = s => o.querySelector(s);
    $q("#mx").onclick = () => o.remove();
    o.querySelectorAll("[data-tp]").forEach(b => b.onclick = () => { $q("#mt").value = TEMPLATES[b.dataset.tp]; });
    $q("#ms").onclick = async () => {
      const text = $q("#mt").value.trim(); $q("#me").textContent = "";
      if (text.length < 3) return $q("#me").textContent = "Write a message.";
      let to = people;
      if (!to) {
        const g = $q("#mg").value, users = c.users.filter(u => u.role !== "admin" && u.status !== "rejected");
        if (g === "workers") to = users.filter(u => u.role === "worker" && u.status === "active");
        else if (g === "customers") to = users.filter(u => u.role === "customer");
        else if (g === "everyone") to = users.filter(u => u.role === "customer" || u.status === "active");
        else { const ms = (await getDocs(collection(db, "memberships"))).docs.filter(d => d.data().until && d.data().until.toMillis && d.data().until.toMillis() > Date.now()).map(d => d.id); to = users.filter(u => ms.includes(u.id)); }
      }
      if (!to.length) return $q("#me").textContent = "No one to send to.";
      if (to.length > 1 && !confirm("Send this message to " + to.length + " people?")) return;
      $q("#ms").disabled = true;
      try {
        for (let i = 0; i < to.length; i += 400) {
          const b = writeBatch(db);
          to.slice(i, i + 400).forEach(u => b.set(doc(collection(db, "notifications")), { userId: u.id, text: "📢 24PCM: " + text.replace(/\{name\}/g, String(u.name || "").split(" ")[0]), createdAtMs: Date.now(), read: false }));
          await b.commit();
        }
        toast("Sent to " + to.length); o.remove();
      } catch (e) { console.error(e); $q("#me").textContent = friendly(e); $q("#ms").disabled = false; }
    };
  }

  // Share a live task: a text with a link that takes workers straight to the task.
  async function shareTask(t){
    const base = location.origin + location.pathname.replace(/[^/]*$/, ""), link = base + "t.html?id=" + encodeURIComponent(t.id), left = num(t.positions) - num(t.positionsTaken);
    const text = `🔔 *NEW TASK on 24PCM Tasks*\n\n✅ ${t.title}\n💰 KES ${num(t.reward)} per person\n👥 ${left} spots left\n\n👉 ${link}\n\nTap the link, then log in or sign up to reach the task.`;
    try { if (navigator.share) { await navigator.share({ text }); return; } } catch (e) { if (e && e.name === "AbortError") return; }
    try { await navigator.clipboard.writeText(text); toast("Message copied. Paste it in WhatsApp or Facebook."); } catch (e) { prompt("Copy this message:", text); }
  }

  return { walletHtml, userStats, contact, composer, shareTask, data };
}
