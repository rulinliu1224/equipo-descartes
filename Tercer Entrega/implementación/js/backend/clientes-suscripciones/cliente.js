// Cliente y sus contactos. La deuda se calcula con sus facturas, que le da facturación a través de una fuente
// que se conecta al arrancar (así este componente no depende del de facturación).
import { baseDatos } from '../../comun/base-datos.js';
import { PERMISOS } from '../../comun/permisos.js';
import { dineroCorto } from '../../comun/dinero.js';
import { nombreUsuario } from '../../comun/directorio.js';
import { sinTildes, sumar, aNumero, nuevoId, idAleatorio, plural } from '../../comun/numeros.js';
import { ErrorDominio, ErrorNoEncontrado, ErrorPermiso } from '../../comun/errores.js';
import { historial } from '../control-seguimiento/index.js';
import { Suscripcion } from './suscripcion.js';

let facturasDe = () => [];

export class ContactoCliente {
  constructor(registro) { this.registro = registro; }

  static nuevo({ nombre, cargo = '', email, tel = '' }, principal = false) {
    return { id: idAleatorio(), nombre: nombre.trim(), cargo: cargo.trim(), email: email.trim(), tel: tel.trim(), principal };
  }

  actualizarDatos({ nombre, cargo, email, tel }) { Object.assign(this.registro, { nombre, cargo, email, tel }); }
  activar() { this.registro.estado = 'activo'; }
  desactivar() { this.registro.estado = 'inactivo'; }
}

const datosFiscales = d => ({
  nombre: d.nombre.trim(), nif: d.nif.trim().toUpperCase(), direccion: d.direccion.trim(), email: d.email.trim(), telefono: d.telefono.trim(),
});

const nifRepetido = (nif, salvoId) => baseDatos.db.clientes.some(c => c.id !== salvoId && sinTildes(c.nif) === sinTildes(nif.trim()));

export class Cliente {
  constructor(registro) { this.registro = registro; }

  /* ---------- Búsquedas ---------- */
  static conectarFacturas(fuente) { facturasDe = fuente; }

  static todos() { return baseDatos.db.clientes; }
  static activos() { return baseDatos.db.clientes.filter(c => c.estado === 'activo').map(r => new Cliente(r)); }

  // un operativo solo ve los clientes de los que es responsable
  static visibles(usuario) {
    return usuario.tienePermiso(PERMISOS.CONSULTAR_TODO) ? baseDatos.db.clientes : baseDatos.db.clientes.filter(c => c.responsable === usuario.id);
  }

  static idsVisibles(usuario) { return new Set(Cliente.visibles(usuario).map(c => c.id)); }

  static buscar(id, usuario = null) {
    const registro = baseDatos.db.clientes.find(c => c.id === id);
    if (!registro) throw new ErrorNoEncontrado('El cliente no existe');
    if (usuario && !Cliente.idsVisibles(usuario).has(id)) throw new ErrorPermiso('No tienes acceso a este cliente');
    return new Cliente(registro);
  }

  /* ---------- Alta y edición ---------- */
  static crear(d) {
    if (nifRepetido(d.nif)) throw new ErrorDominio('Ya existe un cliente con ese NIF');
    const tarifa = aNumero(d.tarifa);
    if (tarifa <= 0) throw new ErrorDominio('La tarifa debe ser mayor que 0');

    const registro = {
      id: nuevoId('c', baseDatos.db.clientes), ...datosFiscales(d),
      responsable: d.responsable, alta: d.alta, metodoPago: baseDatos.db.metodosPago[0], estado: 'activo',
      contactos: [ContactoCliente.nuevo({ nombre: d.kNombre, cargo: d.kCargo, email: d.kEmail, tel: d.kTel }, true)],
      sub: { plan: d.plan, tarifa, inicio: d.alta, pausaDesde: null, pausaHasta: null, bajaFecha: null, descuento: null },
    };
    baseDatos.db.clientes.push(registro);
    const cliente = new Cliente(registro);
    cliente.darDeAlta();
    return cliente;
  }

  get id() { return this.registro.id; }
  get suscripcion() { return new Suscripcion(this.registro); }

  // lo que ve la interfaz: el registro más lo calculado
  aDTO() { return { ...this.registro, deuda: this.calcularDeuda(), responsableNombre: nombreUsuario(this.registro.responsable) }; }

  darDeAlta() {
    this.registro.estado = 'activo';
    historial.registrar('Dio de alta al cliente', this.id);
  }

  editar(d) {
    if (nifRepetido(d.nif, this.id)) throw new ErrorDominio('Ya existe otro cliente con ese NIF');
    Object.assign(this.registro, datosFiscales(d), { metodoPago: d.metodoPago });
    if (d.responsable) this.reasignarResponsable(d.responsable);
    historial.registrar('Editó los datos del cliente', this.id);
  }

  reasignarResponsable(usuarioId) { this.registro.responsable = usuarioId; }

  /* ---------- Baja y reactivación ---------- */
  // devuelve si queda con deuda pendiente
  darDeBaja({ fechaBaja, motivo }) {
    const conDeuda = this.tieneFacturasPendientes();
    this.suscripcion.cancelar({ fechaBaja, motivo, conDeuda });
    return conDeuda;
  }

  reactivar() {
    this.registro.estado = 'activo';
    this.registro.sub.bajaFecha = null;
    historial.registrar('Reactivó al cliente', this.id);
  }

  /* ---------- Deuda y facturas ---------- */
  consultarFacturas() { return facturasDe(this.id); }
  calcularDeuda() { return sumar(this.consultarFacturas(), f => f.importePendiente()); }
  tieneFacturasPendientes() { return this.calcularDeuda() > 0; }

  // al pagar la última factura de un cliente "Baja con deuda", pasa a "Baja"
  recalcularDeuda() {
    const deuda = this.calcularDeuda();
    if (this.registro.estado === 'baja_deuda' && deuda === 0) {
      this.registro.estado = 'baja';
      historial.registrar('El cliente pasa a estado Baja (última factura pagada)', this.id);
    }
    return deuda;
  }

  // ObservadorEvento: avisan las facturas del cliente cuando cambia lo que debe
  actualizar(origen, evento) {
    if (evento.clienteId === this.id && evento.afectaDeuda) this.recalcularDeuda();
  }

  // nota libre en el historial del cliente
  comentar(texto) {
    if (!texto.trim()) throw new ErrorDominio('Escribe el comentario antes de añadirlo');
    historial.registrar(texto.trim(), this.id, { tipo: 'comentario' });
  }

  /* ---------- Contactos ---------- */
  agregarContacto(datos) {
    const contacto = ContactoCliente.nuevo(datos);
    this.registro.contactos.push(contacto);
    historial.registrar(`Añadió el contacto ${contacto.nombre}`, this.id);
  }

  eliminarContacto(contactoId) {
    const contactos = this.registro.contactos;
    const contacto = contactos.find(k => k.id === contactoId);
    if (!contacto) throw new ErrorNoEncontrado('El contacto no existe');
    if (contactos.length < 2) throw new ErrorDominio('El cliente necesita al menos un contacto');
    this.registro.contactos = contactos.filter(k => k !== contacto);
    if (!this.registro.contactos.some(k => k.principal)) this.registro.contactos[0].principal = true;
    historial.registrar(`Eliminó el contacto ${contacto.nombre}`, this.id);
  }

  hacerPrincipal(contactoId) {
    this.registro.contactos.forEach(k => k.principal = k.id === contactoId);
    historial.registrar('Cambió el contacto principal', this.id);
  }

  /* ---------- Cambios que necesitan aprobación: validan y describen lo que se pide ---------- */
  validarCambioDePlan(plan, tarifaTexto) {
    const sub = this.registro.sub;
    const tarifa = aNumero(tarifaTexto);
    if (tarifa <= 0) throw new ErrorDominio('La tarifa debe ser mayor que 0');
    if (plan === sub.plan && tarifa === sub.tarifa) throw new ErrorDominio('No has cambiado nada');
    const detalle = plan !== sub.plan
      ? `Cambio de plan: ${sub.plan} → ${plan} (${dineroCorto(tarifa)}/mes)`
      : `Cambio de tarifa: ${dineroCorto(sub.tarifa)} → ${dineroCorto(tarifa)} al mes`;
    return { detalle, payload: { plan, tarifa } };
  }

  validarDescuento(pctTexto, mesesTexto) {
    const pct = aNumero(pctTexto);
    const meses = Math.round(aNumero(mesesTexto));
    if (pct < 1 || pct > 100 || meses < 1) throw new ErrorDominio('Revisa el porcentaje y los meses');
    return { detalle: `Descuento del ${pct} % durante ${plural(meses, 'mes', 'meses')}`, payload: { pct, meses } };
  }
}
