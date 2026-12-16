// Patrón Singleton: los parámetros del sistema (UR11, FR20) existen una sola vez y todos los módulos los comparten.
import { baseDatos } from './base-datos.js';
import { ErrorDominio } from './errores.js';
import { aNumero } from './numeros.js';
import { dineroCorto, usarMoneda } from './dinero.js';

export const VARIABLES = ['{cliente}', '{numero}', '{importe}', '{vencimiento}', '{enlace_pago}'];
export const MONEDAS = [['EUR', 'Euro (€)'], ['USD', 'Dólar estadounidense ($)'], ['GBP', 'Libra esterlina (£)']];
export const CANALES = [['email', 'Email'], ['whatsapp', 'WhatsApp']];

const entre = (n, min, max) => n >= min && n <= max ? n : null;

// para cada parámetro: cómo leer lo escrito (null = no válido) y cómo mostrarlo en el historial
const PARAMETROS = {
  iva: { nombre: 'IVA', leer: v => v.trim() ? entre(aNumero(v), 0, 50) : null, ver: v => v + ' %' },
  vencimiento: { nombre: 'Plazo de vencimiento', leer: v => entre(Math.round(aNumero(v)), 1, 90), ver: v => v + ' días' },
  hora: { nombre: 'Hora de facturación automática', leer: v => /^\d{2}:\d{2}$/.test(v) ? v : null, ver: v => v },
  moneda: { nombre: 'Moneda', leer: v => MONEDAS.some(m => m[0] === v) ? v : null, ver: v => v },
  canal: { nombre: 'Canal de recordatorios', leer: v => CANALES.some(c => c[0] === v) ? v : null, ver: v => v === 'email' ? 'Email' : 'WhatsApp' },
  umbral: { nombre: 'Umbral de aprobación', leer: v => aNumero(v), ver: v => v ? dineroCorto(v) : 'sin umbral' },
  inactividad: { nombre: 'Cierre por inactividad', leer: v => aNumero(v), ver: v => v ? v + ' min' : 'nunca' },
  recordatorios: {
    nombre: 'Calendario de recordatorios',
    leer: v => {
      const dias = [...new Set(v.split(/[ ,;]+/).filter(Boolean).map(Number))];
      const validos = dias.length && dias.every(n => Number.isInteger(n) && entre(n, 1, 90));
      return validos ? dias.sort((a, b) => a - b) : null;
    },
    ver: v => v.join(', ') + ' días',
  },
};

const SELLO = Symbol('ConfiguracionSistema');
let instancia = null;

export class ConfiguracionSistema {
  // JavaScript no tiene constructores privados: sin el sello, nadie puede hacer new desde fuera
  constructor(sello) {
    if (sello !== SELLO) throw new Error('Usa ConfiguracionSistema.getInstance()');
  }

  static getInstance() {
    instancia ??= new ConfiguracionSistema(SELLO);
    return instancia;
  }

  get #ajustes() { return baseDatos.db.ajustes; }

  get moneda() { return this.#ajustes.moneda; }
  get iva() { return this.#ajustes.iva; }
  get umbralAprobacion() { return this.#ajustes.umbral; }
  get plazoVencimientoDias() { return this.#ajustes.vencimiento; }
  get horaFacturacion() { return this.#ajustes.hora; }
  get canalPreferente() { return this.#ajustes.canal; }
  get diasRecordatorio() { return this.#ajustes.recordatorios; }
  get maxRecordatorios() { return this.#ajustes.recordatorios.length; }
  get minutosInactividad() { return this.#ajustes.inactividad; }
  get plantillasEmail() { return this.#ajustes.plantillas; }
  get metodosPago() { return baseDatos.db.metodosPago; }
  get tarifas() { return Object.fromEntries(baseDatos.db.planes.filter(p => p.activo).map(p => [p.nombre, p.precio])); }

  todos() { return structuredClone(this.#ajustes); }

  aplicarMoneda() { usarMoneda(this.moneda); }

  // Cambia un parámetro. Devuelve el texto para el historial, o null si el valor ya era ese.
  actualizar(clave, valor) {
    const parametro = PARAMETROS[clave];
    if (!parametro) throw new ErrorDominio(`Parámetro desconocido «${clave}»`);
    const nuevo = parametro.leer(String(valor));
    if (nuevo === null) throw new ErrorDominio(`Valor no válido para «${parametro.nombre}»`);
    const anterior = this.#ajustes[clave];
    if (JSON.stringify(nuevo) === JSON.stringify(anterior)) return null;

    const descripcion = `Parámetro «${parametro.nombre}»: ${parametro.ver(anterior)} → ${parametro.ver(nuevo)}`;
    this.#ajustes[clave] = nuevo;
    if (clave === 'moneda') this.aplicarMoneda();
    return descripcion;
  }

  actualizarPlantilla(nombre, campo, valor) {
    const desconocida = (valor.match(/\{\w+\}/g) || []).find(v => !VARIABLES.includes(v));
    if (!valor) throw new ErrorDominio('La plantilla no puede estar vacía');
    if (desconocida) throw new ErrorDominio(`Variable desconocida ${desconocida}`);
    if (campo === 'cuerpo' && !valor.includes('{enlace_pago}')) throw new ErrorDominio('El mensaje debe incluir {enlace_pago}');
    this.#ajustes.plantillas[nombre][campo] = valor;
    return `Parámetro «Plantilla ${nombre} (${campo})»: modificada`;
  }
}
