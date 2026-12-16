// Informes de facturación: parámetros, resultados, guardados y exportación. Los cálculos los hace el servidor.
import { html, dinero, dineroCorto, fecha, fechaLarga, plural, conComa, porNombre } from '../formato.js';
import { api } from '../../api/api.js';
import { esAdmin, sesion } from '../entorno.js';
import * as C from '../componentes.js';

const INICIAL = { preset: 'anyo', desde: '', hasta: '', agrupar: 'mes', estado: 'todas', plan: '', cliente: '', resp: '', comparar: false };
let parametros = { ...INICIAL };

const PERIODOS = [['mes', 'Este mes'], ['mes_ant', 'Mes anterior'], ['trim', 'Este trimestre'], ['trim_ant', 'Trimestre anterior'], ['anyo', 'Este año'], ['anyo_ant', 'Año anterior'], ['ult12', 'Últimos 12 meses'], ['custom', 'Personalizado']];
const AGRUPACIONES = [['mes', 'Mes'], ['trimestre', 'Trimestre'], ['cliente', 'Cliente'], ['plan', 'Plan'], ['responsable', 'Responsable']];
const nombreDe = (lista, valor) => lista.find(x => x[0] === valor)[1];
const esTemporal = p => p.agrupar === 'mes' || p.agrupar === 'trimestre';

const calcularInforme = () => api.get('/informes/resultado', { parametros });
const periodo = () => api.get('/informes/periodo', { parametros });

function describir(p) {
  const estado = p.estado !== 'todas' ? ' · ' + C.nombreEstado('factura', p.estado).toLowerCase() : '';
  return `${nombreDe(PERIODOS, p.preset)} · por ${nombreDe(AGRUPACIONES, p.agrupar).toLowerCase()}${estado}`;
}

/* ---------- Resultado ---------- */
// variación respecto al periodo anterior; "subirEsMalo" invierte el color
function variacion(actual, anterior, subirEsMalo = false) {
  if (!anterior) return C.marca('flat', actual ? 'sin datos previos' : '—');
  const pct = Math.round((actual - anterior) / anterior * 1000) / 10;
  const sube = pct >= 0;
  return html`${C.marca(sube !== subirEsMalo ? 'up' : 'down', `${sube ? '↑' : '↓'} ${conComa(Math.abs(pct))} %`)} <small class="gris">vs. periodo anterior</small>`;
}

function cifras({ total, anterior }) {
  const cobrado = total.facturado ? Math.round(total.cobrado / total.facturado * 100) + ' % de lo facturado' : '—';
  const plazo = total.plazo === null ? 'sin pagos' : `plazo medio de pago ${total.plazo} días`;
  const marca = (campo, sinComparar, subirEsMalo) => anterior ? variacion(total[campo], anterior[campo], subirEsMalo) : sinComparar;

  return html`
    <div class="kpis">
      ${C.indicador('Facturado', dineroCorto(total.facturado), marca('facturado', C.marca('flat', plural(total.n, 'factura', 'facturas'))))}
      ${C.indicador('Cobrado', dineroCorto(total.cobrado), marca('cobrado', C.marca('up', cobrado)))}
      ${C.indicador('Pendiente de cobro', dineroCorto(total.pendiente), marca('pendiente', C.marca('flat', 'dentro de plazo'), true))}
      ${C.indicador('Vencido (en mora)', dineroCorto(total.mora), marca('mora', C.marca(total.mora ? 'down' : 'up', plazo), true))}
    </div>`;
}

// barras si se agrupa por tiempo; ranking en los demás casos
function grafico({ grupos }) {
  const agrupado = nombreDe(AGRUPACIONES, parametros.agrupar).toLowerCase();

  if (esTemporal(parametros)) {
    const barras = grupos.map(g => ({ nombre: g.corto, titulo: g.nombre, facturado: g.facturado, cobrado: g.cobrado }));
    return html`
      <div class="card mb14">
        <div class="card-h"><h3>Facturado y cobrado por ${agrupado}</h3>${C.leyenda}</div>
        <div class="card-b chart-wrap">${C.graficoBarras(barras)}</div>
      </div>`;
  }

  const mayor = Math.max(...grupos.map(g => g.facturado), 1);
  const ranking = grupos.slice(0, 8).map(g => html`
    <li>
      <div class="line"><span>${parametros.agrupar === 'cliente' ? C.enlaceCliente(g.clave, g.nombre) : g.nombre}</span><span>${dineroCorto(g.facturado)}</span></div>
      <div class="bar"><i style="width:${Math.round(g.facturado / mayor * 100)}%"></i></div>
    </li>`);
  return C.tarjeta(`Facturado por ${agrupado}`, html`<ul class="rank">${ranking}</ul>`, { clase: 'mb14' });
}

function resumen({ grupos, total }) {
  const titulo = nombreDe(AGRUPACIONES, parametros.agrupar);
  const porcentaje = g => g.facturado ? Math.round(g.cobrado / g.facturado * 100) + ' %' : '—';
  const fila = (nombre, g, clase = '') => html`
    <tr class="${clase}">
      <td>${nombre}</td>
      <td class="num">${g.n}</td>
      <td class="num">${dinero(g.facturado)}</td>
      <td class="num">${dinero(g.cobrado)}</td>
      <td class="num">${dinero(g.pendiente)}</td>
      <td class="num">${g.mora && !clase ? html`<span class="rojo">${dinero(g.mora)}</span>` : dinero(g.mora)}</td>
      <td class="num">${porcentaje(g)}</td>
    </tr>`;
  const columnas = [titulo, ...['Facturas', 'Facturado', 'Cobrado', 'Pendiente', 'Vencido', '% cobro'].map(C.num)];

  return html`
    <div class="card mb14">
      <div class="card-h"><h3>Resumen por ${titulo.toLowerCase()}</h3></div>
      ${C.tabla(columnas, [grupos.map(g => fila(g.nombre, g)), fila('Total', total, 'tot-row')])}
    </div>`;
}

function detalle({ facturas }) {
  const filas = [...facturas].sort((a, b) => b.emision.localeCompare(a.emision)).slice(0, 40).map(f => html`
    <tr data-href="#/facturas/${f.id}">
      <td>${f.num}</td>
      <td>${f.cliente.nombre}</td>
      <td>${fecha(f.emision)}</td>
      <td class="num">${dinero(f.total)}</td>
      <td>${C.etiqueta('factura', f.estado)}</td>
    </tr>`);
  const nota = facturas.length > 40
    ? `Primeras 40 de ${facturas.length} · el CSV las incluye todas`
    : plural(facturas.length, 'factura', 'facturas');

  return html`
    <div class="card">
      <div class="card-h"><h3>Detalle de facturas</h3><span class="muted">${nota}</span></div>
      ${C.tabla(['Nº', 'Cliente', 'Emisión', C.num('Importe'), 'Estado'], filas)}
    </div>`;
}

function resultado() {
  const informe = calcularInforme();
  if (informe.error) return html`<div class="note bad">${informe.error}</div>`;
  if (!informe.facturas.length) return C.vacio('Sin registros para los criterios seleccionados', 'Prueba a ampliar el periodo o a quitar algún filtro.');

  return html`
    <div class="rep-out">
      <p class="rep-title"><b>Informe de facturación</b> · del ${fechaLarga(informe.desde)} al ${fechaLarga(informe.hasta)} · ${plural(informe.total.n, 'factura', 'facturas')}</p>
      ${cifras(informe)}
      ${grafico(informe)}
      ${resumen(informe)}
      ${detalle(informe)}
    </div>`;
}

/* ---------- Pantalla ---------- */
const lista = (clave, etiqueta, opciones) => html`
  <label class="field"><span>${etiqueta}</span><select data-cambio="informe" data-clave="${clave}">${C.opciones(opciones, parametros[clave])}</select></label>`;

const fechaLibre = (clave, etiqueta, porDefecto) => html`
  <label class="field"><span>${etiqueta}</span><input type="date" data-cambio="informe" data-clave="${clave}" value="${parametros[clave] || porDefecto || ''}"></label>`;

function guardados() {
  const visibles = api.get('/informes/guardados');
  const informe = r => html`
    <div class="saved-it">
      <a data-act="abrirInforme" data-id="${r.id}">
        <b>${r.nombre}</b>
        <small>${describir({ ...parametros, ...r.params })}${r.compartido ? ' · equipo' : ' · solo tú'}</small>
      </a>
      ${(r.creadoPor === sesion.usuario.id || esAdmin()) && html`<button title="Eliminar" data-act="borrarInforme" data-id="${r.id}">${C.icono('x', 's14')}</button>`}
    </div>`;

  return C.tarjeta('Informes guardados',
    html`<div class="saved">${visibles.length ? visibles.map(informe) : html`<span class="muted">Aún no has guardado ningún informe.</span>`}</div>`,
    { extra: html`<span class="muted">${plural(visibles.length, 'informe', 'informes')}</span>`, clase: 'mb14' });
}

function formulario() {
  const [desde, hasta] = periodo();
  const clientes = [...api.get('/clientes')].sort(porNombre).map(c => [c.id, c.nombre]);
  const operativos = api.get('/usuarios/directorio').filter(u => u.rol === 'operativo').map(u => [u.id, u.nombre]);
  const planes = api.get('/planes').planes.map(p => [p.nombre, p.nombre]);

  return C.tarjeta('Parámetros del informe', html`
    <div class="rep-grid">
      ${lista('preset', 'Periodo', PERIODOS)}
      ${parametros.preset === 'custom' && [fechaLibre('desde', 'Desde', desde), fechaLibre('hasta', 'Hasta', hasta)]}
      ${lista('agrupar', 'Agrupar por', AGRUPACIONES)}
      ${lista('estado', 'Estado de las facturas', [['todas', 'Todas'], ['cobrada', 'Cobradas'], ['pendiente', 'Pendientes'], ['mora', 'En mora']])}
      ${lista('plan', 'Plan', [['', 'Todos los planes'], ...planes])}
      ${lista('cliente', 'Cliente', [['', 'Todos los clientes'], ...clientes])}
      ${esAdmin() && lista('resp', 'Responsable', [['', 'Todos'], ...operativos])}
    </div>
    <div class="rep-bar">
      <label class="check"><input type="checkbox" data-cambio="informe" data-clave="comparar" ${parametros.comparar && 'checked'}> Comparar con el periodo anterior</label>
      <div class="spacer"></div>
      <button class="btn ghost" data-act="guardarInforme">Guardar informe</button>
      <button class="btn ghost" data-act="exportarInforme" data-tipo="resumen">${C.icono('down')}Resumen CSV</button>
      <button class="btn ghost" data-act="exportarInforme" data-tipo="detalle">${C.icono('down')}Detalle CSV</button>
      <button class="btn blue" data-act="imprimir">${C.icono('file')}Imprimir / PDF</button>
    </div>`, { clase: 'mb14' });
}

function vistaInformes() {
  return html`
    ${C.cabecera('Informes', 'Crea informes de cualquier periodo, agrúpalos y expórtalos')}
    ${guardados()}
    ${formulario()}
    <div>${resultado()}</div>`;
}

/* ---------- Acciones ---------- */
function guardarInforme() {
  const informe = calcularInforme();
  if (informe.error) return C.toast(informe.error, true);

  C.modal({
    titulo: 'Guardar informe',
    cuerpo: html`
      <p>${describir(parametros)}</p>
      ${C.campo('Nombre del informe', 'nombre', '', { required: true, placeholder: 'Ej. Cierre trimestral por cliente' })}
      ${esAdmin() && C.selector('Visible para', 'visible', [['yo', 'Solo yo'], ['equipo', 'Todo el equipo']], 'yo')}`,
    alEnviar: d => {
      if (C.intentar(() => api.post('/informes', { nombre: d.nombre, compartido: d.visible === 'equipo', parametros })) === false) return false;
      C.confirmarCambio('Informe guardado');
    },
  });
}

function borrarInforme({ id }) {
  C.preguntar('Eliminar informe guardado', '¿Eliminar este informe guardado? Los datos no se pierden: solo se borra la configuración.', 'Eliminar', () => {
    if (C.intentar(() => api.delete('/informes/' + id)) !== false) C.confirmarCambio('Informe eliminado');
  }, true);
}

function exportarInforme({ tipo }) {
  const archivo = C.intentar(() => api.get('/informes/csv', { tipo, parametros }));
  if (archivo === false) return;
  C.descargarCSV(archivo.filas, archivo.nombre);
  C.toast('Archivo CSV descargado');
}

export default {
  vistas: { informes: vistaInformes },
  acciones: {
    guardarInforme, borrarInforme, exportarInforme,
    abrirInforme: ({ id }) => {
      parametros = { ...INICIAL, ...api.get('/informes/guardados').find(r => r.id === id).params };
      C.repintar();
    },
  },
  cambios: {
    informe: control => {
      const { clave } = control.dataset;
      const valor = control.type === 'checkbox' ? control.checked : control.value;
      if (clave === 'preset' && valor === 'custom' && !parametros.desde) [parametros.desde, parametros.hasta] = periodo();
      parametros[clave] = valor;
      C.repintar();
    },
  },
};
