import { get, set, values } from "idb-keyval";
import { SUPABASE_URL, SUPABASE_KEY } from "./config";
// A que base apunta se decide en config.js, sin respaldo: si faltan las
// variables, main.jsx no deja arrancar. Antes se caia a produccion en
// silencio, que es exactamente como una demo publica termina escribiendo en
// la base real.
const endpoint = SUPABASE_URL + "/rest/v1/designs";
const headers = {
  apikey: SUPABASE_KEY,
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
export { headers, endpoint };
