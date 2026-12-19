// Datos de la demostracion en vivo de los tres roles.
//
// Un solo caso visto desde tres lados: la comunidad Taller del rio, su
// representante, una artesana que registro un diseño, y la empresa que lo
// quiere licenciar. Las tres paginas de rol leen de aqui, asi que cuando en
// la pantalla del comprador se ve una contraoferta de S/ 3200, en la de la
// artesana se ve LA MISMA, y en la del lider se ve esa solicitud esperando a
// la asamblea. Esa coherencia es lo que hace creible una demo de roles.
//
// Vive en un modulo aparte y no dentro de las vistas a proposito: ninguna de
// estas cifras debe acabar dentro de un modulo que calcula plazos o importes.

export const AHORA = new Date("2026-12-19T12:00:00Z");
export const dias = (n) => new Date(AHORA.getTime() + n * 86400000);
const fecha = (n) => dias(n).toISOString().slice(0, 10);

export const COMUNIDAD = {
  nombre: "Taller del río",
  pueblo: "Shipibo-konibo",
  region: "Ucayali",
  entidad: "Asociación de artesanas del Alto Ucayali",
  partida: "11078452",
  bdpi: "SHI-0147",
  acreditada: fecha(-284),
  poderes_hasta: fecha(451),
  acta: "001-2026",
};

// Los integrantes que el lider administra. `estado` es lo que decide si la
// persona puede registrar diseños a nombre de la comunidad.
export const INTEGRANTES = [
  {
    id: "566bac16-59d6-4d74-a668-75a67a5d7610",
    nombre: "Inés Artesana",
    oficio: "Bordado y telar",
    estado: "aprobada",
    desde: fecha(-240),
    disenos: 3,
  },
  {
    id: "c41d8e7a-2b60-4f93-9a15-7d3e8c0f4b29",
    nombre: "Rosa Delegada",
    oficio: "Representante · firma las licencias",
    estado: "aprobada",
    desde: fecha(-284),
    disenos: 0,
  },
  {
    id: "8f2a5c91-6d34-4e17-b508-1c9f7a2e63d4",
    nombre: "Luzmila Ramírez",
    oficio: "Pintura en corteza",
    estado: "aprobada",
    desde: fecha(-96),
    disenos: 2,
  },
  {
    id: "2e7b94f3-8a15-4c62-9d07-5b3e1f8a7c60",
    nombre: "Teresa Vásquez",
    oficio: "Cerámica y diseño",
    estado: "pendiente",
    desde: fecha(-6),
    disenos: 0,
  },
];

// Los diseños de la artesana que protagoniza la demo (Inés). `ruta` son los
// cuatro datos que lee rutaDe(): cultural "green" es verde, framework es
// { anchor, current } y status pending/approved/rejected.
export const MIS_DISENOS = [
  {
    id: "3f6a1c20-8e14-4a7b-9d02-5c1b7e4a9f31",
    titulo: "Kené de agua alta",
    tecnica: "Bordado",
    foto: "/t0.webp",
    ruta: {
      status: "approved",
      cultural: "green",
      consent: true,
      framework: { anchor: true, current: true },
      desde: fecha(-118),
    },
    licencias: 1,
    negociando: 1,
  },
  {
    id: "a1d93b74-2f55-4c18-8b6e-0d7429ac5e62",
    titulo: "Trama de la quebrada",
    tecnica: "Tejido",
    foto: "/t1.webp",
    ruta: {
      status: "approved",
      cultural: "green",
      consent: true,
      framework: { anchor: false, current: true },
      desde: fecha(-61),
    },
    licencias: 0,
    negociando: 0,
  },
  {
    id: "7d4e2b90-3c81-45a6-8f29-0e6b1d5c8a37",
    titulo: "Ojo del yacumama",
    tecnica: "Pintura",
    foto: "/t2.webp",
    ruta: {
      status: "pending",
      cultural: "amber",
      consent: true,
      framework: null,
      desde: fecha(-9),
    },
    licencias: 0,
    negociando: 0,
  },
];

// --- El caso de negociacion, el mismo para los dos lados ----------------
export const SOLICITUD = {
  id: "9c2f7a18-45be-4d31-8a07-6e1f0b93c7d2",
  negociacion: "contrapropuesta",
  title: "Kené de agua alta",
  design_id: "3f6a1c20-8e14-4a7b-9d02-5c1b7e4a9f31",
  company: "Atelier Mapacho SAC",
  collective: COMUNIDAD.nombre,
};

export const RONDAS = [
  {
    id: 1,
    numero: 1,
    lado: "comprador",
    fee: 1800,
    units: 400,
    months: 18,
    territorio: "global",
    soportes: ["prenda", "empaque"],
    derivada: true,
    nota: "Colección cápsula de 400 prendas para tienda propia y exportación.",
    creada: dias(-21),
    vence: dias(-7),
    resultado: "contraofertada",
  },
  {
    id: 2,
    numero: 2,
    lado: "colectivo",
    fee: 3200,
    units: 400,
    months: 12,
    territorio: "nacional",
    soportes: ["prenda"],
    derivada: false,
    nota: "La asamblea acepta el volumen, pero no el uso mundial ni la obra derivada. Doce meses y venta en Perú.",
    creada: dias(-9),
    vence: dias(19),
    resultado: "abierta",
  },
];

export const MENSAJES = [
  {
    id: 11,
    lado: "colectivo",
    cuerpo:
      "Lo vemos en la asamblea del sábado. El empaque sí, la publicidad la tenemos que hablar.",
    creado: dias(-16),
  },
  {
    id: 12,
    lado: "comprador",
    cuerpo:
      "Sin problema. Si hace falta subimos el importe, lo que no podemos mover es la fecha de producción.",
    creado: dias(-14),
  },
];

// Lo que la asamblea fijo y la cotizacion no puede cruzar. Con estos valores
// la ronda 1 queda por debajo del minimo y por encima del plazo, que es justo
// lo que la vista tiene que saber avisar.
export const MARCO = { min_fee: 2000, max_months: 12, sublicense: false };
