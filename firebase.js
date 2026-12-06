// 24PCM Tasks - Firebase connection shared by every screen
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

export const firebaseConfig = {
  apiKey: "AIzaSyBOGirm18WJKP60MJXjY_Fwu-wEShyR_cg",
  authDomain: "pcm-tasks-d73f4.firebaseapp.com",
  projectId: "pcm-tasks-d73f4",
  storageBucket: "pcm-tasks-d73f4.firebasestorage.app",
  messagingSenderId: "984194646690",
  appId: "1:984194646690:web:6a698372875e7e0206cdfb",
  measurementId: "G-N9QRZFYDJ1"
};
export const WHATSAPP = "254740185347";
export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
