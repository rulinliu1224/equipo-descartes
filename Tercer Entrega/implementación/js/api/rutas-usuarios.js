// Rutas de sesión, usuarios, parámetros del sistema y datos de demostración.
import { baseDatos } from '../comun/base-datos.js';
import { PERMISOS } from '../comun/permisos.js';
import { ConfiguracionSistema } from '../comun/configuracion-sistema.js';
import { ErrorAutenticacion } from '../comun/errores.js';
import { UsuarioOperativo } from '../backend/usuarios-permisos/index.js';
import { Cliente } from '../backend/clientes-suscripciones/index.js';

const config = () => ConfiguracionSistema.getInstance();

const aDTO = u => ({ id: u.id, nombre: u.nombre, email: u.email, rol: u.rol, esAdmin: u.esAdministrador() });

export function rutasDeUsuarios(def) {
  /* ---------- Sesión ---------- */
  def('POST', '/sesion', ({ cuerpo, abrirSesion }) => {
    const usuario = UsuarioOperativo.iniciarSesion(cuerpo.email, cuerpo.clave);
    abrirSesion(usuario);
    return aDTO(usuario);
  }, { publica: true });

  // recargar la página mantiene la sesión
  def('POST', '/sesion/restauracion', ({ cuerpo, abrirSesion }) => {
    const usuario = UsuarioOperativo.buscar(cuerpo.usuarioId);
    if (!usuario.activo) throw new ErrorAutenticacion('La cuenta está desactivada');
    abrirSesion(usuario);
    return aDTO(usuario);
  }, { publica: true });

  def('DELETE', '/sesion', ({ usuario, cerrarSesion }) => {
    usuario.cerrarSesion();
    cerrarSesion();
  });

  def('POST', '/sesion/recuperacion', ({ cuerpo }) => UsuarioOperativo.recuperarContrasena(cuerpo.email), { publica: true });

  def('PUT', '/sesion/clave', ({ usuario, cuerpo }) => usuario.cambiarContrasena(cuerpo.actual, cuerpo.nueva, cuerpo.repetida));

  def('GET', '/yo', ({ usuario }) => aDTO(usuario));

  /* ---------- Usuarios ---------- */
  // nombres y roles, para elegir responsables o a quién asignar algo
  def('GET', '/usuarios/directorio', () => UsuarioOperativo.todos().map(u => ({ id: u.id, nombre: u.nombre, rol: u.rol, activo: u.activo })));

  def('GET', '/usuarios', () => UsuarioOperativo.todos().map(u => ({
    id: u.id, nombre: u.nombre, email: u.email, rol: u.rol, activo: u.activo,
    clientesAsignados: Cliente.todos().filter(c => c.responsable === u.id).length,
  })), { permiso: PERMISOS.GESTIONAR_USUARIOS });

  def('POST', '/usuarios', ({ usuario, cuerpo }) => ({ email: usuario.crearUsuario(cuerpo) }), { permiso: PERMISOS.GESTIONAR_USUARIOS });

  def('PUT', '/usuarios/:id/activo', ({ usuario, params }) => ({ activo: usuario.alternarActivo(UsuarioOperativo.buscar(params.id)) }),
    { permiso: PERMISOS.GESTIONAR_USUARIOS });

  def('PUT', '/usuarios/:id/rol', ({ usuario, params, cuerpo }) => usuario.cambiarRol(UsuarioOperativo.buscar(params.id), cuerpo.rol),
    { permiso: PERMISOS.ASIGNAR_ROLES });

  /* ---------- Parámetros del sistema ---------- */
  def('GET', '/parametros', () => ({ ...config().todos(), metodosPago: config().metodosPago }));

  const soloSuperadmin = { permiso: PERMISOS.CONFIGURAR_SISTEMA, mensajeDenegado: 'Solo el superadministrador puede modificar los parámetros' };

  def('PUT', '/parametros/plantillas/:nombre/:campo',
    ({ usuario, params, cuerpo }) => ({ cambiado: usuario.configurarPlantilla(params.nombre, params.campo, cuerpo.valor) }), soloSuperadmin);

  def('PUT', '/parametros/:clave',
    ({ usuario, params, cuerpo }) => ({ cambiado: usuario.configurarSistema(params.clave, cuerpo.valor) }), soloSuperadmin);

  // preferencia de cada usuario; no queda en el historial
  def('PUT', '/preferencias/inactividad', ({ cuerpo }) => { config().actualizar('inactividad', cuerpo.minutos); });

  /* ---------- Datos de demostración ---------- */
  def('POST', '/datos/restablecimiento', ({ usuario, abrirSesion }) => {
    baseDatos.restablecer();
    config().aplicarMoneda();
    abrirSesion(UsuarioOperativo.buscar(usuario.id));   // el usuario de la sesión vuelve a leerse de los datos nuevos
  });
}
