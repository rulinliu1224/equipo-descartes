// Fechas como texto "AAAA-MM-DD" o "AAAA-MM-DDThh:mm". Las usan el backend y la interfaz.
export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

export const dos = n => String(n).padStart(2, '0');
export const aISO = d => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
export const aFecha = s => new Date(s.length <= 10 ? s + 'T12:00:00' : s);
export const diasDelMes = (año, mes) => new Date(año, mes, 0).getDate();
export const diasEntre = (a, b) => Math.round((aFecha(b) - aFecha(a)) / 86400000);

export function sumarDias(fecha, dias) {
  const d = aFecha(fecha);
  d.setDate(d.getDate() + dias);
  return aISO(d);
}

// periodo es "AAAA-MM"
export function sumarMeses(periodo, n) {
  const [año, mes] = periodo.split('-').map(Number);
  return aISO(new Date(año, mes - 1 + n, 1)).slice(0, 7);
}

export const mesLargo = periodo => `${MESES[+periodo.slice(5, 7) - 1]} ${periodo.slice(0, 4)}`;
export const mesCorto = periodo => MESES[+periodo.slice(5, 7) - 1].slice(0, 3);

export function fecha(s) {
  if (!s) return '—';
  const d = aFecha(s);
  const año = d.getFullYear() === 2026 ? '' : ` ${d.getFullYear()}`;
  return `${dos(d.getDate())} ${MESES[d.getMonth()].slice(0, 3)}${año}`;
}

export function fechaHora(s) {
  if (!s) return '—';
  return fecha(s) + (s.length > 10 ? ' · ' + s.slice(11, 16) : '');
}

export const fechaLarga = s => aFecha(s).toLocaleDateString('es-ES', { day: '2-digit', month: 'long', year: 'numeric' });
