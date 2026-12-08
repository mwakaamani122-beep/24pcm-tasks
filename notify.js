import { db } from "./firebase.js";
import { collection, query, where, getDocs, doc, writeBatch } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { esc, $ } from "./auth.js";

// Adds a bell with the number of unread notices next to the Log out button.
export async function bell(uid){
  const lo = $("#lo"); if (!lo || $("#bell")) return;
  const w = document.createElement("div"); w.style.cssText = "display:flex;gap:8px;align-items:center";
  const b = document.createElement("button"); b.className = "alt"; b.id = "bell"; b.textContent = "🔔";
  lo.parentNode.insertBefore(w, lo); w.append(b, lo);
  let list = [];
  const load = async () => {
    try { list = (await getDocs(query(collection(db, "notifications"), where("userId", "==", uid)))).docs.map(d => ({ id: d.id, ...d.data() })); }
    catch (e) { console.error(e); return; }
    list.sort((x, y) => (y.createdAtMs || 0) - (x.createdAtMs || 0));
    const n = list.filter(x => !x.read).length; b.textContent = n ? "🔔 " + n : "🔔";
  };
  await load();
  setInterval(() => { if (!document.hidden) load(); }, 60000);
  b.onclick = async () => {
    const o = document.createElement("div"); o.style.cssText = "position:fixed;inset:0;background:var(--bg);z-index:50;overflow:auto;padding:16px";
    o.innerHTML = `<div class="wrap"><div style="display:flex;justify-content:space-between;align-items:center"><h1 style="margin:0">Notifications</h1><button class="alt" id="nx">Close</button></div>
      ${list.slice(0, 40).map(x => `<div class="wcard" style="${x.read ? "" : "border-color:var(--gold)"}"><p style="color:var(--tx)">${esc(x.text)}</p><p class="sub">${new Date(x.createdAtMs || 0).toLocaleString()}</p></div>`).join("") || `<div class="banner"><b>Nothing yet</b><p class="sub" style="margin-top:4px">Updates about your work, payments and orders will show here.</p></div>`}</div>`;
    document.body.appendChild(o);
    $("#nx").onclick = () => o.remove();
    const un = list.filter(x => !x.read);
    if (un.length) { try { const bt = writeBatch(db); un.slice(0, 20).forEach(x => bt.update(doc(db, "notifications", x.id), { read: true })); await bt.commit(); un.slice(0, 20).forEach(x => x.read = true); b.textContent = list.some(x => !x.read) ? "🔔 " + list.filter(x => !x.read).length : "🔔"; } catch (e) { console.error(e); } }
  };
}
