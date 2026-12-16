// Parámetros generales del sistema (solo superadministrador). El servidor valida cada cambio.
import { html, dinero, dineroCorto, fechaHora } from '../formato.js';
import { api } from '../../api/api.js';
import { VARIABLES, MONEDAS, CANALES } from '../../comun/configuracion-sistema.js';
import { ajustes } from '../entorno.js';
import * as C from '../componentes.js';
import { INACTIVIDAD } from './administracion.js';

const UMBRALES = [[0, 'Sin umbral'], [1000, '1.000 €'], [2500, '2.500 €'], [5000, '5.000 €'], [10000, '10.000 €']];

// vista previa de una plantilla con datos inventados
function conEjemplo(texto) {
  const ejemplo = {
    '{cliente}': 'Grupo Bravo S.A.', '{numero}': 'F-2026-0245', '{importe}': dinero(1089),
    '{vencimiento}': '23 dic 2026', '{enlace_pago}': 'https://pago.turbineh.com/f/8Kx2',
  };
  return texto.replace(/\{\w+\}/g, variable => ejemplo[variable] ?? variable);
}

const entrada = (clave, etiqueta, valor, extra = '') => html`
  <label class="field"><span>${etiqueta}</span><input data-cambio="parametro" data-clave="${clave}" value="${valor}" ${extra}></label>`;

const lista = (clave, etiqueta, valor, opciones) => html`
  <label class="field"><span>${etiqueta}</span><select data-cambio="parametro" data-clave="${clave}">${C.opciones(opciones, valor)}</select></label>`;

function plantilla(a, clave, titulo) {
  const t = a.plantillas[clave];
  const conAsunto = 'asunto' in t;
  return html`
    <div class="tpl">
      <h4>${titulo}</h4>
      <div class="tpl-cols">
        <div>
          ${conAsunto && entrada(`plantillas.${clave}.asunto`, 'Asunto', t.asunto)}
          <label class="field"><span>Mensaje</span><textarea rows="${conAsunto ? 6 : 4}" data-cambio="parametro" data-clave="plantillas.${clave}.cuerpo">${t.cuerpo}</textarea></label>
        </div>
        <div class="tpl-prev">
          <small>Vista previa con datos de ejemplo</small>
          ${conAsunto && html`<b>${conEjemplo(t.asunto)}</b>`}
          <div class="con-saltos">${conEjemplo(t.cuerpo)}</div>
        </div>
      </div>
    </div>`;
}

function vistaParametros() {
  const a = ajustes();
  const cambios = api.get('/parametros/cambios');

  return html`
    ${C.cabecera('Parámetros del sistema', 'Configuración general de la facturación · solo el superadministrador puede modificarla')}
    <div class="note aviso">Los cambios se guardan al instante, quedan registrados con el valor anterior y <b>no afectan a las facturas ya emitidas</b>.</div>

    <div class="split">
      ${C.tarjeta('Facturación', html`
        ${entrada('vencimiento', 'Plazo de vencimiento (días)', a.vencimiento, html`type="number" min="1" max="90"`)}
        ${entrada('hora', 'Hora de la facturación automática (día 1)', a.hora, html`type="time"`)}
        <p class="seg-note sin-margen">Se aplica a las facturas que se generen a partir de ahora.</p>`)}
      ${C.tarjeta('Impuestos y moneda', html`
        ${entrada('iva', 'IVA (%)', a.iva, html`type="number" min="0" max="50" step="0.5"`)}
        ${lista('moneda', 'Moneda', a.moneda, MONEDAS)}`)}
      ${C.tarjeta('Recordatorios de cobro', html`
        ${entrada('recordatorios', 'Días tras el vencimiento en que se envía un aviso', a.recordatorios.join(', '))}
        ${lista('canal', 'Canal preferente', a.canal, CANALES)}
        <p class="seg-note sin-margen">Si el canal preferente falla, se usa el otro. Los recordatorios se cancelan al cobrar la factura.</p>`)}
      ${C.tarjeta('Aprobaciones y seguridad', html`
        ${lista('umbral', 'Umbral de aprobación de facturas', a.umbral, UMBRALES)}
        ${lista('inactividad', 'Cierre de sesión por inactividad', a.inactividad, INACTIVIDAD)}
        <p class="seg-note sin-margen">Las facturas de un usuario operativo con total (IVA incl.) por encima del umbral necesitan aprobación.</p>`)}
    </div>

    ${C.tarjeta('Planes y tarifas',
      html`<div class="plan-chips">${api.get('/planes').planes.map(p => html`<span class="tag ${p.activo ? 'azul' : 'gris'}">${p.nombre} · ${dineroCorto(p.precio)}</span>`)}</div>`,
      { extra: html`<a href="#/planes">Gestionar planes</a>`, clase: 'mt14' })}

    ${C.tarjeta('Plantillas de mensajes', [
      plantilla(a, 'factura', 'Envío de factura (email)'),
      plantilla(a, 'recordatorio', 'Recordatorio de cobro (email)'),
      plantilla(a, 'whatsapp', 'Recordatorio de cobro (WhatsApp)'),
    ], { extra: html`<span class="muted">Variables: ${VARIABLES.join(' · ')}</span>`, clase: 'mt14' })}

    ${C.tarjeta('Últimos cambios', cambios.length
      ? html`<ul class="list tl">${cambios.map(l => html`
          <li>
            <div class="grow"><b>${l.accion}</b><span>${l.usuarioNombre}</span></div>
            <small>${fechaHora(l.fecha)}</small>
          </li>`)}</ul>`
      : C.vacio('Aún no se ha cambiado ningún parámetro'), { clase: 'mt14' })}`;
}

function cambiarParametro(control) {
  const { clave } = control.dataset;
  const [, nombre, campo] = clave.split('.');
  const esPlantilla = clave.startsWith('plantillas.');
  const ruta = esPlantilla ? `/parametros/plantillas/${nombre}/${campo}` : `/parametros/${clave}`;
  const valor = esPlantilla ? control.value.trim() : control.value;

  // si el servidor lo rechaza se vuelve a pintar el valor anterior
  const resultado = C.intentar(() => api.put(ruta, { valor }));
  if (resultado === false) return C.repintar();
  if (!resultado.cambiado) return C.repintar();
  C.confirmarCambio(esPlantilla ? 'Plantilla guardada' : 'Parámetro actualizado');
}

export default {
  vistas: { parametros: vistaParametros },
  cambios: { parametro: cambiarParametro },
};
