import { createHash } from "node:crypto";
import { Buffer } from "node:buffer";

// Separacion de dominio: una hoja y un nodo interno nunca comparten preimagen.
const LEAF = 0x00,
  NODE = 0x01;
export const VERSION = "shinan.v1";

const sha256 = (...parts) => {
  const h = createHash("sha256");
  for (const p of parts) h.update(p);
  return h.digest();
};

// Solo los campos que preceden al ultimo deben excluir el separador: con un
// numero fijo de campos delante, el payload final puede contenerlo sin que dos
// tuplas distintas lleguen a la misma preimagen.
const hex = (b) => [...b].map((n) => n.toString(16).padStart(2, "0")).join("");

const iguales = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const comparar = (a, b) => {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return a.length - b.length;
};

const field = (name, v, last = false) => {
  if (typeof v !== "string" || !v.length || (!last && v.includes("|")))
    throw Error("campo invalido: " + name);
  return v;
};

// Debe coincidir byte a byte con public.leaf_hash en anchor.sql.
export function leafHash(kind, subject, payload) {
  const text = [
    VERSION,
    field("kind", kind),
    field("subject", subject),
    field("payload", payload, true),
  ].join("|");
  return sha256(Buffer.from([LEAF]), Buffer.from(text, "utf8"));
}

export { hex };

export function nodeHash(left, right) {
  if (left?.length !== 32 || right?.length !== 32) throw Error("nodo invalido");
  return sha256(Buffer.from([NODE]), left, right);
}

// Las hojas se ordenan por valor: la raiz depende del conjunto, no del orden
// en que la base las devuelva. Un nodo impar sube intacto al nivel siguiente.
export function buildTree(leaves) {
  if (!Array.isArray(leaves) || !leaves.length) throw Error("arbol vacio");
  for (const l of leaves) if (l?.length !== 32) throw Error("hoja invalida");
  const sorted = [...leaves].sort(comparar);
  for (let i = 1; i < sorted.length; i++)
    if (iguales(sorted[i], sorted[i - 1])) throw Error("hoja duplicada");
  const levels = [sorted];
  while (levels.at(-1).length > 1) {
    const cur = levels.at(-1),
      next = [];
    for (let i = 0; i < cur.length; i += 2)
      next.push(i + 1 < cur.length ? nodeHash(cur[i], cur[i + 1]) : cur[i]);
    levels.push(next);
  }
  return { root: levels.at(-1)[0], levels, size: sorted.length };
}

export function proofFor(tree, leaf) {
  let idx = tree.levels[0].findIndex((l) => iguales(l, leaf));
  if (idx < 0) throw Error("la hoja no esta en el arbol");
  const proof = [];
  for (let lv = 0; lv < tree.levels.length - 1; lv++) {
    const level = tree.levels[lv],
      onRight = idx % 2 === 1,
      sibling = level[onRight ? idx - 1 : idx + 1];
    if (sibling) proof.push({ hash: hex(sibling), right: !onRight });
    idx = Math.floor(idx / 2);
  }
  return proof;
}

export function verifyProof(leaf, proof, root) {
  if (leaf?.length !== 32 || root?.length !== 32 || !Array.isArray(proof))
    return false;
  let acc = leaf;
  for (const step of proof) {
    if (typeof step?.hash !== "string" || !/^[a-f\d]{64}$/i.test(step.hash))
      return false;
    const sib = Buffer.from(step.hash, "hex");
    acc = step.right === true ? nodeHash(acc, sib) : nodeHash(sib, acc);
  }
  return iguales(acc, root);
}
