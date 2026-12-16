// Identificadores de los permisos (clase Permiso). Qué rol tiene cuáles se decide en usuarios-permisos.
export const PERMISOS = {
  CONSULTAR_TODO: 'consultar_todo',               // ver todos los clientes, facturas e historial
  APLICAR_SIN_APROBACION: 'aplicar_sin_aprobacion', // cambios de tarifa, descuentos y facturas grandes
  RESOLVER_APROBACIONES: 'resolver_aprobaciones',
  GENERAR_RECURRENTES: 'generar_recurrentes',
  GESTIONAR_PLANES: 'gestionar_planes',
  CONSULTAR_SISTEMA: 'consultar_sistema',
  GESTIONAR_USUARIOS: 'gestionar_usuarios',
  ASIGNAR_ROLES: 'asignar_roles',
  CONFIGURAR_SISTEMA: 'configurar_sistema',
};
