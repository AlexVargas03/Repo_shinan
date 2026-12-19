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
// Columnas que lee la vitrina. Se piden por nombre y no con "*": desde
// revision.sql el permiso sobre designs es por columnas (review_note y
// reviewed_by, la nota interna del consejo, no son publicas) y PostgREST
// rechaza "select=*" cuando hay columnas vedadas. Si una migracion agrega
// una columna que el catalogo necesite, hay que sumarla aqui.
export const COLUMNAS = [
  "id", "title", "collective", "region", "technique", "price", "story",
  "photo", "voice", "consent", "voice_permission", "status", "created_at",
  "sensitivity", "authorship", "origin", "basin", "lineage",
  "review_state", "reviewed_at",
].join(",");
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
    const r = await fetch(endpoint + "?select=" + COLUMNAS + "&order=created_at.desc", {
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
