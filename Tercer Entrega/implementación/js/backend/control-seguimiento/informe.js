// Informe: calcula los informes de facturación y el panel de inicio, y los prepara para exportar.
// Trabaja con las facturas que le pasa quien lo llama (ya limitadas a lo que el usuario puede ver).
import { baseDatos } from '../../comun/base-datos.js';
import { contexto } from '../../comun/contexto.js';
import { hoy, mesActual, horaActual } from '../../comun/reloj.js';
import { dos, diasDelMes, diasEntre, sumarDias, sumarMeses, mesLargo, mesCorto } from '../../comun/fechas.js';
import { sumar, redondear, conComa } from '../../comun/numeros.js';
import { nombreUsuario } from '../../comun/directorio.js';
import { nombreEstado } from '../../comun/nombres-estado.js';

export const PARAMETROS_INICIALES = { preset: 'anyo', desde: '', hasta: '', agrupar: 'mes', estado: 'todas', plan: '', cliente: '', resp: '', comparar: false };
const NOMBRES_AGRUPACION = { mes: 'Mes', trimestre: 'Trimestre', cliente: 'Cliente', plan: 'Plan', responsable: 'Responsable' };

/* ---------- Periodo ---------- */
// desde el primer día del mes "desde" hasta el último del mes "hasta"
function meses(desde, hasta) {
  const [año, mes] = hasta.split('-').map(Number);
  return [`${desde}-01`, `${hasta}-${dos(diasDelMes(año, mes))}`];
}

export function rango(p) {
  const mes = mesActual();
  const año = +mes.slice(0, 4);
  const trimestre = `${año}-${dos(Math.floor((+mes.slice(5) - 1) / 3) * 3 + 1)}`;
  const desdeTrimestre = inicio => meses(inicio, sumarMeses(inicio, 2));

  switch (p.preset) {
    case 'mes': return meses(mes, mes);
    case 'mes_ant': return meses(sumarMeses(mes, -1), sumarMeses(mes, -1));
    case 'trim': return desdeTrimestre(trimestre);
    case 'trim_ant': return desdeTrimestre(sumarMeses(trimestre, -3));
    case 'anyo': return [`${año}-01-01`, `${año}-12-31`];
    case 'anyo_ant': return [`${año - 1}-01-01`, `${año - 1}-12-31`];
    case 'ult12': return meses(sumarMeses(mes, -11), mes);
    default: return [p.desde, p.hasta];
  }
}

/* ---------- Cálculos ---------- */
function totales(facturas) {
  const cobradas = facturas.filter(f => f.estado === 'cobrada');
  const conFecha = cobradas.filter(f => f.pagadaEn);
  const deEstado = estado => sumar(facturas.filter(f => f.estado === estado), f => f.total);
  return {
    n: facturas.length,
    facturado: sumar(facturas, f => f.total),
    cobrado: sumar(cobradas, f => f.total),
    pendiente: deEstado('pendiente'),
    mora: deEstado('mora'),
    plazo: conFecha.length ? Math.round(sumar(conFecha, f => diasEntre(f.emision, f.pagadaEn)) / conFecha.length) : null,
  };
}

const trimestreDe = periodo => `${periodo.slice(0, 4)}-T${Math.floor((+periodo.slice(5, 7) - 1) / 3) + 1}`;
const esTemporal = p => p.agrupar === 'mes' || p.agrupar === 'trimestre';

export class Informe {
  constructor(parametros) { this.parametros = { ...PARAMETROS_INICIALES, ...parametros }; }

  // grupos por mes o trimestre, incluidos los que no tienen facturas
  #gruposPorTiempo(facturas, desde, hasta) {
    const p = this.parametros;
    const claveDe = periodo => p.agrupar === 'mes' ? periodo : trimestreDe(periodo);
    const claves = new Set();
    for (let m = desde.slice(0, 7); m <= hasta.slice(0, 7); m = sumarMeses(m, 1)) claves.add(claveDe(m));

    return [...claves].map(clave => {
      const año = clave.slice(0, 4);
      const corto = p.agrupar === 'mes'
        ? mesCorto(clave)[0].toUpperCase() + mesCorto(clave).slice(1) + (claves.size > 12 ? ' ' + año.slice(2) : '')
        : `${clave.slice(5)} ${año.slice(2)}`;
      return {
        nombre: p.agrupar === 'mes' ? mesLargo(clave) : `${clave.slice(5)} ${año}`,
        corto,
        ...totales(facturas.filter(f => claveDe(f.emision.slice(0, 7)) === clave)),
      };
    });
  }

  // grupos por cliente, plan o responsable, de más a menos facturado
  #gruposPorCampo(facturas) {
    const p = this.parametros;
    const claveDe = f => ({ cliente: f.cliente.id, plan: f.cliente.plan, responsable: f.cliente.responsable }[p.agrupar]);
    const nombre = (clave, lista) => {
      if (p.agrupar === 'cliente') return lista[0].cliente.nombre;
      return p.agrupar === 'plan' ? clave : nombreUsuario(clave);
    };
    return Object.entries(Object.groupBy(facturas, claveDe))
      .map(([clave, lista]) => ({ clave, nombre: nombre(clave, lista), ...totales(lista) }))
      .sort((a, b) => b.facturado - a.facturado);
  }

  #facturasDelInforme(facturas, desde, hasta) {
    const p = this.parametros;
    return facturas.filter(f => f.emision >= desde && f.emision <= hasta
      && (p.estado === 'todas' || f.estado === p.estado)
      && (!p.plan || f.cliente.plan === p.plan)
      && (!p.cliente || f.cliente.id === p.cliente)
      && (!p.resp || f.cliente.responsable === p.resp));
  }

  // [desde, hasta] del periodo elegido
  periodo() { return rango(this.parametros); }

  // facturas: las emitidas que puede ver el usuario. Devuelve el informe, o { error }.
  generar(facturas) {
    const p = this.parametros;
    const [desde, hasta] = rango(p);
    if (!desde || !hasta || desde > hasta) {
      return { error: 'El rango de fechas no es válido: la fecha de inicio debe ser anterior o igual a la de fin.' };
    }
    const delPeriodo = this.#facturasDelInforme(facturas, desde, hasta);

    // el periodo anterior dura lo mismo que el elegido
    let anterior = null;
    if (p.comparar) {
      const dias = diasEntre(desde, hasta) + 1;
      anterior = totales(this.#facturasDelInforme(facturas, sumarDias(desde, -dias), sumarDias(desde, -1)));
    }

    const grupos = esTemporal(p) ? this.#gruposPorTiempo(delPeriodo, desde, hasta) : this.#gruposPorCampo(delPeriodo);
    return { desde, hasta, facturas: delPeriodo, total: totales(delPeriodo), anterior, grupos };
  }

  /* ---------- Exportación ---------- */
  exportarCSV(tipo, informe) {
    const decimal = n => conComa(redondear(n));
    const filas = tipo === 'resumen'
      ? [
        [NOMBRES_AGRUPACION[this.parametros.agrupar], 'Facturas', 'Facturado', 'Cobrado', 'Pendiente', 'Vencido'],
        ...[...informe.grupos.map(g => [g.nombre, g]), ['Total', informe.total]]
          .map(([nombre, g]) => [nombre, g.n, decimal(g.facturado), decimal(g.cobrado), decimal(g.pendiente), decimal(g.mora)]),
      ]
      : [
        ['Nº', 'Cliente', 'NIF', 'Emisión', 'Vencimiento', 'Base', 'IVA', 'Total', 'Estado'],
        ...informe.facturas.map(f => [f.num, f.cliente.nombre, f.cliente.nif, f.emision, f.vence,
          decimal(f.importes.base), decimal(f.importes.iva), decimal(f.importes.total), nombreEstado('factura', f.estado)]),
      ];
    return { nombre: `informe_${tipo}_${informe.desde}_${informe.hasta}.csv`, filas };
  }

  // la impresión la hace el navegador: el documento es la propia pantalla
  exportarPDF() { return { imprimir: true }; }

  // listados completos de lo que el usuario puede ver
  static exportarFacturas(facturas) {
    return {
      nombre: 'facturas.csv',
      filas: [
        ['Nº', 'Cliente', 'NIF', 'Emisión', 'Vencimiento', 'Base', 'IVA', 'Total', 'Estado'],
        ...facturas.map(f => [f.num, f.cliente.nombre, f.cliente.nif, f.emision, f.vence,
          f.importes.base, f.importes.iva, f.importes.total, nombreEstado('factura', f.estado)]),
      ],
    };
  }

  static exportarClientes(clientes) {
    return {
      nombre: 'clientes.csv',
      filas: [
        ['Cliente', 'NIF', 'Email', 'Teléfono', 'Plan', 'Tarifa', 'Responsable', 'Estado', 'Deuda'],
        ...clientes.map(c => [c.nombre, c.nif, c.email, c.telefono, c.sub.plan, c.sub.tarifa,
          c.responsableNombre, nombreEstado('cliente', c.estado), c.deuda]),
      ],
    };
  }

  /* ---------- Informes guardados ---------- */
  static guardados(usuario) {
    return baseDatos.db.informes.filter(r => r.compartido || r.creadoPor === usuario.id);
  }

  guardar(nombre, compartido) {
    const params = { ...this.parametros };
    if (params.preset !== 'custom') params.desde = params.hasta = '';
    const registro = { id: 'r' + baseDatos.db.seq.inf++, nombre, creadoPor: contexto.usuario.id, fecha: hoy(), compartido, params };
    baseDatos.db.informes.push(registro);
    return registro;
  }

  static eliminar(id) { baseDatos.db.informes = baseDatos.db.informes.filter(r => r.id !== id); }
}

/* ---------- Panel de inicio ---------- */
const ultimosMeses = n => Array.from({ length: n }, (_, i) => sumarMeses(mesActual(), i - n + 1));

// facturas: emitidas y visibles; clientes: visibles; aprobaciones y actividad: ya filtradas por el usuario
export function generarPanel({ facturas, clientes, aprobaciones, actividad }) {
  const mes = mesActual();
  const delPeriodo = periodo => facturas.filter(f => f.emision.startsWith(periodo));
  const conEstado = (lista, estado) => lista.filter(f => f.estado === estado);

  const facturado = sumar(delPeriodo(mes), f => f.total);
  const anterior = sumar(delPeriodo(sumarMeses(mes, -1)), f => f.total);
  const pendientes = conEstado(facturas, 'pendiente');
  const enMora = conEstado(facturas, 'mora');
  const trimestre = ultimosMeses(3).flatMap(delPeriodo);

  return {
    mes, hora: horaActual(),
    facturado,
    variacion: anterior ? Math.round((facturado - anterior) / anterior * 1000) / 10 : 0,
    pendientes: { n: pendientes.length, total: sumar(pendientes, f => f.total) },
    enMora: { n: enMora.length, total: sumar(enMora, f => f.total), clientes: new Set(enMora.map(f => f.cliente.id)).size },
    clientesActivos: clientes.filter(c => c.estado === 'activo').length,
    altas: clientes.filter(c => c.alta.startsWith(mes)).length,
    barras: ultimosMeses(8).map(p => ({
      nombre: mesCorto(p)[0].toUpperCase() + mesCorto(p).slice(1),
      titulo: mesLargo(p),
      facturado: sumar(delPeriodo(p), f => f.total),
      cobrado: sumar(conEstado(delPeriodo(p), 'cobrada'), f => f.total),
    })),
    trimestre: { cobradas: conEstado(trimestre, 'cobrada').length, pendientes: conEstado(trimestre, 'pendiente').length, enMora: conEstado(trimestre, 'mora').length },
    recientes: [...facturas].sort((a, b) => b.emision.localeCompare(a.emision) || b.num.localeCompare(a.num)).slice(0, 6),
    aprobaciones: aprobaciones.filter(a => a.estado === 'pendiente').slice(0, 3),
    actividad: actividad.slice(0, 5),
  };
}
