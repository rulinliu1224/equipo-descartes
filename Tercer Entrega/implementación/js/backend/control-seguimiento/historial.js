// Historial: registro de todo lo que ocurre. Es el observador al que avisan facturas, aprobaciones e incidencias.
import { baseDatos } from '../../comun/base-datos.js';
import { contexto } from '../../comun/contexto.js';
import { ahoraISO } from '../../comun/reloj.js';
import { sinTildes } from '../../comun/numeros.js';

function tipoDe(accion) {
  const texto = sinTildes(accion);
  if (/solicit|aprob|rechaz/.test(texto)) return 'aprobacion';
  if (/incidencia/.test(texto)) return 'incidencia';
  if (/factura|pago|recordatorio|borrador|cobr/.test(texto)) return 'facturacion';
  if (/suscrip|plan|tarifa|descuento|baja|reactiv|paus|reanud|alta/.test(texto)) return 'suscripcion';
  return 'datos';
}

export class Historial {
  registrar(accion, clienteId = null, { usuarioId = contexto.usuario?.id ?? null, tipo = tipoDe(accion) } = {}) {
    baseDatos.db.log.unshift({ fecha: ahoraISO(), usuarioId, accion, clienteId, tipo });
  }

  // ObservadorEvento
  actualizar(origen, { accion, clienteId, opciones }) {
    this.registrar(accion, clienteId, opciones);
  }

  // alcance: { verTodo, usuarioId, clienteIds }. Un operativo solo ve lo suyo.
  visibles({ verTodo, usuarioId, clienteIds }) {
    return baseDatos.db.log.filter(l => verTodo || l.usuarioId === usuarioId || clienteIds.has(l.clienteId));
  }

  deCliente(clienteId) { return baseDatos.db.log.filter(l => l.clienteId === clienteId); }

  cambiosDeParametros(n) { return baseDatos.db.log.filter(l => l.accion.startsWith('Parámetro')).slice(0, n); }
}

export const historial = new Historial();
