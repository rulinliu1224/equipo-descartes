// Cómo se llama cada estado. Lo usan la interfaz (etiquetas) y el backend (historial y CSV).
export const NOMBRES = {
  factura: { cobrada: 'Cobrada', pendiente: 'Pendiente', mora: 'En mora', borrador: 'Borrador', aprobacion: 'Pendiente de aprobación', parcial: 'Pago parcial', disputa: 'En disputa' },
  cliente: { activo: 'Activo', pausa: 'En pausa', baja_deuda: 'Baja con deuda', baja: 'Baja' },
  incidencia: { abierta: 'Abierta', curso: 'En curso', resuelta: 'Resuelta', cerrada: 'Cerrada' },
  prioridad: { alta: 'Alta', media: 'Media', baja: 'Baja' },
  aprobacion: { pendiente: 'Pendiente', aprobada: 'Aprobada', rechazada: 'Rechazada' },
  servicio: { operativo: 'Operativo', degradado: 'Degradado', caido: 'Caído' },
  proceso: { ok: 'Correcto', aviso: 'Con avisos', error: 'Con errores' },
  usuario: { true: 'Activo', false: 'Desactivado' },
  rol: { operativo: 'Operativo', admin: 'Administrador', superadmin: 'Superadministrador' },
};

export const nombreEstado = (grupo, valor) => NOMBRES[grupo][valor];
