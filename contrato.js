// Contrato de licencia de uso de diseño, en PDF, para la empresa.
//
// Mismo motor que la ficha del consejo (dossier.js): Helvetica sin incrustar,
// texto en cp1252, offsets de la xref contados en bytes. Se genera en el
// navegador con los datos de la licencia, sin servidor ni libreria: el
// certificado imprimible ya existia, pero dependia del dialogo de impresion y
// en varios navegadores no llegaba a producir un archivo.
//
// Es un MODELO: dice que no tiene validez legal mientras los datos sean
// simulados, y en todo caso no sustituye la revision de un abogado.
import { cp1252, medir, envolver, fechaLarga } from "./dossier.js";

const ANCHO_PAG = 595.28;
const ALTO_PAG = 841.89;
const MARGEN = 56;
const ANCHO = ANCHO_PAG - 2 * MARGEN;
const BANDA = 72;
const PIE = MARGEN + 16;
const VERDE = "0.141 0.310 0.255";
const OXIDO = "0.682 0.259 0.133";

const literal = (s) => "(" + cp1252(s).replace(/[\\()]/g, "\\$&") + ")";
const num = (v) => String(Math.round(v * 100) / 100);
const soles = (n) =>
  "S/ " + Number(n).toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function contratoFileName(lic) {
  const slug = String((lic && lic.titulo) || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `contrato-licencia-${slug || "diseno"}.pdf`;
}

// Las clausulas, separadas del dibujo para poder probarlas sin leer el PDF.
export function clausulas(lic = {}, opts = {}) {
  const colectivo = lic.colectivo || "el colectivo titular";
  const empresa = lic.empresa || "la empresa licenciataria";
  const desde = fechaLarga(lic.inicio) || "la fecha de pago";
  const hasta = fechaLarga(lic.fin) || "el fin del plazo";
  const bps = opts.comisionBps ?? 1500;
  const vetados = (lic.vetados || []).filter(Boolean);
  const precio = Number(lic.importe) > 0
    ? `La LICENCIATARIA paga por esta licencia ${soles(lic.importe)}, importe que el LICENCIANTE recibe íntegro. El servicio de SHINAN (${bps / 100} % con el mínimo y el tope del reglamento) se suma encima y lo paga la LICENCIATARIA por separado.`
    : `La contraprestación es la que figura en la cotización aprobada por el LICENCIANTE. El LICENCIANTE la recibe íntegra; el servicio de SHINAN (${bps / 100} % con el mínimo y el tope del reglamento) se suma encima y lo paga la LICENCIATARIA por separado.`;
  return [
    ["Primera · Objeto",
      `El LICENCIANTE concede a la LICENCIATARIA una licencia de uso del diseño «${lic.titulo || "sin título"}» (identificador ${lic.design_id || "no indicado"}), de origen ${lic.pueblo ? "del pueblo " + lic.pueblo : "indígena amazónico"}${lic.region ? ", " + lic.region + ", Perú" : ""}. La licencia es temporal, no exclusiva e intransferible.`],
    ["Segunda · Alcance",
      `Uso autorizado: ${String(lic.uso || "el descrito en la solicitud aprobada").replace(/\.\s*$/, "")}. Territorio: ${lic.territorio || "el indicado en la solicitud"}. Cantidad máxima: ${lic.prendas ?? "—"} prendas o unidades. Cualquier uso distinto requiere una nueva autorización de la asamblea.`],
    ["Tercera · Vigencia",
      `La licencia rige desde el ${desde} hasta el ${hasta} (${lic.meses ?? "—"} meses, hora de Lima). Al vencer cesa toda autorización; las unidades fabricadas dentro del plazo pueden venderse durante los 90 días siguientes salvo que el reglamento diga otra cosa.`],
    ["Cuarta · Contraprestación", precio],
    ["Quinta · Atribución",
      lic.atribucion === false
        ? "El reglamento del LICENCIANTE no exige atribución; la LICENCIATARIA puede incluirla de forma voluntaria."
        : `La LICENCIATARIA indicará en la etiqueta o en el material de venta: «Diseño de ${colectivo}${lic.pueblo ? ", pueblo " + lic.pueblo : ""}, usado con autorización de su asamblea».`],
    ["Sexta · Prohibiciones",
      `La LICENCIATARIA no puede modificar el diseño, ${lic.sublicencia ? "" : "sublicenciarlo ni ceder esta licencia, "}registrarlo como marca, dibujo o modelo a su nombre, ni presentarlo como propio.${vetados.length ? " La asamblea vetó además estos usos: " + vetados.join(", ") + "." : ""}`],
    ["Séptima · Titularidad",
      `El diseño es patrimonio colectivo de ${colectivo}. Esta licencia no transfiere ningún derecho de propiedad: la titularidad permanece en la comunidad.`],
    ["Octava · Consentimiento colectivo",
      "La licencia existe solo con dos autorizaciones separadas: la del representante acreditado del colectivo, conforme al acta de asamblea y al reglamento de uso, y la de la autora del diseño. Ambas quedan registradas en SHINAN."],
    ["Novena · Revocación y terminación",
      "El LICENCIANTE puede revocar la licencia por incumplimiento de las cláusulas quinta o sexta, previo aviso escrito de 15 días para subsanar. La revocación se publica en el registro y la verificación pública deja de mostrar la licencia como vigente."],
    ["Décima · Registro y verificación",
      `La licencia se registra con el código ${lic.codigo || "pendiente"}. Su huella se ancla en una cadena pública, lo que prueba que estos datos existían en esa fecha y no se alteraron después. El anclaje no prueba el pago ni sustituye este contrato.`],
    ["Undécima · Datos personales",
      "Las partes tratan los datos personales de este contrato conforme a la Ley 29733, solo para ejecutar la licencia y verificarla."],
    ["Duodécima · Ley y controversias",
      "Este contrato se rige por las leyes de la República del Perú. Las partes buscarán primero un acuerdo directo con participación de la asamblea; de no lograrlo, se someten a los jueces de la ciudad de Lima."],
  ];
}

export function contratoPdf(lic = {}, opts = {}) {
  const ahora = fechaLarga(opts.ahora) || fechaLarga(new Date());
  const paginas = [];
  let y = 0;
  const pag = () => paginas[paginas.length - 1];
  const nueva = () => {
    paginas.push([]);
    y = ALTO_PAG - MARGEN;
  };
  const asegurar = (h) => {
    if (y - h < PIE) nueva();
  };
  const espacio = (h) => {
    if (pag().length) y -= h;
  };
  const texto = (x, yy, f, tam, s, color = "0 g") =>
    `${color} BT /${f} ${num(tam)} Tf ${num(x)} ${num(yy)} Td ${literal(s)} Tj ET\n`;
  const parrafo = (s, f, tam, color = "0 g", x = MARGEN, ancho = ANCHO, alto = tam * 1.35) => {
    for (const l of envolver(s, f, tam, ancho)) {
      asegurar(alto);
      pag().push(texto(x, y - tam, f, tam, l, color));
      y -= alto;
    }
  };
  const caja = (lineas, fondo, borde, color, f = "F2") => {
    const h = lineas.length * 13 + 12;
    asegurar(h);
    const r = `${num(MARGEN)} ${num(y - h)} ${num(ANCHO)} ${num(h)} re`;
    pag().push(`${fondo} rg ${r} f ${borde} RG 0.75 w ${r} S\n`);
    lineas.forEach((l, k) => pag().push(texto(MARGEN + 10, y - 16 - k * 13, f, 10, l, color)));
    y -= h;
  };

  // Banda y encabezado.
  nueva();
  pag().push(`${VERDE} rg 0 ${num(ALTO_PAG - BANDA)} ${num(ANCHO_PAG)} ${BANDA} re f\n`);
  pag().push(texto(MARGEN, ALTO_PAG - BANDA / 2 - 4, "F2", 11, "SHINAN · CONTRATO DE LICENCIA DE USO DE DISEÑO", "1 g"));
  const generado = `Generado el ${ahora}`;
  pag().push(texto(ANCHO_PAG - MARGEN - medir(generado, "F1", 9), ALTO_PAG - BANDA / 2 - 3, "F1", 9, generado, "1 g"));
  y = ALTO_PAG - BANDA - 24;

  parrafo("Contrato de licencia de uso de diseño", "F2", 22, "0 g", MARGEN, ANCHO, 26);
  espacio(2);
  parrafo(`${lic.titulo || "Diseño"} · código ${lic.codigo || "pendiente"}`, "F1", 11, "0.4 g");
  espacio(10);
  if (lic.simulado || opts.ejemplo) {
    caja(
      envolver("EJEMPLO · DATOS SIMULADOS · SIN VALIDEZ LEGAL. Este documento muestra la forma del contrato; la licencia no existe.", "F2", 10, ANCHO - 20),
      "0.98 0.92 0.89", OXIDO, `${OXIDO} rg`,
    );
    espacio(12);
  }

  // Partes.
  parrafo("REUNIDOS", "F2", 10, `${VERDE} rg`);
  espacio(2);
  const partes = [
    `De una parte, ${lic.colectivo || "el colectivo titular"}${lic.pueblo ? ", del pueblo " + lic.pueblo : ""}${lic.region ? ", con sede en " + lic.region + ", Perú" : ""}, representado por su representante acreditado ante SHINAN, en adelante el LICENCIANTE.`,
    `De otra parte, ${lic.empresa || "la empresa licenciataria"}, en adelante la LICENCIATARIA.`,
    "Interviene SHINAN como plataforma que registra la autorización, custodia el expediente y verifica la licencia. SHINAN no es titular del diseño ni parte cedente.",
  ];
  partes.forEach((p, i) => {
    if (i) espacio(5);
    parrafo(p, "F1", 10);
  });

  // Clausulas.
  for (const [titulo, cuerpo] of clausulas(lic, opts)) {
    asegurar(12 + 16 + 28);
    espacio(12);
    pag().push(texto(MARGEN, y - 11, "F2", 11, titulo, `${VERDE} rg`));
    y -= 16;
    parrafo(cuerpo, "F1", 10);
  }

  // Firmas: tres bloques, se mantienen juntos en la misma pagina.
  const firmas = [
    ["Por el LICENCIANTE", `Representante acreditado de ${lic.colectivo || "el colectivo"}`],
    ["Autora del diseño", "Conformidad de la autora"],
    ["Por la LICENCIATARIA", lic.empresa || "Representante legal"],
  ];
  asegurar(24 + 90);
  espacio(24);
  parrafo("En señal de conformidad, las partes firman este contrato.", "F1", 10, "0.3 g");
  y -= 46;
  const col = (ANCHO - 2 * 18) / 3;
  firmas.forEach(([rol, quien], k) => {
    const x = MARGEN + k * (col + 18);
    pag().push(`0.3 G 0.6 w ${num(x)} ${num(y)} m ${num(x + col)} ${num(y)} l S\n`);
    pag().push(texto(x, y - 13, "F2", 9, rol));
    envolver(quien, "F1", 9, col).slice(0, 2).forEach((l, j) => pag().push(texto(x, y - 25 - j * 11, "F1", 9, l, "0.4 g")));
  });
  y -= 50;
  if (opts.verificacion) {
    espacio(10);
    parrafo(`Verificación pública: ${opts.verificacion}`, "F1", 9, "0.35 g");
  }

  // Pie.
  const total = paginas.length;
  paginas.forEach((ops, i) => {
    const pie = `SHINAN · Contrato de licencia ${lic.codigo || ""} · página ${i + 1} de ${total}`;
    ops.push(texto(MARGEN, 34, "F1", 8, pie, "0.45 g"));
  });

  // Serializacion (igual que dossier.js, sin imagen).
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    null,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
  ];
  const recursos = "<< /Font << /F1 3 0 R /F2 4 0 R >> >>";
  const kids = [];
  for (const ops of paginas) {
    const contenido = ops.join("");
    const n = objs.length + 1;
    kids.push(`${n} 0 R`);
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(ANCHO_PAG)} ${num(ALTO_PAG)}] /Resources ${recursos} /Contents ${n + 1} 0 R >>`);
    objs.push({ dict: `<< /Length ${contenido.length} >>`, datos: contenido });
  }
  objs[1] = `<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${paginas.length} >>`;
  let out = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
  const offsets = [];
  objs.forEach((o, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n`;
    out += typeof o === "string" ? o + "\n" : o.dict + "\nstream\n" + o.datos + "\nendstream\n";
    out += "endobj\n";
  });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) out += String(off).padStart(10, "0") + " 00000 n \n";
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  const bytes = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
  return bytes;
}

export function contratoBlobUrl(lic, opts) {
  return URL.createObjectURL(new Blob([contratoPdf(lic, opts)], { type: "application/pdf" }));
}
