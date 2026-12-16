// Números y textos. Una única regla de redondeo para todos los importes (NFR12).
export const redondear = n => Math.round(n * 100) / 100;
export const aNumero = texto => parseFloat(String(texto).replace(',', '.')) || 0;
export const conComa = n => String(n).replace('.', ',');
export const sumar = (lista, valor) => lista.reduce((total, x) => total + valor(x), 0);
export const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
export const sinTildes = texto => String(texto ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export const conCeros = n => String(n).padStart(4, '0');

/* Identificadores */
export function nuevoId(prefijo, lista) {
  const numeros = lista.map(x => parseInt(x.id.slice(prefijo.length)) || 0);
  return prefijo + (Math.max(0, ...numeros) + 1);
}

export const idAleatorio = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
