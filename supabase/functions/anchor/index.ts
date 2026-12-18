// Anclaje diario de consentimiento. La invoca pg_cron; no la llama el cliente.
// Consulta las hojas pendientes, arma el arbol, publica la raiz y escribe de
// vuelta las pruebas. Es idempotente: si una corrida falla, la siguiente
// recoge las mismas hojas junto con las nuevas.
import { createClient } from 'npm:@supabase/supabase-js@2.120.1'
import { createWalletClient, http, toHex } from 'npm:viem@2.21.55'
import { privateKeyToAccount } from 'npm:viem@2.21.55/accounts'
import { base, baseSepolia } from 'npm:viem@2.21.55/chains'
// Copia exacta de anchor.js de la raiz: el CLI de Supabase solo empaqueta
// lo que cuelga de supabase/functions, no archivos de mas arriba.
// anchor.test.js falla si las dos copias se separan.
import { buildTree, proofFor } from './merkle.js'

const CHAINS: Record<number, typeof base> = { 8453: base, 84532: baseSepolia }
const MAX_LEAVES = 4096

Deno.serve(async req => {
 // Autorizacion propia, no la de la puerta de enlace: se despliega con
 // --no-verify-jwt porque el bearer no es un JWT. ANCHOR_INVOKE_SECRET es un
 // valor que elegimos nosotros, asi no depende del formato de claves que use
 // el proyecto. Comparacion de largo constante para no filtrar el secreto.
 const esperado = Deno.env.get('ANCHOR_INVOKE_SECRET') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
 const recibido = (req.headers.get('authorization') ?? '').replace(/^Bearer /, '')
 const iguales = esperado.length > 0 && recibido.length === esperado.length &&
  recibido.split('').reduce((d, c, i) => d | (c.charCodeAt(0) ^ esperado.charCodeAt(i)), 0) === 0
 if (!iguales) return new Response('{}', { status: 401 })

 const db = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false } })

 // Rescate: si una corrida anterior ato hojas a un ancla que nunca llego a
 // la cadena, hay que soltarlas o quedan sin anclar para siempre. El margen
 // de 15 minutos evita pisar una transaccion todavia en vuelo.
 const limite = new Date(Date.now() - 15 * 60 * 1000).toISOString()
 const { data: muertas } = await db
  .from('anchors').select('id').is('tx_hash', null).lt('created_at', limite)
 if (muertas?.length) {
  const ids = muertas.map(a => a.id)
  await db.from('consent_leaves').update({ anchor_id: null, proof: null }).in('anchor_id', ids)
  await db.from('anchors').delete().in('id', ids)
 }

 const { data: rows, error } = await db
  .from('consent_leaves').select('id,leaf')
  .is('anchor_id', null).order('id').limit(MAX_LEAVES)
 if (error) return new Response(JSON.stringify({ error: error.message }), { status: 500 })
 if (!rows?.length) return new Response(JSON.stringify({ anchored: 0 }), { status: 200 })

 // Supabase devuelve bytea como \x<hex>.
 const leaves = rows.map(r => hexToBytes(String(r.leaf).replace(/^\\x/, '')))
 const tree = buildTree(leaves)

 const chainId = Number(Deno.env.get('ANCHOR_CHAIN_ID') ?? 84532)
 const chain = CHAINS[chainId]
 if (!chain) return new Response(JSON.stringify({ error: 'chain_id no soportado' }), { status: 500 })

 // La fila se crea antes de firmar: si la transaccion sale pero la respuesta
 // se pierde, las hojas quedan ligadas a un ancla sin tx y la corrida
 // siguiente no las vuelve a anclar por duplicado.
 const { data: anchor, error: aErr } = await db
  .from('anchors').insert({ root: '\\x' + bytesToHex(tree.root), chain_id: chainId })
  .select('id').single()
 if (aErr) return new Response(JSON.stringify({ error: aErr.message }), { status: 500 })

 for (const row of rows) {
  const leaf = hexToBytes(String(row.leaf).replace(/^\\x/, ''))
  await db.from('consent_leaves')
   .update({ anchor_id: anchor.id, proof: proofFor(tree, leaf) })
   .eq('id', row.id)
 }

 try {
  const account = privateKeyToAccount(Deno.env.get('ANCHOR_PRIVATE_KEY') as `0x${string}`)
  const wallet = createWalletClient({ account, chain, transport: http(Deno.env.get('ANCHOR_RPC_URL')) })
  // Sin contrato: la raiz viaja como calldata de una transferencia de cero
  // a la propia cuenta. Un contrato con evento se puede agregar despues sin
  // invalidar ninguna prueba ya emitida.
  const tx = await wallet.sendTransaction({
   to: account.address, value: 0n, data: toHex(tree.root),
  })
  await db.from('anchors').update({ tx_hash: tx, mined_at: new Date().toISOString() }).eq('id', anchor.id)
  return new Response(JSON.stringify({ anchored: rows.length, root: bytesToHex(tree.root), tx }), { status: 200 })
 } catch (e) {
  // Se deshace la asignacion para que la proxima corrida reintente estas
  // mismas hojas. El ancla sin tx_hash se borra: nunca existio en cadena.
  await db.from('consent_leaves').update({ anchor_id: null, proof: null }).eq('anchor_id', anchor.id)
  await db.from('anchors').delete().eq('id', anchor.id)
  return new Response(JSON.stringify({ anchored: 0, tx: null, error: String(e) }), { status: 502 })
 }
})

const hexToBytes = (h: string) => Uint8Array.from(h.match(/../g) ?? [], p => parseInt(p, 16))
const bytesToHex = (b: Uint8Array) => [...b].map(n => n.toString(16).padStart(2, '0')).join('')
