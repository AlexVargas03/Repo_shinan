# Encargo 07 · Panel del colectivo · ESQUEMA

**Ola D · en paralelo con 08 · depende de 04**

> Esquema, no encargo final.

## Objetivo

Que una comunidad vea su propia situación sin tener que preguntársela a nadie:
qué diseños tiene registrados y en qué nivel, qué licencias están vivas y hasta
cuándo, cuánto se ha cobrado y cuánto está pendiente, qué solicitudes esperan
respuesta de la asamblea.

Esto es lo que convierte la plataforma en algo que la comunidad usa, en lugar de
algo que le pasa. Mientras el estado solo lo vea el administrador, la asimetría
sigue ahí.

## Archivos propios

`panelcolectivo.js` · `PanelColectivoView.jsx` · `panelcolectivo.css` ·
`panelcolectivo.test.js`

Solo lectura: no debería hacer falta migración.

## Alcance

- Resumen: diseños por nivel de ficha, licencias activas, ingresos por periodo,
  solicitudes pendientes con su plazo.
- Cada licencia con su sello verificable, enlazando a la ficha pública.
- **Funciona en un teléfono con mala señal.** Es el requisito que manda. Pocas
  peticiones, datos cacheados, y que se entienda sin tablas anchas. La PWA ya
  tiene IndexedDB y cola offline: úsalas.
- Lenguaje llano. Nada de "preimagen", "hoja" ni "raíz de Merkle" en la interfaz
  de la comunidad. Lo verificable se dice como "autorización publicada el 3 de
  marzo, comprobada".
