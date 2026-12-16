// Texto seguro para el HTML. Las fechas, el dinero y los números vienen de js/comun.
export * from '../comun/fechas.js';
export * from '../comun/numeros.js';
export { dinero, dineroCorto } from '../comun/dinero.js';

// html`...` escapa todo lo que se inserta, salvo otro html`...`.
class Html {
  constructor(texto) { this.texto = texto; }
  toString() { return this.texto; }
}

export const esc = valor => String(valor ?? '').replace(/[&<>"']/g,
  c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function insertar(valor) {
  if (valor === null || valor === undefined || valor === false) return '';
  if (Array.isArray(valor)) return valor.map(insertar).join('');
  if (valor instanceof Html) return valor.texto;
  return esc(valor);
}

export const html = (partes, ...valores) =>
  new Html(partes.reduce((texto, parte, i) => texto + parte + (i < valores.length ? insertar(valores[i]) : ''), ''));

export const capital = texto => texto[0].toUpperCase() + texto.slice(1);
export const porNombre = (a, b) => a.nombre.localeCompare(b.nombre, 'es');

export const iniciales = nombre => String(nombre)
  .replace(/[^\p{L} ]/gu, '')
  .split(/\s+/)
  .filter(Boolean)
  .slice(0, 2)
  .map(palabra => palabra[0].toUpperCase())
  .join('');
