// Verificacion de anclaje en el navegador. Web Crypto en vez de node:crypto,
// por eso es asincrona. anchor.test.js comprueba que coincide byte a byte
// con anchor.js: si alguna de las dos cambia, la paridad falla.
const LEAF = 0x00,
  NODE = 0x01;
const VERSION = "shinan.v1";

const sha256 = async (...parts) => {
  const total = parts.reduce((n, p) => n + p.length, 0),
    buf = new Uint8Array(total);
  let at = 0;
  for (const p of parts) {
    buf.set(p, at);
    at += p.length;
  }
  return new Uint8Array(await crypto.subtle.digest("SHA-256", buf));
};

const hex = (b) =>
  [...b].map((n) => n.toString(16).padStart(2, "0")).join("");
const unhex = (s) =>
  /^[a-f\d]{64}$/i.test(s)
    ? Uint8Array.from(s.match(/../g), (p) => parseInt(p, 16))
    : null;

export const leafHash = (kind, subject, payload) =>
  sha256(
    new Uint8Array([LEAF]),
    new TextEncoder().encode(
      [VERSION, kind, subject, payload].join("|"),
    ),
  );

const nodeHash = (a, b) => sha256(new Uint8Array([NODE]), a, b);

// Devuelve 'ok' | 'no-cuadra' | 'incompleto'. Nunca lanza: un anclaje
// malformado no debe romper la pagina de verificacion.
export async function checkAnchor(anchor, kind, subject, payload) {
  if (!anchor || !anchor.root || !anchor.tx) return "incompleto";
  const root = unhex(anchor.root);
  if (!root || !Array.isArray(anchor.proof)) return "incompleto";
  try {
    let acc = await leafHash(kind, subject, payload);
    if (anchor.leaf && anchor.leaf !== hex(acc)) return "no-cuadra";
    for (const step of anchor.proof) {
      const sib = unhex(step?.hash);
      if (!sib) return "incompleto";
      acc = step.right === true
        ? await nodeHash(acc, sib)
        : await nodeHash(sib, acc);
    }
    return hex(acc) === hex(root) ? "ok" : "no-cuadra";
  } catch {
    return "incompleto";
  }
}
