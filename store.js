import { get, set, values } from "idb-keyval";
const endpoint = "https://gauapzfyayqlrxicylue.supabase.co/rest/v1/designs";
const headers = {
  apikey: "sb_publishable_TyfkoX6aI8vTA95iuMHhIg_5hxizhk4",
  "Content-Type": "application/json",
};
export async function save(item) {
  await set(item.id, item);
}
export async function local() {
  return (await values()).filter((d) => d.state);
}
export async function catalog() {
  return (await get("catalog")) || [];
}
let busy = false;
export async function sync() {
  if (!navigator.onLine || busy) return;
  busy = true;
  try {
    for (const d of await local()) {
      if (d.state !== "Pendiente") continue;
      const { state, ...data } = d;
      if (!data.voice_permission) data.voice = null;
      const r = await fetch(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify(data),
        signal: AbortSignal.timeout(30000),
      });
      if (r.ok || r.status === 409) await save({ ...d, state: "En revisión" });
      else if (r.status === 400 || r.status === 413)
        await save({ ...d, state: "Revisar datos" });
      else throw Error();
    }
    const r = await fetch(endpoint + "?select=*&order=created_at.desc", {
      headers,
      signal: AbortSignal.timeout(20000),
    });
    if (!r.ok) throw Error();
    await set("catalog", await r.json());
  } finally {
    busy = false;
  }
}
export async function request(data) {
  const r = await fetch(endpoint.replace("/designs", "/requests"), {
    method: "POST",
    headers,
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok && r.status !== 409) throw Error();
}
