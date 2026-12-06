// 24PCM Tasks - sign-in helpers shared by every screen
import { auth, db } from "./firebase.js";
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { doc, getDoc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

export const ADMIN_EMAIL = "mwakaamani122@gmail.com";
export const $ = s => document.querySelector(s);
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const toast = m => { const t = document.createElement("div"); t.className = "toast"; t.textContent = m; document.body.appendChild(t); setTimeout(() => t.remove(), 3000); };

export const waitUser = () => new Promise(res => { const off = onAuthStateChanged(auth, u => { off(); res(u); }); });
export async function getProfile(uid){ const s = await getDoc(doc(db, "users", uid)); return s.exists() ? s.data() : null; }
const code = () => Array.from({ length: 6 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 32)]).join("");

export async function register({ email, password, name, phone, role, ref }){
  const c = await createUserWithEmailAndPassword(auth, email, password);
  await setDoc(doc(db, "users", c.user.uid), { role, name, phone, email, status: role === "worker" ? "pending" : "active", referralCode: code(), referredBy: ref || "", createdAt: serverTimestamp() });
  return c.user;
}
export const login = (email, password) => signInWithEmailAndPassword(auth, email, password).then(c => c.user);
export const createAdminAccount = (email, password) => createUserWithEmailAndPassword(auth, email, password).then(c => c.user);
export const logout = () => signOut(auth).then(() => { location.href = "index.html"; });
export const homeFor = (user, profile) => user.email === ADMIN_EMAIL ? "admin.html" : profile && profile.role === "worker" ? "worker.html" : "customer.html";

// Used by customer.html and worker.html: returns { user, profile } or sends the visitor to the join page.
export async function boot(role){
  const user = await waitUser();
  if (!user) { location.replace("join.html?role=" + role); return null; }
  if (user.email === ADMIN_EMAIL) { location.replace("admin.html"); return null; }
  const profile = await getProfile(user.uid);
  if (!profile) { document.body.innerHTML = `<div class="wrap"><h1>Profile not found</h1><p class="sub">Your account has no profile yet. Please contact 24PCM on WhatsApp.</p><button class="alt" id="lo">Log out</button></div>`; $("#lo").onclick = logout; return null; }
  if (profile.role !== role) { location.replace(homeFor(user, profile)); return null; }
  return { user, profile };
}
export function friendly(e){
  const c = (e && e.code) || "";
  return ({ "auth/email-already-in-use": "That email already has an account. Use Log in.", "auth/invalid-email": "That email address is not valid.", "auth/weak-password": "Password must be at least 6 characters.",
    "auth/invalid-credential": "Wrong email or password.", "auth/wrong-password": "Wrong email or password.", "auth/user-not-found": "Wrong email or password.", "auth/too-many-requests": "Too many tries. Wait a few minutes.",
    "auth/network-request-failed": "No internet connection.", "auth/operation-not-allowed": "Email sign-in is not switched on in Firebase yet.", "permission-denied": "Not allowed. The Firestore rules may not be published yet." }[c]) || ("Something went wrong (" + (c || "unknown") + ")");
}
