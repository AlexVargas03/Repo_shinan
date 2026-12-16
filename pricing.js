export function estimate({ profile, units, months }) {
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
