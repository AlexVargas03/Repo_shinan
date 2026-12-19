// Dossier en PDF de una propuesta de diseño, para que el consejo la revise.
//
// Por que un generador propio y no una libreria: el consejo revisa en
// asamblea, muchas veces sin conexion, y la PWA ya funciona offline. Una
// libreria de PDF pesa mas que toda la app. Lo que el consejo necesita son
// una o dos hojas A4 con la foto, los datos y el relato de la autora: texto
// en Helvetica (fuente estandar, no se incrusta), una banda de color y, si
// la hay, la foto JPEG copiada tal cual con DCTDecode. Eso cabe aqui.
//
// Regla de bytes: el archivo se arma como lista de trozos (cadenas binarias
// de un byte por caracter, o Uint8Array para la foto) y los offsets de la
// tabla xref se cuentan en bytes, nunca en caracteres JavaScript. Los textos
// van en WinAnsi (cp1252), que es lo que Helvetica sin incrustar entiende.

const ANCHO_PAG = 595.28;
const ALTO_PAG = 841.89;
const MARGEN = 56;
const ANCHO = ANCHO_PAG - 2 * MARGEN;
const BANDA = 72;
const PIE = MARGEN + 16; // el cuerpo no baja de aqui: deja sitio al pie
const VERDE = "0.141 0.310 0.255";
const FOTO_MAX = { ancho: ANCHO, alto: 300 };

const MESES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

const ESTADOS = {
  observed: "En observación",
  approved: "Autorizada",
  rejected: "Rechazada",
};

// Anchos AFM de Helvetica (F1) y Helvetica-Bold (F2), codigos 32..126 en
// WinAnsi (39 es quotesingle, 96 es grave). Fuera de ese rango se toma el
// ancho de la letra base tras NFD (é → e) y, si no hay, 556: el ancho de una
// minuscula tipica. Sin esto no hay forma de partir lineas sin navegador.
const AFM = {
  F1: "278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584",
  F2: "278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584",
};
export const ANCHOS = Object.fromEntries(
  Object.entries(AFM).map(([f, s]) => [f, s.split(" ").map(Number)]),
);

// cp1252 0x80-0x9F: lo que Latin-1 deja vacio y Windows rellena con comillas
// tipograficas, guiones largos, puntos suspensivos y el euro. "\0" marca los
// huecos sin asignar.
const ALTOS =
  "\u20AC\0\u201A\u0192\u201E\u2026\u2020\u2021\u02C6\u2030\u0160\u2039\u0152\0\u017D\0" +
  "\0\u2018\u2019\u201C\u201D\u2022\u2013\u2014\u02DC\u2122\u0161\u203A\u0153\0\u017E\u0178";
const MAPA = new Map();
for (let i = 0; i < ALTOS.length; i++)
  if (ALTOS[i] !== "\0") MAPA.set(ALTOS[i], 0x80 + i);

// Texto JavaScript → cadena binaria cp1252 (un byte por caracter). Lo que no
// existe en cp1252 sale como "?": mejor un signo visible que un byte roto.
// Los controles se vuelven espacio para no emitir saltos crudos en un literal.
export function cp1252(s) {
  let out = "";
  for (const ch of String(s).normalize("NFC")) {
    const c = ch.codePointAt(0);
    if (c < 32) out += " ";
    else if (c < 128 || (c >= 0xa0 && c <= 0xff)) out += String.fromCharCode(c);
    else out += MAPA.has(ch) ? String.fromCharCode(MAPA.get(ch)) : "?";
  }
  return out;
}

const literal = (s) => "(" + cp1252(s).replace(/[\\()]/g, "\\$&") + ")";
const num = (v) => String(Math.round(v * 100) / 100);

// Puntuacion fuera de ASCII que no se descompone con NFD y cuyo ancho real
// esta lejos de 556 (la raya y los puntos suspensivos miden 1000). Sin esto
// las lineas con rayas se median cortas y se salian del margen.
const ESPECIALES = {
  F1: { "\u2014": 1000, "\u2013": 556, "\u2026": 1000, "\u201c": 333, "\u201d": 333, "\u2018": 222, "\u2019": 222, "\u2022": 350, "\u00ab": 556, "\u00bb": 556, "\u00bf": 611, "\u00a1": 333, "\u20ac": 556, "\u00b7": 278, "\u00b0": 400 },
  F2: { "\u2014": 1000, "\u2013": 556, "\u2026": 1000, "\u201c": 500, "\u201d": 500, "\u2018": 278, "\u2019": 278, "\u2022": 350, "\u00ab": 556, "\u00bb": 556, "\u00bf": 611, "\u00a1": 333, "\u20ac": 556, "\u00b7": 278, "\u00b0": 400 },
};
const anchoDe = (ch, tabla) => {
  let c = ch.codePointAt(0);
  if (c < 32 || c > 126) {
    const esp = (tabla === ANCHOS.F2 ? ESPECIALES.F2 : ESPECIALES.F1)[ch];
    if (esp) return esp;
    const b = ch.normalize("NFD").codePointAt(0);
    c = b >= 32 && b <= 126 ? b : -1;
  }
  return c < 0 ? 556 : tabla[c - 32];
};

// Ancho en puntos de un texto en la fuente F1 o F2 al tamano dado.
export function medir(s, fuente, tam) {
  const tabla = ANCHOS[fuente];
  let w = 0;
  for (const ch of String(s)) w += anchoDe(ch, tabla);
  return (w * tam) / 1000;
}

// Parte un parrafo en lineas que caben en 'ancho'. Una palabra mas ancha que
// la linea (un hash, una URL) se parte por letras en vez de desbordar.
export function envolver(texto, fuente, tam, ancho) {
  const lineas = [];
  let linea = "";
  for (const palabra of String(texto).trim().split(/\s+/).filter(Boolean)) {
    const junto = linea ? linea + " " + palabra : palabra;
    if (medir(junto, fuente, tam) <= ancho) {
      linea = junto;
      continue;
    }
    if (linea) lineas.push(linea);
    linea = "";
    for (const ch of palabra) {
      if (linea && medir(linea + ch, fuente, tam) > ancho) {
        lineas.push(linea);
        linea = "";
      }
      linea += ch;
    }
  }
  if (linea) lineas.push(linea);
  return lineas;
}

// "19 de diciembre de 2026", o null si no hay fecha valida.
export function fechaLarga(v) {
  if (!v) return null;
  const d = v instanceof Date ? v : new Date(v);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`;
}

// Lee el marcador SOF del JPEG (ancho, alto, componentes) sin decodificarlo:
// el visor PDF decodifica (DCTDecode); aqui solo se copian los bytes. Se
// aceptan SOF0, SOF1 y SOF2 (baseline, extendido, progresivo), que son los
// que DCTDecode garantiza.
export function jpegInfo(bytes) {
  if (!bytes || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < bytes.length) {
    if (bytes[i] !== 0xff) return null;
    const m = bytes[i + 1];
    if (m === 0xff) {
      i++;
      continue;
    }
    if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) {
      i += 2;
      continue;
    }
    if (m === 0xda || m === 0xd9) return null;
    if (m === 0xc0 || m === 0xc1 || m === 0xc2)
      return {
        alto: (bytes[i + 5] << 8) | bytes[i + 6],
        ancho: (bytes[i + 7] << 8) | bytes[i + 8],
        comps: bytes[i + 9],
      };
    i += 2 + ((bytes[i + 2] << 8) | bytes[i + 3]);
  }
  return null;
}

// Solo un data URL JPEG se incrusta; un PNG o una ruta (/t1.webp) necesitarian
// recodificar y eso ya no es un generador sin dependencias.
function fotoJpeg(photo) {
  const s = String(photo || "");
  const coma = s.indexOf(",");
  if (coma < 0) return null;
  const cab = s.slice(0, coma);
  if (!/^data:image\/jpe?g/i.test(cab) || !/;base64/i.test(cab)) return null;
  try {
    const bin = atob(s.slice(coma + 1).replace(/\s/g, ""));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const info = jpegInfo(bytes);
    if (!info || !info.ancho || !info.alto || ![1, 3, 4].includes(info.comps)) return null;
    return { bytes, ...info };
  } catch {
    return null;
  }
}

const parrafos = (s) =>
  String(s || "")
    .split(/\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean);

// Nombre de archivo: minusculas ascii, sin acentos, guiones entre palabras.
export function dossierFileName(design) {
  const slug = String((design && design.title) || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `propuesta-${slug || "sin-titulo"}.pdf`;
}

export function dossierPdf(design, opts = {}) {
  const d = design || {};
  const autora = opts.autora || "Autora de la comunidad";
  const clasificacion =
    opts.clasificacion || "Verde · declarada por la autora como obra de uso público";
  const ahora = fechaLarga(opts.ahora) || fechaLarga(new Date());
  const titulo = String(d.title || "").trim() || "Propuesta sin título";
  const foto = fotoJpeg(d.photo);

  // Cursor de maquetacion: 'y' es el borde superior del espacio libre. Cada
  // pagina es una lista de operadores de contenido (cadenas binarias).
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
  // Separacion vertical, salvo al inicio de una pagina nueva.
  const espacio = (h) => {
    if (pag().length) y -= h;
  };
  const texto = (x, yy, f, tam, s, color = "0 g") =>
    `${color} BT /${f} ${num(tam)} Tf ${num(x)} ${num(yy)} Td ${literal(s)} Tj ET\n`;
  const parrafo = (s, f, tam, color = "0 g", x = MARGEN, ancho = ANCHO, alto = tam * 1.3) => {
    for (const l of envolver(s, f, tam, ancho)) {
      asegurar(alto);
      pag().push(texto(x, y - tam, f, tam, l, color));
      y -= alto;
    }
  };
  // Un titulo de seccion nunca queda solo al pie: exige sitio para dos lineas.
  const seccion = (s) => {
    asegurar(12 + 17 + 26);
    espacio(12);
    pag().push(texto(MARGEN, y - 12, "F2", 12, s, `${VERDE} rg`));
    y -= 17;
  };

  // 1. Banda superior, solo en la primera pagina.
  nueva();
  pag().push(`${VERDE} rg 0 ${num(ALTO_PAG - BANDA)} ${num(ANCHO_PAG)} ${BANDA} re f\n`);
  pag().push(
    texto(MARGEN, ALTO_PAG - BANDA / 2 - 4, "F2", 11, "SHINAN · PROPUESTA DE DISEÑO PARA EL CONSEJO", "1 g"),
  );
  const generado = `Generado el ${ahora}`;
  pag().push(
    texto(ANCHO_PAG - MARGEN - medir(generado, "F1", 9), ALTO_PAG - BANDA / 2 - 3, "F1", 9, generado, "1 g"),
  );
  y = ALTO_PAG - BANDA - 24;

  // 2. Titulo y subtitulo.
  parrafo(titulo, "F2", 22, "0 g", MARGEN, ANCHO, 26);
  espacio(3);
  parrafo(`Comunidad: ${d.collective || "no indicada"} · Autora: ${autora}`, "F1", 11, "0.4 g");
  espacio(14);

  // 3. Datos en dos columnas: etiqueta en versalitas grises, valor debajo.
  const datos = [
    ["Técnica", d.technique || "No indicada"],
    ["Región", d.region || "No indicada"],
    ["Fecha de envío", fechaLarga(d.created_at) || "Sin fecha"],
    ["Identificador", d.id || "Sin id"],
    ["Clasificación cultural", clasificacion],
    ["Consentimiento", "La autora autoriza compartir la obra con el consejo para su revisión"],
    ["Relato de voz", d.voice ? "Incluido" : "No incluido"],
  ];
  if (d.price) datos.push(["Precio de referencia", `S/ ${d.price}`]);
  const colAncho = (ANCHO - 20) / 2;
  for (let i = 0; i < datos.length; i += 2) {
    const celdas = datos.slice(i, i + 2).map(([et, val]) => ({
      et: et.toUpperCase(),
      lineas: envolver(String(val), "F1", 10, colAncho),
    }));
    const altoFila = 11 + Math.max(...celdas.map((c) => c.lineas.length)) * 12.5 + 4;
    asegurar(altoFila);
    celdas.forEach((c, k) => {
      const x = MARGEN + k * (colAncho + 20);
      pag().push(texto(x, y - 9, "F2", 9, c.et, "0.45 g"));
      c.lineas.forEach((l, j) => pag().push(texto(x, y - 11 - 10 - j * 12.5, "F1", 10, l)));
    });
    y -= altoFila;
  }

  // 4. Foto, ajustada a la caja y alineada a la izquierda; o el aviso.
  espacio(10);
  if (foto) {
    const esc = Math.min(FOTO_MAX.ancho / foto.ancho, FOTO_MAX.alto / foto.alto);
    const w = foto.ancho * esc;
    const h = foto.alto * esc;
    asegurar(h);
    pag().push(`q ${num(w)} 0 0 ${num(h)} ${num(MARGEN)} ${num(y - h)} cm /Im1 Do Q\n`);
    y -= h;
  } else {
    parrafo("Fotografía disponible en la plataforma", "F1", 10, "0.4 g");
  }

  // 5. Relato.
  seccion("Relato de la autora");
  const relato = parrafos(d.story);
  if (!relato.length) parrafo("La autora no añadió relato escrito.", "F1", 10, "0.4 g");
  relato.forEach((p, i) => {
    if (i) espacio(6);
    parrafo(p, "F1", 10);
  });

  // 6. Que decide el consejo.
  seccion("Qué decide el consejo");
  for (const s of [
    "Autorizar: la obra pasa al catálogo con las condiciones del reglamento de la comunidad.",
    "Dejar en observación: la propuesta vuelve a la autora con una nota; no se publica hasta resolverla.",
    "Rechazar: la obra no se publica; la nota explica el motivo a la autora.",
  ]) {
    envolver(s, "F1", 10, ANCHO - 14).forEach((l, k) => {
      asegurar(13);
      if (!k) pag().push(texto(MARGEN, y - 10, "F1", 10, "•", `${VERDE} rg`));
      pag().push(texto(MARGEN + 14, y - 10, "F1", 10, l));
      y -= 13;
    });
    y -= 3;
  }

  // 7. Estado de la revision, si el consejo ya se pronuncio.
  if (d.review_state) {
    const estado = ESTADOS[d.review_state] || String(d.review_state);
    const cuando = fechaLarga(d.reviewed_at);
    const lineas = envolver(
      `Estado de la revisión: ${estado}${cuando ? " · " + cuando : ""}`,
      "F2", 10, ANCHO - 20,
    );
    const h = lineas.length * 13 + 12;
    espacio(14);
    asegurar(h);
    const caja = `${num(MARGEN)} ${num(y - h)} ${num(ANCHO)} ${num(h)} re`;
    pag().push(`0.93 0.96 0.94 rg ${caja} f ${VERDE} RG 0.75 w ${caja} S\n`);
    lineas.forEach((l, k) => pag().push(texto(MARGEN + 10, y - 16 - k * 13, "F2", 10, l, `${VERDE} rg`)));
    y -= h;
    parrafos(d.review_note).forEach((p, i) => {
      espacio(i ? 6 : 8);
      parrafo(p, "F1", 10, "0.2 g");
    });
  }

  // 8. Pie en todas las paginas. Con un uuid no cabe en una linea de 8 pt:
  // se parte en el separador, nunca a mitad de "página N de M".
  const total = paginas.length;
  paginas.forEach((ops, i) => {
    const marca = "SHINAN · Documento generado para la revisión del consejo de la comunidad";
    const id = `id ${d.id || "sin id"} · página ${i + 1} de ${total}`;
    const pie = `${marca} · ${id}`;
    const lineas = medir(pie, "F1", 8) <= ANCHO ? [pie] : [marca, id];
    lineas.forEach((l, k) => ops.push(texto(MARGEN, 34 + (lineas.length - 1 - k) * 10, "F1", 8, l, "0.45 g")));
  });

  // Objetos: 1 catalogo, 2 paginas, 3 y 4 fuentes, [5 foto], luego por cada
  // pagina su diccionario y su flujo de contenido.
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    null,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
  ];
  if (foto) {
    // Los JPEG CMYK de Adobe vienen invertidos: /Decode los endereza.
    const color =
      foto.comps === 4
        ? "/DeviceCMYK /Decode [1 0 1 0 1 0 1 0]"
        : foto.comps === 1
          ? "/DeviceGray"
          : "/DeviceRGB";
    objs.push({
      dict: `<< /Type /XObject /Subtype /Image /Width ${foto.ancho} /Height ${foto.alto} /ColorSpace ${color} /BitsPerComponent 8 /Filter /DCTDecode /Length ${foto.bytes.length} >>`,
      datos: foto.bytes,
    });
  }
  const recursos = `<< /Font << /F1 3 0 R /F2 4 0 R >>${foto ? " /XObject << /Im1 5 0 R >>" : ""} >>`;
  const kids = [];
  for (const ops of paginas) {
    const contenido = ops.join("");
    const n = objs.length + 1;
    kids.push(`${n} 0 R`);
    objs.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(ANCHO_PAG)} ${num(ALTO_PAG)}] /Resources ${recursos} /Contents ${n + 1} 0 R >>`,
    );
    objs.push({ dict: `<< /Length ${contenido.length} >>`, datos: contenido });
  }
  objs[1] = `<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${paginas.length} >>`;

  // Serializacion: offsets en bytes, xref de entradas de 20 bytes exactos.
  const trozos = [];
  let pos = 0;
  const emitir = (t) => {
    trozos.push(t);
    pos += t.length;
  };
  emitir("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  const offsets = [];
  objs.forEach((o, i) => {
    offsets.push(pos);
    emitir(`${i + 1} 0 obj\n`);
    if (typeof o === "string") emitir(o + "\n");
    else {
      emitir(o.dict + "\nstream\n");
      emitir(o.datos);
      emitir("\nendstream\n");
    }
    emitir("endobj\n");
  });
  const xref = pos;
  emitir(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`);
  for (const off of offsets) emitir(String(off).padStart(10, "0") + " 00000 n \n");
  emitir(`trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  const salida = new Uint8Array(pos);
  let p = 0;
  for (const t of trozos) {
    if (typeof t === "string") for (let i = 0; i < t.length; i++) salida[p++] = t.charCodeAt(i);
    else {
      salida.set(t, p);
      p += t.length;
    }
  }
  return salida;
}

// Solo navegador: URL temporal para abrir el PDF en una pestana o un <a download>.
export function dossierBlobUrl(design, opts) {
  return URL.createObjectURL(new Blob([dossierPdf(design, opts)], { type: "application/pdf" }));
}
