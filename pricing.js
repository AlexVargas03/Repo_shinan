// Cotizacion de referencia. La escalera original -- dos bandas, MYPE y
// Mediana -- sigue intacta y es la que se aplica cuando la solicitud no trae
// nivel: hay licencias emitidas con esos importes y cambiarlos reescribiria
// el historial de lo que se cotizo.
//
// Con nivel manda el nivel, y el calculo vive en licencia.js junto al
// catalogo. Aqui solo se enruta: duplicar las bandas en los dos archivos es
// como se acabo teniendo el 20 % de comision escrito a mano en siete sitios.
import { precioDeNivel } from "./licencia.js";

export function estimate({ profile, units, months, tier, minFee } = {}) {
  if (tier) return precioDeNivel({ tier, units, months, minFee });
  const n = Number(units),
    m = Number(months);
  if (
    !Number.isInteger(n) ||
    !Number.isInteger(m) ||
    Math.min(m, n) < 1 ||
    Math.max(m, n) > 2147483647
  )
    return null;
  if (profile === "MYPE" && n <= 300 && m >= 6 && m <= 12)
    return Math.round(800 + (1200 * ((n - 1) / 299 + (m - 6) / 6)) / 2);
  if (profile === "Mediana" && n >= 301 && n <= 2000 && m === 12)
    return Math.round(2500 + (3500 * (n - 301)) / 1699);
  return null;
}
