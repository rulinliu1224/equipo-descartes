// Solicitudes que necesitan el visto bueno de un administrador.
import { html, fechaHora } from '../formato.js';
import { api } from '../../api/api.js';
import { esAdmin } from '../entorno.js';
import * as C from '../componentes.js';

function fila(a, botones) {
  return html`
    <li>
      <div class="grow">
        <b>${a.detalle}</b>
        <span>${C.enlaceCliente(a.clienteId, a.clienteNombre)} · solicitado por ${a.solicitadaPorNombre} · ${fechaHora(a.fecha)}${a.resueltaPor && ` · resuelto por ${a.resueltaPorNombre}`}</span>
      </div>
      ${C.etiqueta('aprobacion', a.estado)}${botones}
    </li>`;
}

function vistaAprobaciones() {
  const todas = api.get('/aprobaciones');
  const pendientes = todas.filter(a => a.estado === 'pendiente');
  const resueltas = todas.filter(a => a.estado !== 'pendiente');
  const subtitulo = esAdmin() ? 'Cambios pendientes de un administrador' : 'Tus solicitudes enviadas a un administrador';

  return html`
    ${C.cabecera('Aprobaciones', subtitulo)}
    ${C.tarjeta(`Pendientes (${pendientes.length})`, pendientes.length
      ? html`<ul class="list">${pendientes.map(a => fila(a, esAdmin() && C.botonesAprobar(a.id)))}</ul>`
      : C.vacio('Todo al día', 'No hay solicitudes pendientes.'))}
    ${C.tarjeta('Historial', resueltas.length
      ? html`<ul class="list">${resueltas.map(a => fila(a, ''))}</ul>`
      : C.vacio('Aún no hay solicitudes resueltas'), { clase: 'mt14' })}`;
}

function resolver({ id, valor }) {
  if (C.intentar(() => api.post(`/aprobaciones/${id}/resolucion`, { valor })) === false) return;
  C.confirmarCambio(valor === 'aprobada' ? 'Solicitud aprobada y aplicada' : 'Solicitud rechazada');
}

export default {
  vistas: { aprobaciones: vistaAprobaciones },
  acciones: { resolver },
};
