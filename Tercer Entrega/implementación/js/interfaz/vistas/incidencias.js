// Incidencias de facturación.
import { html, fechaHora, sinTildes, iniciales, porNombre } from '../formato.js';
import { api } from '../../api/api.js';
import { mesActual } from '../entorno.js';
import * as C from '../componentes.js';

export const estado = { filtro: 'todas', busqueda: '' };

export function tablaIncidencias(incidencias, conCliente = true) {
  const filas = incidencias.map(i => html`
    <tr class="click" data-act="abrirIncidencia" data-id="${i.id}">
      <td>${i.id}</td>
      <td>${i.titulo}</td>
      ${conCliente && html`<td>${i.clienteNombre}</td>`}
      <td>${C.etiqueta('prioridad', i.prioridad)}</td>
      <td>${C.etiqueta('incidencia', i.estado)}</td>
      <td>${fechaHora(i.creada)}</td>
      <td>${i.asignadaA ? C.persona(i.asignadaNombre) : html`<span class="muted">Sin asignar</span>`}</td>
    </tr>`);
  const columnas = ['Nº', 'Incidencia', ...(conCliente ? ['Cliente'] : []), 'Prioridad', 'Estado', 'Creada', 'Asignada a'];
  return C.tabla(columnas, filas);
}

function tablaFiltrada() {
  let lista = api.get('/incidencias');
  if (estado.filtro !== 'todas') lista = lista.filter(i => i.estado === estado.filtro);
  const q = sinTildes(estado.busqueda);
  if (q) lista = lista.filter(i => sinTildes(`${i.id} ${i.titulo} ${i.clienteNombre}`).includes(q));
  if (!lista.length) return C.vacio('Sin resultados', 'Prueba con otro filtro o búsqueda.');
  return tablaIncidencias([...lista].sort((a, b) => b.creada.localeCompare(a.creada)));
}

function vistaIncidencias() {
  const todas = api.get('/incidencias');
  const abiertas = todas.filter(i => i.estado === 'abierta');
  const enCurso = todas.filter(i => i.estado === 'curso');
  const resueltasMes = todas.filter(i => ['resuelta', 'cerrada'].includes(i.estado) && i.resueltaEn?.startsWith(mesActual()));
  const opciones = [['todas', 'Todas'], ['abierta', 'Abiertas'], ['curso', 'En curso'], ['resuelta', 'Resueltas'], ['cerrada', 'Cerradas']];

  return html`
    ${C.cabecera('Incidencias', 'Problemas de cobro, facturación y suscripciones',
      html`<button class="btn blue" data-act="nuevaIncidencia">${C.icono('plus')}Nueva incidencia</button>`)}
    <div class="stats-row">
      ${C.indicador('Abiertas', abiertas.length, C.marca('flat', `${abiertas.filter(i => !i.asignadaA).length} sin asignar`))}
      ${C.indicador('En curso', enCurso.length, C.marca('flat', `${enCurso.filter(i => i.prioridad === 'alta').length} de prioridad alta`))}
      ${C.indicador('Resueltas este mes', resueltasMes.length, C.marca('up', 'cerradas o resueltas'))}
    </div>
    <div class="card">
      <div class="toolbar">
        ${C.filtros('incidencias', estado.filtro, opciones)}
        <div class="spacer"></div>
        ${C.cajaBusqueda('incidencias', estado.busqueda, 'Buscar incidencia…')}
      </div>
      <div id="tabla">${tablaFiltrada()}</div>
    </div>`;
}

const opcionesAsignar = () => [['', 'Sin asignar'], ...api.get('/usuarios/directorio').filter(u => u.activo).map(u => [u.id, u.nombre])];

function nuevaIncidencia({ id } = {}) {
  const clientes = [...api.get('/clientes')].sort(porNombre);
  const cliente = clientes.find(c => c.id === id) || clientes[0];

  C.modal({
    titulo: 'Nueva incidencia', boton: 'Crear incidencia',
    cuerpo: html`
      ${C.campo('Título', 'titulo', '', { required: true })}
      <div class="frow">
        ${C.selector('Cliente', 'cliente', clientes.map(c => [c.id, c.nombre]), cliente.id)}
        ${C.selector('Prioridad', 'prioridad', C.opcionesEstado('prioridad'), 'media')}
      </div>
      ${C.selector('Asignar a', 'asignada', opcionesAsignar(), cliente.responsable)}
      ${C.areaTexto('Descripción', 'desc')}`,
    alEnviar: d => {
      const creada = C.intentar(() => api.post('/incidencias', {
        titulo: d.titulo, desc: d.desc, clienteId: d.cliente, prioridad: d.prioridad, asignadaA: d.asignada,
      }));
      if (creada === false) return false;
      C.confirmarCambio(`Incidencia ${creada.id} creada`);
    },
  });
}

function abrirIncidencia({ id }) {
  const i = api.get('/incidencias').find(x => x.id === id);
  const comentarios = [...i.comentarios].reverse().map(m => html`
    <div class="msg">
      <div class="avatar">${iniciales(m.porNombre)}</div>
      <div>${m.texto}<small>${m.porNombre} · ${fechaHora(m.fecha)}</small></div>
    </div>`);

  C.modal({
    titulo: `${i.id} · ${i.titulo}`, ancho: true, boton: 'Guardar cambios',
    cuerpo: html`
      <p>${C.enlaceCliente(i.clienteId, i.clienteNombre)} · creada ${fechaHora(i.creada)}</p>
      ${i.desc && html`<div class="note">${i.desc}</div>`}
      <div class="frow3 iguales">
        ${C.selector('Estado', 'estado', C.opcionesEstado('incidencia'), i.estado)}
        ${C.selector('Prioridad', 'prioridad', C.opcionesEstado('prioridad'), i.prioridad)}
        ${C.selector('Asignada a', 'asignada', opcionesAsignar(), i.asignadaA || '')}
      </div>
      ${C.areaTexto('Añadir comentario', 'comentario', '', 2)}
      ${comentarios.length > 0 && html`<div class="thread">${comentarios}</div>`}`,
    alEnviar: d => {
      const guardada = C.intentar(() => api.put('/incidencias/' + id, {
        estado: d.estado, prioridad: d.prioridad, asignadaA: d.asignada, comentario: d.comentario,
      }));
      if (guardada === false) return false;
      C.confirmarCambio(guardada.cambiado ? 'Incidencia actualizada' : '');
    },
  });
}

export default {
  vistas: { incidencias: vistaIncidencias },
  tablas: { incidencias: tablaFiltrada },
  acciones: { nuevaIncidencia, abrirIncidencia },
};
