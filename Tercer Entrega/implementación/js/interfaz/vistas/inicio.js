// Panel de inicio. Las cifras las calcula el servidor; aquí solo se dibujan.
import { html, dinero, dineroCorto, fecha, fechaHora, mesLargo, plural, conComa } from '../formato.js';
import { api } from '../../api/api.js';
import { esAdmin, sesion } from '../entorno.js';
import * as C from '../componentes.js';

function vistaInicio() {
  const panel = api.get('/panel');
  const { facturado, variacion, pendientes, enMora, trimestre } = panel;

  const anillo = [
    { nombre: 'Cobradas', n: trimestre.cobradas, color: '#1976fe' },
    { nombre: 'Pendientes', n: trimestre.pendientes, color: '#171717' },
    { nombre: 'En mora', n: trimestre.enMora, color: '#d6453d' },
  ];

  const saludo = panel.hora < 13 ? 'Buenos días' : panel.hora < 20 ? 'Buenas tardes' : 'Buenas noches';
  const botones = html`
    <button class="btn ghost" data-act="exportar" data-lista="facturas">${C.icono('down')}Exportar</button>
    <button class="btn" data-act="nuevaFactura">${C.icono('plus')}Nueva factura</button>`;

  return html`
    ${C.cabecera(`${saludo}, ${sesion.usuario.nombre.split(' ')[0]}`, `Resumen de facturación · ${mesLargo(panel.mes)}`, botones)}

    <div class="kpis">
      ${C.indicador('Facturado este mes', dineroCorto(facturado),
        C.marca(variacion >= 0 ? 'up' : 'down', `${variacion >= 0 ? '↑' : '↓'} ${conComa(Math.abs(variacion))} %`), 'vs. mes anterior')}
      ${C.indicador('Pendiente de cobro', dineroCorto(pendientes.total),
        C.marca('flat', plural(pendientes.n, 'factura', 'facturas')), 'dentro de plazo')}
      ${C.indicador('En mora', dineroCorto(enMora.total),
        C.marca(enMora.n ? 'down' : 'up', plural(enMora.clientes, 'cliente', 'clientes')), plural(enMora.n, 'factura vencida', 'facturas vencidas'))}
      ${C.indicador('Clientes activos', panel.clientesActivos,
        C.marca('up', `↑ ${panel.altas}`), 'altas este mes')}
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-h"><h3>Facturación vs. cobros</h3>${C.leyenda}</div>
        <div class="card-b chart-wrap">${C.graficoBarras(panel.barras)}</div>
      </div>
      ${C.tarjeta('Estado de las facturas', html`<div class="donut-wrap">${C.graficoAnillo(anillo, 'últimos 3 meses')}</div>`)}
    </div>

    <div class="grid-3">
      ${facturasRecientes(panel.recientes)}
      ${aprobacionesPendientes(panel.aprobaciones)}
      ${actividadReciente(panel.actividad)}
    </div>`;
}

function facturasRecientes(recientes) {
  const filas = recientes.map(f => html`
    <tr data-href="#/facturas/${f.id}">
      <td>${f.num}</td>
      <td>${C.persona(f.cliente.nombre)}</td>
      <td>${fecha(f.emision)}</td>
      <td class="num">${dinero(f.total)}</td>
      <td>${C.etiqueta('factura', f.estado)}</td>
    </tr>`);

  return html`
    <div class="card">
      <div class="card-h"><h3>Facturas recientes</h3><a href="#/facturas">Ver todas</a></div>
      <div class="card-tabla">${C.tabla(['Nº', 'Cliente', 'Fecha', C.num('Importe'), 'Estado'], filas)}</div>
    </div>`;
}

function aprobacionesPendientes(pendientes) {
  const TITULOS = { factura: 'Emisión de factura', descuento: 'Descuento', tarifa: 'Cambio de tarifa' };

  const lista = html`
    <ul class="list">
      ${pendientes.map(a => html`
        <li>
          <div class="grow"><b>${TITULOS[a.tipo]}</b><span>${a.clienteNombre}</span></div>
          ${esAdmin() ? C.botonesAprobar(a.id) : C.etiqueta('aprobacion', 'pendiente')}
        </li>`)}
    </ul>`;

  return C.tarjeta('Aprobaciones',
    pendientes.length ? lista : C.vacio('Todo al día', 'No hay aprobaciones pendientes.'),
    { extra: html`<a href="#/aprobaciones">Ver</a>` });
}

function actividadReciente(actividad) {
  const lista = html`
    <ul class="list tl">
      ${actividad.map(l => html`
        <li>
          <div class="grow"><b>${l.accion}</b><span>${l.clienteNombre ?? l.usuarioNombre}</span></div>
          <small>${fechaHora(l.fecha)}</small>
        </li>`)}
    </ul>`;

  return C.tarjeta('Actividad', lista, { extra: html`<a href="#/historial">Ver</a>` });
}

export default {
  vistas: { dashboard: vistaInicio },
};
