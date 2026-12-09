// Sends a short phone alert to the admin through the free ntfy service.
// The admin installs the ntfy app and subscribes to the same topic name.
const TOPIC = "pcm-tasks-8b7b169a84e5ad690bb7";
export function ping(text){
  try {
    const q = "?title=" + encodeURIComponent("24PCM Tasks") + "&priority=high&tags=bell&click=" + encodeURIComponent(location.origin + location.pathname.replace(/[^/]*$/, "") + "admin.html");
    fetch("https://ntfy.sh/" + TOPIC + q, { method: "POST", body: text, mode: "no-cors", keepalive: true }).catch(() => {});
  } catch (e) { /* alerts must never break the app */ }
}
