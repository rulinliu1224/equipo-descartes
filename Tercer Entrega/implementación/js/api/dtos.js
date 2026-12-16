// Lo que la API devuelve: los registros más los nombres ya resueltos, para que la interfaz no busque en los datos.
import { nombreUsuario, nombreCliente } from '../comun/directorio.js';
import { Cliente } from '../backend/clientes-suscripciones/index.js';

// qué puede ver el usuario: un operativo solo lo suyo
export const alcance = usuario => ({ verTodo: usuario.esAdministrador(), usuarioId: usuario.id, clienteIds: Cliente.idsVisibles(usuario) });

export const aprobacionDTO = a => ({
  ...a,
  clienteNombre: nombreCliente(a.clienteId),
  solicitadaPorNombre: nombreUsuario(a.solicitadaPor),
  resueltaPorNombre: a.resueltaPor ? nombreUsuario(a.resueltaPor) : null,
});

export const incidenciaDTO = i => ({
  ...i,
  clienteNombre: nombreCliente(i.clienteId),
  asignadaNombre: i.asignadaA ? nombreUsuario(i.asignadaA) : null,
  comentarios: i.comentarios.map(m => ({ ...m, porNombre: nombreUsuario(m.por) })),
});

export const historialDTO = l => ({
  ...l,
  usuarioNombre: nombreUsuario(l.usuarioId),
  clienteNombre: l.clienteId ? nombreCliente(l.clienteId) : null,
});
