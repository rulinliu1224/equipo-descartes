// API REST interna. La interfaz (y cualquier sistema externo) solo llega al backend por aquí:
// cada llamada se autentica, pasa por el Proxy de control de acceso y devuelve una copia de los datos.
import { baseDatos } from '../comun/base-datos.js';
import { contexto } from '../comun/contexto.js';
import { ErrorAutenticacion, ErrorDominio, ErrorNoEncontrado, ErrorPermiso } from '../comun/errores.js';
import { conectarComponentes } from '../backend/sistema.js';
import { ProxyControlAcceso } from '../backend/usuarios-permisos/index.js';
import { rutasDeUsuarios } from './rutas-usuarios.js';
import { rutasDeClientes } from './rutas-clientes.js';
import { rutasDeFacturas } from './rutas-facturas.js';
import { rutasDeControl } from './rutas-control.js';

export class ErrorApi extends Error {
  constructor(estado, mensaje) {
    super(mensaje);
    this.estado = estado;
  }
}

// de más específico a más general: todos heredan de ErrorDominio
const ESTADOS_HTTP = [[ErrorAutenticacion, 401], [ErrorPermiso, 403], [ErrorNoEncontrado, 404], [ErrorDominio, 422]];

function aErrorApi(error) {
  if (error instanceof ErrorApi) return error;
  const [, estado] = ESTADOS_HTTP.find(([clase]) => error instanceof clase) ?? [];
  if (estado) return new ErrorApi(estado, error.message);
  console.error(error);
  return new ErrorApi(500, 'Ha ocurrido un error inesperado');
}

/* ---------- Tabla de rutas ---------- */
const rutas = [];

// opciones: publica (no pide sesión), permiso, mensajeDenegado, solicitante(ctx) → id de quien lo pidió
function definir(metodo, patron, manejador, opciones = {}) {
  const nombres = [];
  const texto = patron.replace(/:(\w+)/g, (_, nombre) => { nombres.push(nombre); return '([^/]+)'; });
  rutas.push({ metodo, patron, regex: new RegExp(`^${texto}$`), nombres, manejador, opciones });
}

function buscarRuta(metodo, ruta) {
  for (const candidata of rutas) {
    const encaje = candidata.metodo === metodo && candidata.regex.exec(ruta);
    if (encaje) {
      const params = Object.fromEntries(candidata.nombres.map((nombre, i) => [nombre, decodeURIComponent(encaje[i + 1])]));
      return { ...candidata, params };
    }
  }
  throw new ErrorApi(404, `No existe la ruta ${metodo} ${ruta}`);
}

/* ---------- Sesión y llamadas ---------- */
const proxy = new ProxyControlAcceso();
let usuarioSesion = null;

function abrirSesion(usuario) {
  usuarioSesion = usuario;
  contexto.usuario = usuario;
}

const cerrarSesion = () => abrirSesion(null);

function llamar(metodo, ruta, datos = {}) {
  try {
    const { manejador, opciones, params } = buscarRuta(metodo, ruta);
    if (!opciones.publica && !usuarioSesion) throw new ErrorAutenticacion('La sesión no está iniciada');

    contexto.usuario = usuarioSesion;
    const lectura = metodo === 'GET';
    const ctx = { usuario: usuarioSesion, params, consulta: lectura ? datos : {}, cuerpo: lectura ? {} : datos, abrirSesion, cerrarSesion };
    const operacion = {
      nombre: `${metodo} ${ruta}`, permiso: opciones.permiso, mensajeDenegado: opciones.mensajeDenegado,
      solicitanteId: opciones.solicitante?.(ctx), ejecutar: () => manejador(ctx),
    };
    const resultado = opciones.publica ? operacion.ejecutar() : proxy.ejecutar(usuarioSesion, operacion);
    return structuredClone(resultado ?? null);   // la interfaz recibe copias, nunca los datos reales
  } catch (error) {
    throw aErrorApi(error);
  } finally {
    if (metodo !== 'GET') baseDatos.guardar();
  }
}

export const api = {
  get: (ruta, consulta) => llamar('GET', ruta, consulta),
  post: (ruta, cuerpo) => llamar('POST', ruta, cuerpo),
  put: (ruta, cuerpo) => llamar('PUT', ruta, cuerpo),
  delete: ruta => llamar('DELETE', ruta),
};

// carga los datos y deja listo el backend
export async function iniciarApi() {
  await baseDatos.cargar('datos.json');
  conectarComponentes();
}

[rutasDeUsuarios, rutasDeClientes, rutasDeFacturas, rutasDeControl].forEach(registrar => registrar(definir));
