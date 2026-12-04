import moment from 'moment';

const TIME_FORMATS = [
  'YYYY-MM-DD HH:mm',
  'YYYY-MM-DD H:mm',
  'YYYY-MM-DD HH:mm:ss',
  'YYYY-MM-DD H:mm:ss',
];

/**
 * Converte uma hora ("HH:mm" ou "HH:mm:ss") num Date fixo em
 * 1970-01-01, em UTC. O resultado é sempre o mesmo, seja qual for
 * a hora atual ou o fuso horário do servidor.
 */
export function parseTimeToDate(time: string): Date {
  const value = time?.trim() ?? '';

  const m = moment.utc(`1970-01-01 ${value}`, TIME_FORMATS, true); // true = modo estrito

  // O moment aceita "24:00" e passa-o para 1970-01-02. A segunda condição rejeita esse caso.
  if (!m.isValid() || m.format('YYYY-MM-DD') !== '1970-01-01') {
    throw new Error(`Hora inválida: "${time}". Formato esperado: HH:mm`);
  }

  return m.toDate();
}

export function countBusinessDays(startDate: Date, endDate: Date): number {
  const start = moment.utc(startDate).startOf('day');
  const end = moment.utc(endDate).startOf('day');

  let count = 0;

  const current = start.clone();

  while (current.isBefore(end)) {
    current.add(1, 'day');
    const dayOfWeek = current.isoWeekday(); // 1 (seg) a 7 (dom)
    if (dayOfWeek <= 5) {
      count++;
    }
  }

  return count;
}
