<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>24PCM Tasks - Worker</title>
<link rel="stylesheet" href="shared.css">
</head>
<body>
<header><div class="logo">24<b>PCM</b> <span class="sub" style="font-weight:400;font-size:13px">Worker</span></div><button class="alt" id="lo">Log out</button></header>
<div class="wrap" id="app"><p class="sub">Loading...</p></div>
<script type="module">
import { db } from "./firebase.js";
import { bell } from "./notify.js";
import { ping } from "./alert.js";
import { boot, logout, friendly, toast, esc, $ } from "./auth.js";
import { collection, query, where, getDocs, doc, getDoc, setDoc, updateDoc, runTransaction, writeBatch, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
$("#lo").onclick = logout;
const SKILLS = ["Social media", "Surveys", "Sign-ups", "App testing", "Data entry", "Writing", "Design", "Translation"];
const s = await boot("worker");
if (s && s.profile) bell(s.user.uid);

let tab = "tasks";
const NAV = [["tasks", "📋", "Tasks"], ["work", "✅", "My work"], ["wallet", "💰", "Wallet"], ["me", "👤", "Profile"]];
const kes = n => { n = Math.round(Number(n || 0) * 100) / 100; return "KES " + (n % 1 ? n.toFixed(2) : n.toLocaleString()); };
function shell(){
  const p = s.profile, link = location.origin + location.pathname.replace(/[^/]*$/, "") + "join.html?role=worker&ref=" + p.referralCode;
  const pane = {
    tasks: () => `<h1>Available tasks</h1><p class="sub">Free plan: up to 3 tasks a day.</p><div id="tl"><p class="sub">Loading...</p></div>`,
    work: () => `<h1>My work</h1><div id="wl"><p class="sub">Loading...</p></div>`,
    wallet: () => `<h1>Wallet</h1><div id="wb"><p class="sub">Loading...</p></div>`,
    me: () => `<h1>Profile</h1><label>Name</label><input id="pn" value="${esc(p.name)}"><label>Phone</label><input id="pp" value="${esc(p.phone)}"><label>Email</label><input value="${esc(p.email)}" disabled>
      <p class="err" id="pe"></p><button class="gold" id="ps" style="width:100%">Save changes</button>
      <h2>Invite friends</h2><p class="sub">Earn a bonus when a friend you invite completes 10 approved tasks.</p><p class="sub">Your referral code: <b style="color:var(--gold)">${esc(p.referralCode)}</b></p>
      <div class="row" style="display:flex;gap:8px;margin-top:8px"><button class="alt" id="cp">Copy link</button><button id="wa">Share on WhatsApp</button></div>
      <h2>Membership</h2><div id="mp"><p class="sub">Loading...</p></div>`
  };
  $("#app").innerHTML = pane[tab]() + `<nav class="bnav">${NAV.map(([k, i, l]) => `<button data-n="${k}" class="${tab === k ? "on" : ""}"><span>${i}</span>${l}</button>`).join("")}</nav>`;
  document.querySelectorAll("[data-n]").forEach(b => b.onclick = () => { tab = b.dataset.n; shell(); window.scrollTo(0, 0); });
  if (tab === "tasks") loadTasks();
  if (tab === "work") loadWork();
  if (tab === "wallet") loadWallet();
  if (tab === "me") {
    loadPlan();
    $("#ps").onclick = async () => {
      const name = $("#pn").value.trim(), phone = $("#pp").value.replace(/\s/g, ""); $("#pe").textContent = "";
      if (name.length < 2) return $("#pe").textContent = "Enter your name.";
      if (!/^(07|01)\d{8}$/.test(phone)) return $("#pe").textContent = "Enter a valid phone number.";
      try { await updateDoc(doc(db, "users", s.user.uid), { name, phone }); p.name = name; p.phone = phone; toast("Saved"); }
      catch (e) { console.error(e); $("#pe").textContent = friendly(e); }
    };
    $("#cp").onclick = () => { navigator.clipboard && navigator.clipboard.writeText(link).then(() => toast("Link copied"), () => toast(link)); };
    $("#wa").onclick = () => window.open("https://wa.me/?text=" + encodeURIComponent("Earn money on your phone with 24PCM Tasks. Join here: " + link), "_blank");
  }
}


function fmt(text){
  const lines = String(text || "").split(/\r?\n/).map(l => l.trim()).filter(Boolean); let out = "", ol = "";
  const flush = () => { if (ol) { out += `<ol style="font-size:13px;padding-left:22px;margin:6px 0;display:flex;flex-direction:column;gap:6px;color:var(--tx)">${ol}</ol>`; ol = ""; } };
  for (const l of lines) { if (/^\d+\s*[.)]\s*/.test(l)) ol += `<li>${esc(l.replace(/^\d+\s*[.)]\s*/, ""))}</li>`; else { flush(); out += `<p style="color:var(--tx);margin:6px 0">${esc(l)}</p>`; } }
  flush(); return out;
}
const TODAY = () => Math.floor(Date.now() / 86400000);
async function loadTasks(){
  let list = [], mine = new Set(), used = 0, limit = 3, member = false, chan = "", grp = "";
  try {
    const uid = s.user.uid;
    const [ts, asg, ctr, set, mem] = await Promise.all([
      getDocs(query(collection(db, "tasks"), where("status", "==", "published"))),
      getDocs(query(collection(db, "taskAssignments"), where("workerId", "==", uid))),
      getDoc(doc(db, "dailyCounts", uid)),
      getDoc(doc(db, "platformSettings", "main")),
      getDoc(doc(db, "memberships", uid)).catch(() => null)
    ]);
    asg.docs.forEach(d => mine.add(d.data().taskId));
    used = ctr.exists() && ctr.data().day === TODAY() ? ctr.data().count : 0;
    if (set.exists() && set.data().freeDailyTasks != null) limit = set.data().freeDailyTasks;
    member = !!(mem && mem.exists && mem.exists() && mem.data().until && mem.data().until.toMillis && mem.data().until.toMillis() > Date.now());
    list = ts.docs.map(d => ({ id: d.id, ...d.data() })).filter(t => (t.positionsTaken || 0) < t.positions && !mine.has(t.id));
    chan = set.exists() ? (set.data().channelLink || "") : "";
    if (member) { try { const g = await getDoc(doc(db, "memberLinks", "main")); grp = g.exists() ? (g.data().groupLink || "") : ""; } catch (e) { console.error(e); } }
  } catch (e) { console.error(e); $("#tl").innerHTML = `<div class="note">${esc(friendly(e))}</div>`; return; }
  const full = !member && used >= limit;
  $("#tl").innerHTML = `<div class="note" style="border-color:var(--line);color:var(--mut)">${member ? "Member: no daily limit." : `Today: ${used} of ${limit} free tasks used.`}</div>` + (chan ? `<a class="wcard" href="${esc(chan)}" target="_blank" rel="noopener" style="display:block;text-decoration:none;color:var(--tx)"><b>📣 Follow our WhatsApp channel</b><p>Be the first to see new tasks and updates.</p></a>` : "") + (grp ? `<a class="wcard" href="${esc(grp)}" target="_blank" rel="noopener" style="display:block;text-decoration:none;color:var(--tx);border-color:var(--gold)"><b>⭐ Members group</b><p>Join the members-only group.</p></a>` : "") + (list.map(t => `<div class="wcard"><div class="top"><b>${esc(t.emoji || "")} ${esc(t.title)}</b><span class="badge ok">${kes(t.reward)}</span></div>
    <p>${esc(t.categoryName)} · ${t.positions - (t.positionsTaken || 0)} spots left${t.deadline ? " · until " + esc(t.deadline) : ""}</p>
    <details style="margin-top:8px"><summary class="sub" style="cursor:pointer">See details</summary>
    <h2 style="font-size:14px;margin:10px 0 2px">What to do</h2>${fmt(t.instructions) || "<p>No extra instructions.</p>"}${t.link ? `<p style="margin:8px 0"><a href="${esc(t.link)}" target="_blank" rel="noopener">Open the link</a></p>` : ""}${t.evidenceRequired ? `<h2 style="font-size:14px;margin:10px 0 2px">Proof to upload</h2>${fmt(t.evidenceRequired)}` : ""}</details>
    <div class="row"><button class="gold" data-acc="${t.id}" ${full ? "disabled" : ""}>${full ? "Daily limit reached" : "Accept task"}</button></div></div>`).join("")
    || `<div class="banner"><b>No tasks right now</b><p class="sub" style="margin-top:4px">New tasks will appear here. Check back soon.</p></div>`);
  document.querySelectorAll("[data-acc]").forEach(b => b.onclick = () => accept(list.find(x => x.id === b.dataset.acc), b));
}
async function accept(t, btn){
  if (!t || !confirm("Accept this task? You must finish and send proof.")) return;
  btn.disabled = true; const uid = s.user.uid;
  const tref = doc(db, "tasks", t.id), aref = doc(db, "taskAssignments", t.id + "_" + uid), cref = doc(db, "dailyCounts", uid);
  try {
    await runTransaction(db, async tx => {
      const [ts, as, cs] = await Promise.all([tx.get(tref), tx.get(aref), tx.get(cref)]);
      if (as.exists()) throw { code: "x-already" };
      const T = ts.data();
      if (!ts.exists() || T.status !== "published" || (T.positionsTaken || 0) >= T.positions) throw { code: "x-full" };
      tx.set(aref, { taskId: t.id, workerId: uid, status: "accepted", title: T.title, reward: T.reward, holdHours: T.holdHours, acceptedAt: serverTimestamp() });
      tx.update(tref, { positionsTaken: (T.positionsTaken || 0) + 1 });
      tx.set(cref, { workerId: uid, day: TODAY(), count: (cs.exists() && cs.data().day === TODAY() ? cs.data().count : 0) + 1 });
    });
    toast("Task accepted. See it under My work."); loadTasks();
  } catch (e) {
    console.error(e);
    toast(e.code === "x-already" ? "You already accepted this task." : e.code === "x-full" ? "Sorry, this task just filled up." : e.code === "permission-denied" ? "Not allowed. The task may be full or your daily limit is used." : friendly(e));
    loadTasks();
  }
}
const LABEL = { accepted: ["In progress", "gold"], submitted: ["Waiting for review", ""], approved: ["Approved", "ok"], rejected: ["Rejected", "bad"] };
async function loadWork(){
  let list = [], holdH = 24;
  try { const st = await getDoc(doc(db, "platformSettings", "main")); if (st.exists() && st.data().holdHours) holdH = st.data().holdHours; } catch (e) { console.error(e); }
  try { list = (await getDocs(query(collection(db, "taskAssignments"), where("workerId", "==", s.user.uid)))).docs.map(d => ({ id: d.id, ...d.data() })); }
  catch (e) { console.error(e); $("#wl").innerHTML = `<div class="note">${esc(friendly(e))}</div>`; return; }
  list.sort((a, b) => ((b.acceptedAt && b.acceptedAt.seconds) || 0) - ((a.acceptedAt && a.acceptedAt.seconds) || 0));
  $("#wl").innerHTML = list.map(a => { const l = LABEL[a.status] || [a.status, ""];
    return `<div class="wcard"><div class="top"><b>${esc(a.title)}</b><span class="badge ${l[1]}">${l[0]}</span></div><p>Reward ${kes(a.reward)}</p>
    ${a.status === "accepted" ? `<button class="gold" data-up="${a.id}" style="width:100%;margin-top:8px">Upload proof</button>` : ""}
    ${a.status === "submitted" ? `<p>Your proof was sent. 24PCM will review it soon.</p>` : ""}
    ${a.status === "approved" ? `<p>Approved! Your ${kes(a.reward)} is on hold for up to ${holdH} hours while we double-check. It can be released sooner, so watch your Wallet.</p>` : ""}
    ${a.status === "rejected" ? `<div class="note">Not accepted.${a.reviewNote ? " Reason: " + esc(a.reviewNote) : ""}</div>` : ""}</div>`; }).join("")
    || `<div class="banner"><b>Nothing here yet</b><p class="sub" style="margin-top:4px">Tasks you accept will show here with their status.</p></div>`;
  document.querySelectorAll("[data-up]").forEach(b => b.onclick = () => proofForm(list.find(x => x.id === b.dataset.up)));
}
function compress(file){
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onerror = () => rej(new Error("That file is not a picture."));
    img.onload = () => {
      let scale = Math.min(1, 900 / Math.max(img.width, img.height)), q = 0.7, out = "";
      for (let i = 0; i < 8; i++) {
        const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(img.width * scale)); c.height = Math.max(1, Math.round(img.height * scale));
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        out = c.toDataURL("image/jpeg", q);
        if (out.length <= 140000) break;
        q = Math.max(0.4, q - 0.1); scale *= 0.85;
      }
      URL.revokeObjectURL(url);
      out.length <= 280000 ? res(out) : rej(new Error("Picture is too big. Take a smaller screenshot."));
    };
    img.src = url;
  });
}
async function proofForm(a){
  let steps = ["Screenshot"];
  try { const t = await getDoc(doc(db, "tasks", a.taskId)); if (t.exists() && Array.isArray(t.data().proofSteps) && t.data().proofSteps.length) steps = t.data().proofSteps.slice(0, 3); } catch (e) { console.error(e); }
  const data = steps.map(() => "");
  $("#wl").innerHTML = `<div class="wcard"><b>Proof for: ${esc(a.title)}</b><p>Reward ${kes(a.reward)}</p>
    ${steps.map((l, i) => `<label>${i + 1}. ${esc(l)} (required)</label><input type="file" data-pf="${i}" accept="image/*"><img data-pv="${i}" style="display:none;max-width:100%;border-radius:10px;margin-top:8px">`).join("")}
    <label>Your name or username (optional)</label><input id="pt" maxlength="100" placeholder="Example: my Facebook name">
    <p class="err" id="pe"></p>
    <button class="gold" id="ps2" style="width:100%" disabled>Send proof</button><button class="alt" id="pc" style="width:100%;margin-top:8px">Cancel</button></div>`;
  $("#pc").onclick = loadWork;
  const ready = () => { $("#ps2").disabled = data.some(x => !x); };
  document.querySelectorAll("[data-pf]").forEach(inp => inp.onchange = async () => {
    const i = +inp.dataset.pf, f = inp.files[0]; if (!f) return; $("#pe").textContent = "Preparing picture...";
    try { data[i] = await compress(f); const im = document.querySelector(`[data-pv="${i}"]`); im.src = data[i]; im.style.display = "block"; $("#pe").textContent = ""; }
    catch (e) { data[i] = ""; $("#pe").textContent = e.message; }
    ready();
  });
  $("#ps2").onclick = async () => {
    if (data.some(x => !x)) return; $("#ps2").disabled = true; $("#pe").textContent = "Sending...";
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, "submissions", a.id), { assignmentId: a.id, taskId: a.taskId, workerId: s.user.uid, workerName: s.profile.name, title: a.title, reward: a.reward, proofText: $("#pt").value.trim(), proofImages: data, proofLabels: steps, status: "submitted", createdAt: serverTimestamp() });
      batch.update(doc(db, "taskAssignments", a.id), { status: "submitted", submittedAt: serverTimestamp() });
      await batch.commit(); ping("New proof to review"); toast("Proof sent"); loadWork();
    } catch (e) { console.error(e); $("#pe").textContent = e.code === "permission-denied" ? "Not allowed. You may have already sent proof for this task." : friendly(e); $("#ps2").disabled = false; }
  };
}
const PLANS = { daily: ["Daily", 1], weekly: ["Weekly", 7], monthly: ["Monthly", 30] };
async function loadPlan(){
  const uid = s.user.uid; let mem = null, set = {}, reqs = [];
  try {
    const [m, st, rq] = await Promise.all([getDoc(doc(db, "memberships", uid)).catch(() => null), getDoc(doc(db, "platformSettings", "main")), getDocs(query(collection(db, "membershipRequests"), where("workerId", "==", uid)))]);
    mem = m && m.exists() ? m.data() : null; set = st.exists() ? st.data() : {}; reqs = rq.docs.map(d => d.data());
  } catch (e) { console.error(e); $("#mp").innerHTML = `<div class="note">${esc(friendly(e))}</div>`; return; }
  const until = mem && mem.until && mem.until.toMillis ? mem.until.toMillis() : 0, active = until > Date.now(), open = reqs.find(x => x.status === "pending");
  const fee = { daily: set.feeDaily || 20, weekly: set.feeWeekly || 100, monthly: set.feeMonthly || 300 };
  $("#mp").innerHTML = `<div class="wcard"><b>${active ? "⭐ Member" : "Free"}</b><p>${active ? "No daily task limit until " + new Date(until).toLocaleString() + "." : "Up to " + (set.freeDailyTasks || 3) + " tasks a day. Members have no limit and can join the members group."}</p></div>
    ${open ? `<div class="note" style="border-color:var(--gold);color:var(--gold)">Your ${PLANS[open.plan][0]} membership payment (${esc(open.mpesaCode)}) is waiting for 24PCM to confirm.</div>` :
      `<div class="chips">${Object.keys(PLANS).map(k => `<button data-pl="${k}">${PLANS[k][0]} ${kes(fee[k])}</button>`).join("")}</div><div id="pf2"></div>`}`;
  document.querySelectorAll("[data-pl]").forEach(b => b.onclick = () => {
    const k = b.dataset.pl; document.querySelectorAll("[data-pl]").forEach(x => x.className = x === b ? "on" : "");
    $("#pf2").innerHTML = `<div class="banner" style="margin-top:10px"><b>How to pay</b><p class="sub" style="margin-top:4px">Send ${kes(fee[k])} by M-Pesa (Pochi la Biashara) to <b style="color:var(--gold)">0740185347</b>, then paste the M-Pesa code.</p></div>
      <label>M-Pesa code</label><input id="mc" maxlength="12" placeholder="e.g. SHK7ABC123" style="text-transform:uppercase"><p class="err" id="me2"></p><button class="gold" id="mb" style="width:100%">Send for confirmation</button>`;
    $("#mb").onclick = async () => {
      const code = $("#mc").value.trim().toUpperCase().replace(/\s/g, ""); $("#me2").textContent = "";
      if (!/^[A-Z0-9]{8,12}$/.test(code)) return $("#me2").textContent = "Enter the M-Pesa code from your payment message.";
      $("#mb").disabled = true;
      try { await setDoc(doc(db, "membershipRequests", "mem_" + code), { workerId: uid, workerName: s.profile.name, plan: k, amount: fee[k], mpesaCode: code, status: "pending", createdAtMs: Date.now() }); ping("New membership payment to confirm"); toast("Sent. 24PCM will confirm soon."); loadPlan(); }
      catch (e) { console.error(e); $("#me2").textContent = e.code === "permission-denied" ? "Not allowed. This M-Pesa code may already be used." : friendly(e); $("#mb").disabled = false; }
    };
  });
}
async function loadWallet(){
  let list = [], wds = [], minW = 5, holdH = 24;
  try {
    const [l, wd, st] = await Promise.all([getDocs(query(collection(db, "ledger"), where("workerId", "==", s.user.uid))), getDocs(query(collection(db, "withdrawals"), where("workerId", "==", s.user.uid))), getDoc(doc(db, "platformSettings", "main"))]);
    list = l.docs.map(d => d.data()); wds = wd.docs.map(d => ({ id: d.id, ...d.data() }));
    if (st.exists() && st.data().minWithdrawal != null) minW = Number(st.data().minWithdrawal); if (st.exists() && st.data().holdHours) holdH = st.data().holdHours;
  } catch (e) { console.error(e); $("#wb").innerHTML = `<div class="note">${esc(friendly(e))}</div>`; return; }
  const now = Date.now(), ms = e => e.availableAtMs || 0;
  const rv = new Set(list.filter(e => e.type === "reversal").map(e => e.assignmentId));
  const lateEarn = new Set(list.filter(e => e.type === "earning" && ms(e) > now).map(e => e.assignmentId));
  const pending = list.filter(e => e.type === "earning" && ms(e) > now && !rv.has(e.assignmentId)).reduce((a, e) => a + e.amount, 0);
  const avail = Math.round(list.filter(e => ms(e) <= now && !(e.type === "reversal" && lateEarn.has(e.assignmentId))).reduce((a, e) => a + e.amount, 0) * 100) / 100;
  const out = -list.filter(e => e.type === "withdrawal").reduce((a, e) => a + e.amount, 0);
  const open = wds.find(x => x.status === "requested");
  const free = Math.max(0, Math.round((avail - (open ? open.amount : 0)) * 100) / 100);
  list.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0)); wds.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
  const NM = { earning: "Earned", reversal: "Reversed", adjustment: "Adjustment", withdrawal: "Paid out", referral: "Referral bonus" };
  $("#wb").innerHTML = `<div class="stats"><div class="stat"><b>${kes(avail)}</b>Available</div><div class="stat"><b>${kes(pending)}</b>Pending</div><div class="stat"><b>${kes(out)}</b>Withdrawn</div></div>
    ${open ? `<div class="note" style="border-color:var(--gold);color:var(--gold)">Withdrawal of ${kes(open.amount)} requested. 24PCM will send it to ${esc(open.payoutNumber)} by M-Pesa.</div>` : `<button class="gold" id="wd" style="width:100%" ${free < minW ? "disabled" : ""}>Withdraw (minimum ${kes(minW)})</button><p class="sub" style="margin-top:10px">${free < minW ? "You can withdraw when you have at least " + kes(minW) + " available. " : ""}Pending money is on hold for up to ${holdH} hours while we double-check your work. It can be released sooner. Once it shows as Available you can withdraw it.</p>`}
    ${wds.filter(x => x.status !== "requested").map(x => `<div class="wcard"><div class="top"><b>Withdrawal ${kes(x.amount)}</b><span class="badge ${x.status === "paid" ? "ok" : "bad"}">${x.status === "paid" ? "Paid" : "Rejected"}</span></div><p>${x.status === "paid" ? "M-Pesa: " + esc(x.mpesaRef || "sent") : "Reason: " + esc(x.note || "")}</p></div>`).join("")}
    <h2>History</h2>` + (list.map(e => `<div class="wcard"><div class="top"><b>${NM[e.type] || e.type}${e.title ? ": " + esc(e.title) : ""}</b><span class="badge ${e.amount < 0 ? "bad" : "ok"}">${e.amount < 0 ? "-" : "+"}${kes(Math.abs(e.amount))}</span></div>
      <p>${new Date(e.createdAtMs || 0).toLocaleDateString()}${e.type === "earning" && ms(e) > now ? " · available " + new Date(ms(e)).toLocaleString() : ""}${e.note ? " · " + esc(e.note) : ""}</p></div>`).join("") || `<div class="banner"><b>No money yet</b><p class="sub" style="margin-top:4px">Approved tasks will appear here.</p></div>`);
  const wb = $("#wd");
  if (wb) wb.onclick = async () => {
    const v = prompt("How much to withdraw? (KES " + minW + " to " + free + ")", String(free)); if (v === null) return;
    const amt = Math.round(Number(v) * 100) / 100;
    if (!amt || amt < minW || amt > free) return toast("Enter an amount from " + minW + " to " + free + ".");
    wb.disabled = true;
    try {
      const ap = await getDoc(doc(db, "workerApplications", s.user.uid)); if (!ap.exists()) throw new Error("No payout number found. Contact 24PCM.");
      const id = "w_" + s.user.uid + "_" + Date.now(), b = writeBatch(db);
      b.set(doc(db, "withdrawals", id), { workerId: s.user.uid, workerName: s.profile.name, payoutNumber: ap.data().payoutNumber, amount: amt, status: "requested", createdAtMs: Date.now() });
      b.set(doc(db, "withdrawLocks", s.user.uid), { open: true, reqId: id });
      await b.commit(); ping("New withdrawal request"); toast("Withdrawal requested"); loadWallet();
    } catch (e) { console.error(e); toast(e.code === "permission-denied" ? "Not allowed. You may already have a request open." : friendly(e)); wb.disabled = false; }
  };
}
async function show(){
  const p = s.profile, st = p.status;
  let ap = null;
  try { const d = await getDoc(doc(db, "workerApplications", s.user.uid)); ap = d.exists() ? d.data() : null; } catch (e) { console.error(e); }
  const head = `<h1>Hello, ${esc(p.name)}</h1>`;
  if (st === "active") return shell();
  if (st === "rejected") return $("#app").innerHTML = head + `<div class="note">Your application was not approved.${ap && ap.reviewNote ? " Reason: " + esc(ap.reviewNote) : ""} Contact 24PCM on WhatsApp if you think this is a mistake.</div>`;
  if (st === "suspended") return $("#app").innerHTML = head + `<div class="note">Your account is suspended.${ap && ap.reviewNote ? " Reason: " + esc(ap.reviewNote) : ""} Contact 24PCM on WhatsApp.</div>`;
  if (ap) return $("#app").innerHTML = head + `<div class="note">Your application is waiting for approval by 24PCM. You will see tasks here once you are approved.</div>
    <div class="wcard"><b>Your application</b><p>Skills: ${esc((ap.skills || []).join(", "))}</p><p>M-Pesa payout number: ${esc(ap.payoutNumber)}</p></div>`;
  const pick = new Set();
  $("#app").innerHTML = head + `<p class="sub">Tell us about yourself so we can approve you.</p><h2>What can you do?</h2>
    <div class="chips">${SKILLS.map(k => `<button data-k="${k}">${k}</button>`).join("")}</div>
    <label>M-Pesa number for your payments</label><input id="pn" inputmode="tel" value="${esc(p.phone)}">
    <label>About you (optional)</label><textarea id="ab" rows="3" maxlength="300" placeholder="Tell us a little about yourself"></textarea>
    <p class="err" id="er"></p><button class="gold" id="sub" style="width:100%">Send application</button>`;
  document.querySelectorAll("[data-k]").forEach(b => b.onclick = () => { const k = b.dataset.k; pick.has(k) ? pick.delete(k) : pick.add(k); b.className = pick.has(k) ? "on" : ""; });
  $("#sub").onclick = async () => {
    const pn = $("#pn").value.replace(/\s/g, ""); $("#er").textContent = "";
    if (!pick.size) return $("#er").textContent = "Pick at least one skill.";
    if (!/^(07|01)\d{8}$/.test(pn)) return $("#er").textContent = "Enter a valid M-Pesa number like 0712345678.";
    $("#sub").disabled = true;
    try { await setDoc(doc(db, "workerApplications", s.user.uid), { userId: s.user.uid, skills: [...pick], payoutNumber: pn, about: $("#ab").value.trim(), status: "submitted", createdAt: serverTimestamp() }); ping("New worker waiting for approval"); show(); }
    catch (e) { console.error(e); $("#er").textContent = friendly(e); $("#sub").disabled = false; }
  };
}
if (s) show();

// Keep the screen fresh while the worker is using it (every 60 seconds, only when visible).
setInterval(() => {
  if (document.hidden || !s || !s.profile) return;
  if (tab === "tasks" && !document.querySelector("#tl details[open]")) loadTasks();
  else if (tab === "work" && !document.querySelector("[data-pf]")) loadWork();
}, 60000);
</script>
</body>
</html>
