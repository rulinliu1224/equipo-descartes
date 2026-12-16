// "Hoy" está fijado en los datos para que la demo sea siempre igual; la hora avanza desde el arranque.
import { baseDatos } from './base-datos.js';
import { aISO, aFecha, dos } from './fechas.js';

const ARRANQUE = Date.now();

const ahora = () => new Date(aFecha(baseDatos.db.hoy).getTime() + (Date.now() - ARRANQUE));

export const hoy = () => baseDatos.db.hoy.slice(0, 10);
export const mesActual = () => baseDatos.db.hoy.slice(0, 7);
export const horaActual = () => ahora().getHours();

export function ahoraISO() {
  const d = ahora();
  return `${aISO(d)}T${dos(d.getHours())}:${dos(d.getMinutes())}`;
}
