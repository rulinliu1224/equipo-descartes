// Usuarios, roles y permisos. Cada rol es una clase que hereda del anterior (operativo < administrador < superadministrador).
import { baseDatos } from '../../comun/base-datos.js';
import { PERMISOS } from '../../comun/permisos.js';
import { ahoraISO } from '../../comun/reloj.js';
import { ConfiguracionSistema } from '../../comun/configuracion-sistema.js';
import { nuevoId } from '../../comun/numeros.js';
import { NOMBRES } from '../../comun/nombres-estado.js';
import { ErrorAutenticacion, ErrorDominio, ErrorNoEncontrado, ErrorPermiso } from '../../comun/errores.js';
import { Aprobacion, estadoSistema, historial } from '../control-seguimiento/index.js';
import { CreadorNotificador } from '../externos/notificaciones.js';

const DOMINIO = /^[^@\s]+@turbineh\.com$/;
const CLAVE_INICIAL = 'demo1234';

let facturacion = null;  // la conecta el arranque: este componente no depende del de facturación

export class Permiso {
  constructor(idPermiso, comentario = '') { Object.assign(this, { idPermiso, comentario }); }
}

export class UsuarioOperativo {
  constructor(registro) { this.registro = registro; }

  static conectarFacturacion(servicio) { facturacion = servicio; }

  // la clase de un usuario depende de su rol
  static desdeRegistro(registro) {
    return registro ? new CLASES[registro.rol](registro) : null;
  }

  static buscar(id) {
    const registro = baseDatos.db.usuarios.find(u => u.id === id);
    if (!registro) throw new ErrorNoEncontrado('El usuario no existe');
    return UsuarioOperativo.desdeRegistro(registro);
  }

  static todos() { return baseDatos.db.usuarios.map(UsuarioOperativo.desdeRegistro); }

  get id() { return this.registro.id; }
  get nombre() { return this.registro.nombre; }
  get email() { return this.registro.email; }
  get rol() { return this.registro.rol; }
  get activo() { return this.registro.activo; }

  /* ---------- Sesión ---------- */
  static iniciarSesion(email, password) {
    const correo = email.trim().toLowerCase();
    if (!DOMINIO.test(correo)) throw new ErrorAutenticacion('Solo se admiten cuentas @turbineh.com.');
    const registro = baseDatos.db.usuarios.find(u => u.email === correo);
    if (registro?.pass !== password) {
      historial.registrar(`Intento de acceso fallido (${correo})`, null, { usuarioId: null });
      throw new ErrorAutenticacion('Correo o contraseña incorrectos.');
    }
    if (!registro.activo) {
      historial.registrar(`Acceso denegado: cuenta desactivada (${correo})`, null, { usuarioId: null });
      throw new ErrorAutenticacion('Tu cuenta está desactivada. Contacta con un administrador.');
    }
    historial.registrar('Inició sesión', null, { usuarioId: registro.id });
    return UsuarioOperativo.desdeRegistro(registro);
  }

  cerrarSesion() { historial.registrar('Cerró sesión'); }

  // siempre responde igual, exista o no la cuenta
  static recuperarContrasena(email) {
    if (!/@turbineh\.com$/i.test(email.trim())) throw new ErrorDominio('Solo se admiten cuentas @turbineh.com');
    const registro = baseDatos.db.usuarios.find(u => u.email === email.trim().toLowerCase());
    if (registro?.activo) {
      CreadorNotificador.paraCanal('email').notificar(registro.email, { asunto: 'Restablece tu contraseña', cuerpo: 'Usa este enlace para elegir una contraseña nueva. Caduca en 1 hora.' });
    }
  }

  cambiarContrasena(actual, nueva, repetida) {
    if (actual !== this.registro.pass) throw new ErrorDominio('La contraseña actual no es correcta');
    if (nueva.length < 8) throw new ErrorDominio('La nueva contraseña debe tener al menos 8 caracteres');
    if (nueva !== repetida) throw new ErrorDominio('Las contraseñas no coinciden');
    this.registro.pass = nueva;
    historial.registrar('Cambió su contraseña');
  }

  /* ---------- Permisos ---------- */
  tienePermiso(permiso) {
    return PERMISOS_DEL_ROL[this.rol].includes(permiso) || (this.registro.permisos ?? []).some(p => p.id === permiso);
  }

  esAdministrador() { return this.tienePermiso(PERMISOS.CONSULTAR_TODO); }

  /* ---------- Operaciones que necesitan aprobación (patrón Command) ---------- */
  // Pide a un administrador que apruebe el comando. Devuelve la aprobación.
  solicitarAprobacion(comando) {
    const aprobacion = Aprobacion.solicitar(comando, this);
    historial.registrar(`Solicitó: ${comando.detalle}`, comando.clienteId);
    return aprobacion;
  }

  // un operativo pide; el administrador aplica directamente. Devuelve si se ha aplicado.
  solicitarOAplicar(comando) {
    this.solicitarAprobacion(comando);
    return false;
  }

  generarFactura(cliente, fechaEmision, fechaVencimiento, lineas, emitir = false) {
    return facturacion.crearBorrador({ clienteId: cliente.id, emision: fechaEmision, vence: fechaVencimiento, lineas }, emitir);
  }
}

export class Administrador extends UsuarioOperativo {
  solicitarOAplicar(comando) {
    comando.ejecutar();
    historial.registrar(`Aplicó: ${comando.detalle}`, comando.clienteId);
    return true;
  }

  crearUsuario({ nombre, email, rol }) {
    const correo = email.trim().toLowerCase();
    if (!DOMINIO.test(correo)) throw new ErrorDominio('Solo se admiten cuentas @turbineh.com');
    if (baseDatos.db.usuarios.some(u => u.email === correo)) throw new ErrorDominio('Ya existe un usuario con ese correo');
    if (rol !== 'operativo' && !this.tienePermiso(PERMISOS.ASIGNAR_ROLES)) throw new ErrorPermiso('Solo el superadministrador puede dar otros roles');
    baseDatos.db.usuarios.push({ id: nuevoId('u', baseDatos.db.usuarios), nombre: nombre.trim(), email: correo, pass: CLAVE_INICIAL, rol, activo: true });
    historial.registrar(`Dio de alta al usuario ${correo}`);
    return correo;
  }

  // activa o desactiva; devuelve si queda activo
  alternarActivo(usuario) {
    if (usuario.id === this.id) throw new ErrorPermiso('No puedes desactivar tu propia cuenta');
    if (usuario.rol !== 'operativo' && !this.tienePermiso(PERMISOS.ASIGNAR_ROLES)) throw new ErrorPermiso('Solo el superadministrador puede cambiar a otros administradores');
    usuario.registro.activo = !usuario.registro.activo;
    historial.registrar(`${usuario.activo ? 'Activó' : 'Desactivó'} al usuario ${usuario.email}`);
    return usuario.activo;
  }

  desactivarUsuario(usuario) { if (usuario.activo) this.alternarActivo(usuario); }

  asignarPermiso(usuario, permiso) {
    const extra = usuario.registro.permisos ??= [];
    if (!extra.some(p => p.id === permiso.idPermiso)) extra.push({ id: permiso.idPermiso, fechaAsignacion: ahoraISO() });
    historial.registrar(`Asignó el permiso ${permiso.idPermiso} a ${usuario.email}`);
  }

  revocarPermiso(usuario, permiso) {
    usuario.registro.permisos = (usuario.registro.permisos ?? []).filter(p => p.id !== permiso.idPermiso);
    historial.registrar(`Revocó el permiso ${permiso.idPermiso} a ${usuario.email}`);
  }
}

export class Superadministrador extends Administrador {
  cambiarRol(usuario, rol) {
    if (!CLASES[rol]) throw new ErrorDominio('Rol no válido');
    usuario.registro.rol = rol;
    historial.registrar(`Cambió el rol de ${usuario.email} a ${NOMBRES.rol[rol]}`);
  }

  // clave: un parámetro de ConfiguracionSistema. Devuelve si ha cambiado.
  configurarSistema(clave, valor) {
    return this.#registrar(ConfiguracionSistema.getInstance().actualizar(clave, valor));
  }

  configurarPlantilla(nombre, campo, valor) {
    return this.#registrar(ConfiguracionSistema.getInstance().actualizarPlantilla(nombre, campo, valor));
  }

  consultarEstadoSistema() { return estadoSistema.consultar(); }

  #registrar(descripcion) {
    if (descripcion) historial.registrar(descripcion, null, { tipo: 'datos' });
    return descripcion !== null;
  }
}

const CLASES = { operativo: UsuarioOperativo, admin: Administrador, superadmin: Superadministrador };

const ADMIN = [PERMISOS.CONSULTAR_TODO, PERMISOS.APLICAR_SIN_APROBACION, PERMISOS.RESOLVER_APROBACIONES, PERMISOS.GENERAR_RECURRENTES,
  PERMISOS.GESTIONAR_PLANES, PERMISOS.CONSULTAR_SISTEMA, PERMISOS.GESTIONAR_USUARIOS];

const PERMISOS_DEL_ROL = {
  operativo: [],
  admin: ADMIN,
  superadmin: [...ADMIN, PERMISOS.ASIGNAR_ROLES, PERMISOS.CONFIGURAR_SISTEMA],
};
