// IControl: lo que el componente Control y seguimiento ofrece a los demás.
// Los otros componentes solo importan este archivo, nunca los de dentro.
export { historial } from './historial.js';
export { Comando, registroComandos } from './comando.js';
export { Aprobacion } from './aprobacion.js';
export { Incidencia } from './incidencia.js';
export { Informe, generarPanel } from './informe.js';
export { estadoSistema } from './estado-sistema.js';
