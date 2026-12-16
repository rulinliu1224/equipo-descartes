// Facturas, cobros y todo lo que se hace con ellas.
import { html, dinero, dineroCorto, fecha, fechaHora, fechaLarga, mesLargo, sumarDias, sumar, diasEntre, plural, sinTildes, aNumero, conComa, porNombre, MESES } from '../formato.js';
import { api } from '../../api/api.js';
import { ajustes, esAdmin, hoy, mesActual } from '../entorno.js';
import * as C from '../componentes.js';

export const estado = { filtro: 'todas', busqueda: '' };

const masRecientes = (a, b) => b.emision.localeCompare(a.emision) || b.num.localeCompare(a.num);
const conEstado = (facturas, valor) => facturas.filter(f => f.estado === valor);
const suma = facturas => dineroCorto(sumar(facturas, f => f.total));
const cuantas = facturas => plural(facturas.length, 'factura', 'facturas');
const emitidas = facturas => facturas.filter(f => f.emitida);

/* ---------- Lista ---------- */
function tablaFacturas() {
  let facturas = api.get('/facturas');
  if (estado.filtro === 'borrador') facturas = facturas.filter(f => !f.emitida);
  else if (estado.filtro !== 'todas') facturas = conEstado(facturas, estado.filtro);
  const q = sinTildes(estado.busqueda);
  if (q) facturas = facturas.filter(f => sinTildes(`${f.numero} ${f.cliente.nombre}`).includes(q));
  if (!facturas.length) return C.vacio('Sin resultados', 'Prueba con otro filtro o búsqueda.');

  const filas = [...facturas].sort(masRecientes).slice(0, 60).map(f => html`
    <tr data-href="#/facturas/${f.id}">
      <td>${f.numero}</td>
      <td>${f.cliente.nombre}</td>
      <td>${fecha(f.emision)}</td>
      <td>${fecha(f.vence)}</td>
      <td class="num">${dinero(f.total)}</td>
      <td>${C.etiqueta('factura', f.estado)}</td>
    </tr>`);
  return C.tabla(['Nº', 'Cliente', 'Emisión', 'Vencimiento', C.num('Importe'), 'Estado'], filas);
}

function vistaFacturas() {
  const todas = api.get('/facturas');
  const facturas = emitidas(todas);
  const mes = mesActual();
  const borradores = todas.length - facturas.length;
  const delMes = facturas.filter(f => f.emision.startsWith(mes));
  const cobradas = delMes.filter(f => f.estado === 'cobrada');
  const pendientes = conEstado(facturas, 'pendiente');
  const enMora = conEstado(facturas, 'mora');

  const subtitulo = `${plural(delMes.length, 'emitida', 'emitidas')} en ${MESES[+mes.slice(5) - 1]}`
    + (borradores ? ` · ${plural(borradores, 'borrador', 'borradores')}` : '');
  const botones = html`
    <button class="btn ghost" data-act="exportar" data-lista="facturas">${C.icono('down')}Exportar</button>
    ${esAdmin() && html`<button class="btn ghost" data-act="generarRecurrentes">${C.icono('repeat')}Generar recurrentes</button>`}
    <button class="btn blue" data-act="nuevaFactura">${C.icono('plus')}Nueva factura</button>`;
  const opciones = [['todas', 'Todas'], ['borrador', `Borradores${borradores ? ` (${borradores})` : ''}`], ['cobrada', 'Cobradas'], ['pendiente', 'Pendientes'], ['mora', 'En mora']];

  return html`
    ${C.cabecera('Facturas', subtitulo, botones)}
    <div class="kpis">
      ${C.indicador('Emitido', suma(delMes), C.marca('flat', cuantas(delMes)))}
      ${C.indicador('Cobrado', suma(cobradas), C.marca('up', delMes.length ? Math.round(cobradas.length / delMes.length * 100) + ' %' : '—'))}
      ${C.indicador('Pendiente', suma(pendientes), C.marca('flat', cuantas(pendientes)))}
      ${C.indicador('Vencido', suma(enMora), C.marca(enMora.length ? 'down' : 'up', cuantas(enMora)))}
    </div>
    <div class="card">
      <div class="toolbar">
        ${C.filtros('facturas', estado.filtro, opciones)}
        <div class="spacer"></div>
        ${C.cajaBusqueda('facturas', estado.busqueda, 'Buscar nº o cliente…')}
      </div>
      <div id="tabla">${tablaFacturas()}</div>
    </div>`;
}

/* ---------- Detalle ---------- */
const paso = (hecho, titulo, detalle) => html`<div class="step ${hecho && 'done'}"><b>${titulo}</b><span>${detalle}</span></div>`;

function seguimiento(f) {
  const { umbral, recordatorios, canal } = ajustes();
  if (!f.emitida) {
    return [
      paso(true, 'Borrador guardado', `${fechaHora(f.creada)} · ${f.creadaPorNombre}`),
      f.estado === 'aprobacion'
        ? paso(false, 'Pendiente de aprobación', `Supera el umbral de ${dineroCorto(umbral)}`)
        : paso(false, 'Pendiente de emitir', 'No se ha enviado al cliente'),
    ];
  }

  const pasos = [
    paso(true, 'Factura emitida', `${fecha(f.emision)} · ${f.recurrente ? 'automática' : 'manual'}`),
    paso(true, 'Enviada por email', `${fecha(f.emision)} · ${f.cliente.email}`),
    ...f.recordatorios.map(d => paso(true, 'Recordatorio enviado', `${fecha(d)} · email y WhatsApp`)),
  ];
  if (f.estado === 'cobrada') return [...pasos, paso(true, 'Pago recibido', `${fecha(f.pagadaEn)} · ${f.metodo || ''}`)];

  const vencida = f.estado === 'mora';
  pasos.push(paso(false, vencida ? `Vencida hace ${plural(diasEntre(f.vence, hoy()), 'día', 'días')}` : 'Vencimiento', fecha(f.vence)));
  const proximo = recordatorios.map(n => sumarDias(f.vence, n)).find(d => d > hoy());
  if (proximo) pasos.push(paso(false, 'Próximo recordatorio automático', `${fecha(proximo)} · ${canal === 'email' ? 'email' : 'WhatsApp'}`));
  return pasos;
}

function botonesFactura(f) {
  if (f.estado === 'borrador') {
    return html`
      <button class="btn ghost" data-act="borrarBorrador" data-id="${f.id}">Descartar</button>
      <button class="btn ghost" data-act="editarBorrador" data-id="${f.id}">Editar borrador</button>
      <button class="btn blue" data-act="emitirBorrador" data-id="${f.id}">${C.icono('check')}Emitir factura</button>`;
  }
  if (f.estado === 'aprobacion') return esAdmin() && html`<a class="btn blue" href="#/aprobaciones">Ir a aprobaciones</a>`;

  return html`
    <button class="btn ghost" data-act="imprimir">${C.icono('down')}Descargar PDF</button>
    ${f.estado !== 'cobrada' && html`
      <button class="btn ghost" data-act="recordar" data-id="${f.id}">${C.icono('mail')}Enviar recordatorio</button>
      <button class="btn blue" data-act="cobrar" data-id="${f.id}">${C.icono('check')}Marcar como cobrada</button>`}`;
}

// la factura tal y como la recibe el cliente
function documento(f) {
  const c = f.cliente;
  const { base, pct, iva, total } = f.importes;
  const lineas = f.lineas.map(l => html`
    <tr>
      <td>${l.concepto}</td>
      <td class="num">${l.cant}</td>
      <td class="num">${dinero(l.precio)}</td>
      <td class="num">${dinero(l.cant * l.precio)}</td>
    </tr>`);

  return html`
    <div class="card doc">
      <div class="doc-top">
        <div>
          <div class="brand sin-relleno"><span class="logo"><i></i></span> TurbineH</div>
          <span class="emisor">TurbineH S.L. · B00000000<br>C/ Ejemplo 1, Madrid</span>
        </div>
        <div class="derecha">
          <h2>${f.emitida ? 'Factura' : 'Borrador'}</h2>
          <span class="tenue">${f.numero}</span>
        </div>
      </div>
      <div class="doc-meta">
        <div><small>Facturar a</small><b class="medio">${c.nombre}</b><br><span class="tenue">${c.nif}<br>${c.direccion}</span></div>
        <div><small>Fecha de emisión</small>${fechaLarga(f.emision)}<br><small class="mt12">Vencimiento</small>${fechaLarga(f.vence)}</div>
        <div><small>Periodo</small>${mesLargo(f.periodo)}<br><small class="mt12">Método de pago</small>${f.metodo || c.metodoPago}</div>
      </div>
      ${C.tabla(['Concepto', C.num('Cant.'), C.num('Precio'), C.num('Importe')], lineas)}
      <div class="totals">
        <div><span>Base imponible</span><span>${dinero(base)}</span></div>
        <div><span>IVA ${conComa(pct)} %</span><span>${dinero(iva)}</span></div>
        <div class="total"><span>Total</span><span>${dinero(total)}</span></div>
      </div>
    </div>`;
}

function resumenCobro(f) {
  if (!f.emitida) {
    return html`<div class="note sin-margen">${f.estado === 'aprobacion'
      ? 'Esta factura espera la aprobación de un administrador. Hasta entonces no se emite ni se envía.'
      : 'Este borrador aún no se ha emitido: no tiene número oficial, no cuenta en la deuda del cliente ni se envía. Puedes editarlo o emitirlo cuando esté listo.'}</div>`;
  }
  return C.tarjeta('Cobro', html`
    <dl class="dl estrecha">
      <dt>Pendiente</dt><dd class="medio">${dinero(f.pendiente)}</dd>
      <dt>Pagado</dt><dd>${dinero(f.pagado)}</dd>
      <dt>Método</dt><dd>${f.metodo || f.cliente.metodoPago}</dd>
      ${f.pagadaEn && html`<dt>Fecha de pago</dt><dd>${fecha(f.pagadaEn)}</dd>`}
    </dl>`);
}

function vistaFactura(id) {
  const f = C.opcional(() => api.get('/facturas/' + id));
  if (!f) {
    return html`
      <div class="crumb"><a href="#/facturas">Facturas</a></div>
      ${C.vacio('Factura no disponible', 'No existe o no tienes acceso a ella.')}`;
  }
  const c = f.cliente;
  const contacto = c.contactoPrincipal;
  const fechas = f.emitida
    ? `Emitida el ${fecha(f.emision)} · vence el ${fecha(f.vence)}`
    : `Fecha prevista ${fecha(f.emision)} · vence el ${fecha(f.vence)}`;

  return html`
    <div class="crumb"><a href="#/facturas">Facturas</a><span>/</span><span class="actual">${f.numero}</span></div>
    <div class="detail-head">
      <div>
        <h1>${f.numero}</h1>
        <p>${C.etiqueta('factura', f.estado)}<span>${fechas}</span></p>
      </div>
      <div class="actions">${botonesFactura(f)}</div>
    </div>
    <div class="grid-2 arriba">
      ${documento(f)}
      <div class="stack">
        ${C.tarjeta('Seguimiento', seguimiento(f))}
        ${resumenCobro(f)}
        ${C.tarjeta('Cliente', C.persona(c.nombre, contacto ? `${contacto.nombre} · ${contacto.cargo}` : ''),
          { extra: html`<a href="#/clientes/${c.id}">Ver ficha</a>` })}
      </div>
    </div>`;
}

/* ---------- Cobros ---------- */
function vistaCobros() {
  const facturas = emitidas(api.get('/facturas'));
  const pagos = facturas.filter(f => f.pagadaEn).sort((a, b) => b.pagadaEn.localeCompare(a.pagadaEn)).slice(0, 8);
  const abiertas = facturas.filter(f => f.estado !== 'cobrada').sort((a, b) => a.vence.localeCompare(b.vence)).slice(0, 8);
  const cobradasEsteMes = facturas.filter(f => f.pagadaEn?.startsWith(mesActual()));

  const filasPagos = pagos.map(f => html`
    <tr data-href="#/facturas/${f.id}">
      <td>${fecha(f.pagadaEn)}</td>
      <td>${f.cliente.nombre}</td>
      <td>${f.num}</td>
      <td>${f.metodo}</td>
      <td class="num">${dinero(f.total)}</td>
    </tr>`);

  const recobro = f => {
    const vencida = f.estado === 'mora';
    const dias = diasEntre(f.vence, hoy());
    return html`
      <li>
        <div class="grow">
          <b>${C.enlaceCliente(f.cliente.id, f.cliente.nombre)}</b>
          <span>${dinero(f.total)} · ${vencida ? `vencida hace ${plural(dias, 'día', 'días')}` : `vence el ${fecha(f.vence)}`}</span>
          <div class="bar ${vencida && 'red'}"><i style="width:${vencida ? Math.min(100, 20 + dias * 2) : 12}%"></i></div>
        </div>
        <div class="mini">
          <button title="Enviar recordatorio" data-act="recordar" data-id="${f.id}">${C.icono('mail', 's14')}</button>
          <button class="yes" title="Registrar pago" data-act="cobrar" data-id="${f.id}">${C.icono('check', 's14')}</button>
        </div>
      </li>`;
  };

  return html`
    ${C.cabecera('Cobros', 'Pagos recibidos y recobro de facturas pendientes')}
    <div class="stats-row">
      ${C.indicador('Cobrado este mes', suma(cobradasEsteMes), C.marca('up', 'pagos recibidos'))}
      ${C.indicador('Pendiente de cobro', suma(conEstado(facturas, 'pendiente')), C.marca('flat', 'dentro de plazo'))}
      ${C.indicador('Vencido', suma(conEstado(facturas, 'mora')), C.marca('down', 'en recobro'))}
    </div>
    <div class="grid-2">
      <div class="card">
        <div class="card-h"><h3>Pagos recientes</h3></div>
        ${C.tabla(['Fecha', 'Cliente', 'Factura', 'Método', C.num('Importe')], filasPagos, 'mt8')}
      </div>
      ${C.tarjeta('Recobro', abiertas.length ? html`<ul class="list">${abiertas.map(recobro)}</ul>` : C.vacio('Sin cobros pendientes'))}
    </div>`;
}

/* ---------- Crear y emitir ---------- */
const conceptoMensual = cliente => `Suscripción ${cliente.sub.plan} · ${mesLargo(mesActual())}`;

// lo que el servidor devuelve al guardar o emitir: el texto del aviso
function avisoDeEmision({ numero, resultado }, textoEmitida, textoAprobacion) {
  return resultado === 'emitida' ? textoEmitida(numero) : textoAprobacion;
}

function formularioFactura(factura, clienteInicial) {
  const clientes = api.get('/clientes')
    .filter(c => c.estado !== 'baja' || factura?.clienteId === c.id)
    .sort(porNombre);
  if (!clientes.length) return C.toast('No hay clientes disponibles', true);

  const cliente = factura
    ? clientes.find(c => c.id === factura.clienteId)
    : clientes.find(c => c.id === clienteInicial) || clientes[0];
  const lineas = factura ? factura.lineas : [{ concepto: conceptoMensual(cliente), cant: 1, precio: cliente.sub.tarifa }];
  const { iva, vencimiento } = ajustes();

  const linea = i => {
    const l = lineas[i] || {};
    const titulo = texto => i ? ' ' : texto; // las líneas siguientes llevan etiqueta vacía para alinear
    return html`
      <div class="frow3">
        ${C.campo(titulo('Concepto'), 'c' + i, l.concepto || '')}
        ${C.campo(titulo('Cant.'), 'n' + i, l.cant || 1, { type: 'number', min: 1 })}
        ${C.campo(titulo('Precio (€)'), 'p' + i, l.precio ?? '', { type: 'number', step: '0.01' })}
      </div>`;
  };

  C.modal({
    titulo: factura ? `Editar borrador · ${factura.num}` : 'Nueva factura',
    ancho: true, boton: 'Emitir factura', otroBoton: { texto: 'Guardar borrador', valor: 'borrador' },
    cuerpo: html`
      ${C.selector('Cliente', 'cliente', clientes.map(c => [c.id, c.nombre]), cliente.id, { 'data-cambio': 'clienteDeFactura' })}
      <div class="frow">
        ${C.campo('Fecha de emisión', 'emision', factura?.emision ?? hoy(), { type: 'date', required: true })}
        ${C.campo('Vencimiento', 'vence', factura?.vence ?? sumarDias(hoy(), vencimiento), { type: 'date', required: true })}
      </div>
      ${[0, 1, 2].map(linea)}
      <p class="seg-note">Los importes son base imponible; se añadirá el IVA (${conComa(iva)} %). <b>Guardar borrador</b> no le da número ni la envía al cliente: podrás editarla y emitirla más tarde.</p>`,
    alEnviar: d => {
      const soloBorrador = d.boton === 'borrador';
      const escritas = [0, 1, 2]
        .map(i => ({ concepto: d['c' + i].trim(), cant: Math.max(1, aNumero(d['n' + i])), precio: aNumero(d['p' + i]) }))
        .filter(l => l.concepto && l.precio);
      const cuerpo = { clienteId: d.cliente, emision: d.emision, vence: d.vence, lineas: escritas, emitir: !soloBorrador };

      const guardada = C.intentar(() => factura ? api.put('/facturas/' + factura.id, cuerpo) : api.post('/facturas', cuerpo));
      if (guardada === false) return false;

      const mensaje = soloBorrador
        ? `Borrador ${guardada.numero} guardado`
        : avisoDeEmision(guardada, n => `Factura ${n} emitida`, 'El importe supera el umbral: enviada a aprobación');
      location.hash = '#/facturas/' + guardada.id;
      C.confirmarCambio(mensaje);
    },
  });
}

function emitirBorrador({ id }) {
  const f = api.get('/facturas/' + id);
  const grande = f.requiereAprobacion;
  const aviso = grande && html` <br><br><span class="note warn bloque">El importe supera el umbral de aprobación: se enviará a un administrador y no se emitirá hasta que la apruebe.</span>`;
  const texto = html`Se emitirá la factura de <b>${f.cliente.nombre}</b> por <b>${dinero(f.total)}</b> (IVA incluido) y se enviará al cliente.${aviso}`;

  C.preguntar('Emitir factura', texto, grande ? 'Enviar a aprobación' : 'Emitir', () => {
    const emitida = C.intentar(() => api.post(`/facturas/${id}/emision`));
    if (emitida !== false) C.confirmarCambio(avisoDeEmision(emitida, n => `Factura ${n} emitida`, 'Enviada a aprobación'));
  });
}

function borrarBorrador({ id }) {
  const f = api.get('/facturas/' + id);
  C.preguntar('Descartar borrador', html`¿Descartar el borrador <b>${f.num}</b>? No se puede deshacer.`, 'Descartar', () => {
    if (C.intentar(() => api.delete('/facturas/' + id)) === false) return;
    location.hash = '#/facturas';
    C.confirmarCambio('Borrador descartado');
  }, true);
}

/* ---------- Cobrar ---------- */
function cobrar({ id }) {
  const f = api.get('/facturas/' + id);
  const c = f.cliente;
  C.modal({
    titulo: `Registrar pago · ${f.num}`, boton: 'Registrar pago',
    cuerpo: html`
      <p>Importe a cobrar: <b>${dinero(f.pendiente)}</b> (${c.nombre})</p>
      ${C.selector('Método de pago', 'metodo', ajustes().metodosPago.map(m => [m, m]), c.metodoPago)}
      ${C.campo('Fecha de pago', 'fecha', hoy(), { type: 'date', required: true, max: hoy(), min: f.emision })}`,
    alEnviar: d => {
      if (C.intentar(() => api.post(`/facturas/${id}/pagos`, { fecha: d.fecha, metodo: d.metodo })) === false) return false;
      C.confirmarCambio('Pago registrado');
    },
  });
}

function recordar({ id }) {
  const enviado = C.intentar(() => api.post(`/facturas/${id}/recordatorios`));
  if (enviado !== false) C.confirmarCambio(`Recordatorio enviado a ${enviado.destino}`);
}

/* ---------- Facturación mensual ---------- */
function generarRecurrentes() {
  const texto = `Se creará una factura de ${mesLargo(mesActual())} para cada cliente activo que aún no la tenga (con prorrateo si el alta fue este mes).`;

  C.preguntar('Generar facturas recurrentes', texto, 'Generar', () => {
    const resultado = C.intentar(() => api.post('/facturacion/recurrente'));
    if (resultado === false) return;
    if (!resultado.generadas) return C.toast('No hay facturas pendientes de generar este mes');
    C.confirmarCambio(plural(resultado.generadas, 'factura generada', 'facturas generadas'));
  });
}

export default {
  vistas: {
    facturas: id => id ? vistaFactura(id) : vistaFacturas(),
    cobros: vistaCobros,
  },
  tablas: { facturas: tablaFacturas },
  acciones: {
    emitirBorrador, borrarBorrador, cobrar, recordar, generarRecurrentes,
    nuevaFactura: ({ id }) => formularioFactura(null, id),
    editarBorrador: ({ id }) => {
      const f = api.get('/facturas/' + id);
      if (f.estado === 'borrador') formularioFactura(f);
    },
    imprimir: () => window.print(),
  },
  cambios: {
    clienteDeFactura: select => {
      const c = api.get('/clientes').find(x => x.id === select.value);
      const campos = select.form.elements;
      campos.c0.value = conceptoMensual(c);
      campos.p0.value = c.sub.tarifa;
    },
  },
};
