// Factura: su estado es un objeto (State), el impuesto lo calcula una estrategia (Strategy),
// avisa de sus cambios a Historial y a Cliente (Observer) y la emisión grande se aprueba con un comando (Command).
import { baseDatos } from '../../comun/base-datos.js';
import { contexto } from '../../comun/contexto.js';
import { PERMISOS } from '../../comun/permisos.js';
import { ConfiguracionSistema } from '../../comun/configuracion-sistema.js';
import { almacenPdf } from '../../comun/almacen-pdf.js';
import { SujetoObservable } from '../../comun/sujeto-observable.js';
import { ErrorDominio, ErrorNoEncontrado, ErrorPermiso } from '../../comun/errores.js';
import { hoy, ahoraISO } from '../../comun/reloj.js';
import { fecha, mesLargo, diasDelMes, sumarDias } from '../../comun/fechas.js';
import { dinero } from '../../comun/dinero.js';
import { redondear, sumar, nuevoId, conCeros, plural } from '../../comun/numeros.js';
import { nombreUsuario } from '../../comun/directorio.js';
import { Aprobacion, Comando, estadoSistema, historial, registroComandos } from '../control-seguimiento/index.js';
import { Cliente } from '../clientes-suscripciones/index.js';
import { ESTADOS } from './estados-factura.js';
import { estrategiaPara } from './estrategias-impuesto.js';
import { Recordatorio } from './recordatorio.js';

const config = () => ConfiguracionSistema.getInstance();

function siguienteNumero(año) {
  const usados = baseDatos.db.facturas.filter(f => f.num.startsWith(`F-${año}-`)).map(f => +f.num.slice(-4));
  return `F-${año}-${conCeros(Math.max(0, ...usados) + 1)}`;
}

export class Factura extends SujetoObservable {
  constructor(registro) {
    super();
    this.registro = registro;
    this.agregarObservador(historial);
    this.agregarObservador(this.cliente);
  }

  /* ---------- Búsquedas ---------- */
  static desdeRegistro(registro) {
    return (registro.tipo ?? 'recurrente') === 'recurrente' ? new FacturaRecurrente(registro) : new Factura(registro);
  }

  static todas() { return baseDatos.db.facturas.map(Factura.desdeRegistro); }

  static deCliente(clienteId) {
    return baseDatos.db.facturas.filter(f => f.clienteId === clienteId).map(Factura.desdeRegistro);
  }

  // las de los clientes que el usuario puede ver, con borradores y pendientes de aprobación
  static visibles(usuario) {
    const ids = Cliente.idsVisibles(usuario);
    return baseDatos.db.facturas.filter(f => ids.has(f.clienteId)).map(Factura.desdeRegistro);
  }

  static emitidasVisibles(usuario) { return Factura.visibles(usuario).filter(f => f.emitida); }

  static buscar(id, usuario = null) {
    const registro = baseDatos.db.facturas.find(f => f.id === id);
    if (!registro) throw new ErrorNoEncontrado('La factura no existe');
    if (usuario && !Cliente.idsVisibles(usuario).has(registro.clienteId)) throw new ErrorPermiso('No tienes acceso a esta factura');
    return Factura.desdeRegistro(registro);
  }

  /* ---------- Datos ---------- */
  get cliente() { return Cliente.buscar(this.registro.clienteId); }
  get estado() {
    const { estado, vence } = this.registro;
    return estado === 'pendiente' && vence < hoy() ? ESTADOS.mora : ESTADOS[estado];
  }
  get emitida() { return this.estado.emitida; }
  get numero() { return this.registro.num || 'Borrador'; }

  #base() { return redondear(sumar(this.registro.lineas, l => l.cant * l.precio)); }

  // una factura emitida conserva el IVA con el que se emitió
  #porcentajeIva() { return this.registro.iva ?? (this.emitida ? 21 : config().iva); }

  calcularImpuestos(paisCliente = this.cliente.registro.pais ?? 'ES') {
    const estrategia = estrategiaPara(paisCliente, this.#porcentajeIva());
    return { pct: estrategia.porcentaje, iva: estrategia.calcular(this.#base()) };
  }

  calcularTotal() { return redondear(this.#base() + this.calcularImpuestos().iva); }

  get importes() {
    const { pct, iva } = this.calcularImpuestos();
    return { base: this.#base(), pct, iva, total: redondear(this.#base() + iva) };
  }

  importePagado() {
    const pagos = this.registro.pagos ?? [];
    if (pagos.length) return redondear(sumar(pagos, p => p.importe));
    return this.registro.estado === 'cobrada' ? this.calcularTotal() : 0;
  }

  // lo que falta por cobrar; es lo que cuenta en la deuda del cliente
  importePendiente() { return this.estado.conDeuda ? redondear(this.calcularTotal() - this.importePagado()) : 0; }

  estaVencida() { return this.emitida && this.registro.estado !== 'cobrada' && this.registro.vence < hoy(); }

  // lo que ve la interfaz: el registro más lo calculado
  aDTO() {
    const { iva, ...registro } = this.registro;
    const c = this.cliente.registro;
    const importes = this.importes;
    return {
      ...registro,
      estado: this.estado.clave, emitida: this.emitida, recurrente: this instanceof FacturaRecurrente,
      numero: this.numero, importes, total: importes.total,
      pagado: this.importePagado(), pendiente: this.importePendiente(),
      requiereAprobacion: this.necesitaAprobacion(),
      creadaPorNombre: nombreUsuario(this.registro.creadaPor),
      cliente: {
        id: c.id, nombre: c.nombre, nif: c.nif, email: c.email, direccion: c.direccion, metodoPago: c.metodoPago,
        plan: c.sub.plan, responsable: c.responsable,
        contactoPrincipal: c.contactos.find(k => k.principal) ?? c.contactos[0] ?? null,
      },
    };
  }

  generarVistaPrevia() { return this.aDTO(); }

  generarPDF() {
    if (!this.emitida) throw new ErrorDominio('Solo se puede generar el PDF de una factura emitida');
    return almacenPdf.guardar(this.registro.num, this.calcularTotal());
  }

  /* ---------- Borradores ---------- */
  static #validar({ emision, vence, lineas }, emitir) {
    if (emitir && !lineas.length) throw new ErrorDominio('Añade al menos un concepto con precio para emitir');
    if (vence < emision) throw new ErrorDominio('El vencimiento no puede ser anterior a la emisión');
  }

  static crearBorrador(datos, emitir = false) {
    Factura.#validar(datos, emitir);
    const { clienteId, emision, vence, lineas } = datos;
    const registro = {
      id: nuevoId('f', baseDatos.db.facturas), num: 'BR-' + conCeros(baseDatos.db.seq.br++), periodo: emision.slice(0, 7),
      estado: 'borrador', pagadaEn: null, metodo: null, recordatorios: [],
      clienteId, emision, vence, lineas, tipo: 'puntual', creadaPor: contexto.usuario.id, creada: ahoraISO(),
    };
    baseDatos.db.facturas.push(registro);
    const factura = new Factura(registro);
    factura.notificarObservadores({ accion: `Guardó el borrador ${registro.num}`, clienteId });
    return factura;
  }

  editarBorrador(datos, emitir = false) {
    if (this.registro.estado !== 'borrador') throw new ErrorDominio('Solo se pueden editar los borradores');
    Factura.#validar(datos, emitir);
    const { clienteId, emision, vence, lineas } = datos;
    Object.assign(this.registro, { clienteId, emision, vence, periodo: emision.slice(0, 7), lineas });
    this.notificarObservadores({ accion: `Actualizó el borrador ${this.registro.num}`, clienteId });
  }

  descartar() {
    if (this.registro.estado !== 'borrador') throw new ErrorDominio('Solo se pueden descartar los borradores');
    baseDatos.db.facturas = baseDatos.db.facturas.filter(f => f !== this.registro);
    this.notificarObservadores({ accion: `Descartó el borrador ${this.registro.num}`, clienteId: this.registro.clienteId });
  }

  /* ---------- Acciones: cada estado decide qué permite ---------- */
  emitir() { return this.estado.emitir(this); }                          // 'emitida' o 'aprobacion'
  registrarPago(comprobante) { this.estado.registrarPago(this, comprobante); }
  marcarEnMora() { this.estado.marcarEnMora(this); }
  pausarRecordatorios(fechaRevision) { this.estado.pausarRecordatorios(this, fechaRevision); }
  reanudarRecordatorios() { this.estado.reanudarRecordatorios(this); }
  rechazarEmision() { this.estado.rechazarEmision(this); }

  // los estados cambian la factura con estos métodos
  cambiarEstado(estado, accion) {
    this.registro.estado = estado.clave;
    if (accion) this.notificarObservadores({ accion, clienteId: this.registro.clienteId });
  }

  // las facturas grandes de un operativo necesitan aprobación (BR5)
  necesitaAprobacion() {
    const umbral = config().umbralAprobacion;
    return !contexto.usuario.tienePermiso(PERMISOS.APLICAR_SIN_APROBACION) && umbral > 0 && this.calcularTotal() > umbral;
  }

  enviarAAprobacion() {
    const r = this.registro;
    const comando = new EmitirFacturaComando({
      clienteId: r.clienteId, payload: { facturaId: r.id }, cantidad: this.calcularTotal(),
      detalle: `Emitir factura de ${dinero(this.calcularTotal())} (supera el umbral de aprobación)`,
    });
    this.registro.estado = 'aprobacion';
    Aprobacion.solicitar(comando, contexto.usuario);
    this.notificarObservadores({ accion: `Envió a aprobación la factura ${r.num} (supera el umbral)`, clienteId: r.clienteId });
    return 'aprobacion';
  }

  // describir(numero, total): texto del historial; por defecto el de una emisión manual
  emitirDefinitivamente(describir) {
    const r = this.registro;
    const anterior = r.num.startsWith('BR-') ? ` · antes ${r.num}` : '';
    r.num = siguienteNumero(r.emision.slice(0, 4));
    r.iva = config().iva;
    this.cambiarEstado(ESTADOS.pendiente);
    this.generarPDF();
    const total = dinero(this.calcularTotal());
    this.notificarObservadores({
      accion: describir ? describir(r.num, total) : `Emitió la factura ${r.num} (${total}) y la envió por email${anterior}`,
      clienteId: r.clienteId, afectaDeuda: true,
    });
    return 'emitida';
  }

  volverABorrador() { this.cambiarEstado(ESTADOS.borrador, `Se rechazó emitir ${this.registro.num}: vuelve a borrador`); }

  aplicarPago(comprobante) {
    if (!comprobante.validar()) throw new ErrorDominio('El pago no es válido');
    const r = this.registro;
    const { importe, fecha: fechaPago, medio, referencia } = comprobante;
    r.pagos = [...(r.pagos ?? []), { importe, fecha: fechaPago, medio, referencia }];
    Object.assign(r, { pagadaEn: fechaPago, metodo: medio });
    this.cambiarEstado(this.importePagado() >= this.calcularTotal() ? ESTADOS.cobrada : ESTADOS.parcial);
    this.notificarObservadores({ accion: `Registró el pago de ${r.num} (${dinero(importe)})`, clienteId: r.clienteId, afectaDeuda: true });
  }

  iniciarDisputa(fechaRevision) {
    this.registro.revision = fechaRevision;
    this.cambiarEstado(ESTADOS.disputa, `Recordatorios de ${this.registro.num} pausados hasta ${fecha(fechaRevision)}`);
  }

  reanudarTrasDisputa() {
    delete this.registro.revision;
    this.cambiarEstado(ESTADOS.pendiente, `Recordatorios de ${this.registro.num} reanudados`);
  }

  // true si algún canal lo entregó
  enviarRecordatorio() {
    if (!this.estado.conDeuda) throw new ErrorDominio('Esta factura no tiene nada pendiente de cobro');
    if (this.estado.clave === 'disputa') throw new ErrorDominio('Los recordatorios de esta factura están pausados');
    const recordatorio = new Recordatorio(this);
    return recordatorio.enviar() || recordatorio.reintentar();
  }
}

/* ---------- Factura de la suscripción ---------- */
export class FacturaRecurrente extends Factura {
  // el concepto de un mes completo
  static concepto(cliente) { return `Suscripción ${cliente.registro.sub.plan} · ${mesLargo(hoy().slice(0, 7))}`; }

  // alta a mitad de mes: solo se cobran los días de servicio
  calcularProrrateo() {
    const cliente = this.cliente.registro;
    const mes = hoy().slice(0, 7);
    const diaAlta = +cliente.alta.slice(8);
    if (!cliente.alta.startsWith(mes) || diaAlta <= 1) return null;
    const diasMes = diasDelMes(+mes.slice(0, 4), +mes.slice(5));
    const dias = diasMes - diaAlta + 1;
    return { dias, diasMes, importe: redondear(cliente.sub.tarifa * dias / diasMes) };
  }

  #lineasDelMes() {
    const cliente = this.cliente;
    const sub = cliente.registro.sub;
    const prorrateo = this.calcularProrrateo();
    const precio = prorrateo ? prorrateo.importe : sub.tarifa;
    const concepto = prorrateo
      ? `Suscripción ${sub.plan} · prorrateo ${prorrateo.dias}/${prorrateo.diasMes} días (${mesLargo(hoy().slice(0, 7))})`
      : FacturaRecurrente.concepto(cliente);

    const lineas = [{ concepto, cant: 1, precio }];
    if (sub.descuento?.meses > 0) {
      lineas.push({ concepto: `Descuento ${sub.descuento.pct} %`, cant: 1, precio: -redondear(precio * sub.descuento.pct / 100) });
      if (--sub.descuento.meses === 0) sub.descuento = null;
    }
    return lineas;
  }

  // crea y emite la factura del mes de un cliente; describir(numero, total) es el texto del historial
  static generarMensual(cliente, describir) {
    const registro = {
      id: nuevoId('f', baseDatos.db.facturas), num: '', periodo: hoy().slice(0, 7), estado: 'borrador',
      pagadaEn: null, metodo: null, recordatorios: [],
      clienteId: cliente.id, emision: hoy(), vence: sumarDias(hoy(), config().plazoVencimientoDias), tipo: 'recurrente', lineas: [],
    };
    baseDatos.db.facturas.push(registro);
    const factura = new FacturaRecurrente(registro);
    registro.lineas = factura.#lineasDelMes();
    factura.emitirDefinitivamente(describir);
    return factura;
  }

  // genera y emite la factura del mes de cada cliente (instancias de Cliente) y deja constancia
  static generarMes(clientes) {
    clientes.forEach(c => FacturaRecurrente.generarMensual(c,
      (numero, total) => `Se emitió la factura ${numero} (${total}) en la facturación recurrente manual`));
    const resumen = plural(clientes.length, 'factura generada', 'facturas generadas');
    historial.registrar(`Generó ${clientes.length} facturas recurrentes (${mesLargo(hoy().slice(0, 7))})`);
    estadoSistema.registrarEjecucion('p1', `${resumen} manualmente por ${contexto.usuario.nombre}`);
    return clientes.length;
  }

  // ¿tiene ya el cliente la factura recurrente emitida de este periodo?
  static existe(clienteId, periodo) {
    return baseDatos.db.facturas.some(f => f.clienteId === clienteId && f.periodo === periodo
      && (f.tipo ?? 'recurrente') === 'recurrente' && ESTADOS[f.estado].emitida);
  }
}

/* ---------- Comando: emitir una factura que necesita aprobación ---------- */
export class EmitirFacturaComando extends Comando {
  constructor({ clienteId, detalle, payload, cantidad }) { super({ tipo: 'factura', clienteId, detalle, payload, cantidad }); }

  #factura() { return baseDatos.db.facturas.find(f => f.id === this.payload.facturaId); }

  ejecutar() {
    const registro = this.#factura();
    if (registro) Factura.desdeRegistro(registro).emitir();
  }

  descartar() {
    const registro = this.#factura();
    if (registro) Factura.desdeRegistro(registro).rechazarEmision();
  }
}

export function registrarComandosDeFacturacion() {
  registroComandos.registrar('factura', datos => new EmitirFacturaComando(datos));
}
