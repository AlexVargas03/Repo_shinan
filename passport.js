export const validId = (id) =>
  /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(id);
export function passportPath(id, license = false) {
  if (license && validId(id)) return "/?licencia=" + id;
  if (!validId(id) && !/^demo[0-5]$/.test(id))
    throw Error("Identificador inválido");
  return "/?pasaporte=" + id;
}
export async function qrImage(id, origin, license = false) {
  const { default: QRCode } = await import("qrcode");
  return QRCode.toDataURL(new URL(passportPath(id, license), origin).href, {
    width: 840,
    margin: 4,
    errorCorrectionLevel: "Q",
    color: { dark: "#24221d", light: "#ffffff" },
  });
}
export async function readDesign(id, endpoint, headers, signal) {
  if (!validId(id)) return null;
  const url = new URL(endpoint);
  url.searchParams.set("id", "eq." + id);
  url.searchParams.set("status", "eq.approved");
  url.searchParams.set(
    "select",
    "id,title,collective,region,technique,story,photo,voice,voice_permission,status",
  );
  const response = await fetch(url, { headers, signal, cache: "no-store" });
  if (!response.ok) throw Error("No disponible");
  const [d] = await response.json();
  if (d?.id !== id || d.status !== "approved") return null;
  return { ...d, voice: d.voice_permission ? d.voice : null };
}
