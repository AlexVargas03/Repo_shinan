import { get, set, values } from "idb-keyval";
// El backend es configurable para poder apuntar la app a la base de PRUEBA sin
// tocar codigo: se definen en .env.local (ver DEMO.md). Sin esas variables la
// app sigue hablando con el proyecto de produccion, que es el comportamiento
// historico.
const env = import.meta.env || {};
const origin = env.VITE_SUPABASE_URL || "https://gauapzfyayqlrxicylue.supabase.co";
const endpoint = origin.replace(/\/+$/, "") + "/rest/v1/designs";
const headers = {
  apikey: env.VITE_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_TyfkoX6aI8vTA95iuMHhIg_5hxizhk4",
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
