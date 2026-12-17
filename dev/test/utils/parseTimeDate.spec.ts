import { countBusinessDays, parseTimeToDate } from 'src/utils/parseTimeToDate';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

const utc = (iso: string): Date => new Date(`${iso}T00:00:00.000Z`);

describe('date utils', () => {
  // -------------------------------------------------------------------------
  // parseTimeToDate
  // -------------------------------------------------------------------------
  describe('parseTimeToDate', () => {
    const originalTz = process.env.TZ;

    beforeAll(() => {
      process.env.TZ = 'America/Sao_Paulo';
    });

    afterAll(() => {
      process.env.TZ = originalTz;
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('should return a date on 1970-01-01 with the given UTC hours and minutes', () => {
      const result = parseTimeToDate('08:30');

      expect(result.toISOString()).toBe('1970-01-01T08:30:00.000Z');
    });

    it('should reset seconds and milliseconds to zero', () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2025-06-15T12:34:56.789Z'));

      const result = parseTimeToDate('14:05');

      expect(result.getUTCSeconds()).toBe(0);
      expect(result.getUTCMilliseconds()).toBe(0);
    });

    it.each([
      { time: '00:00', expected: '1970-01-01T00:00:00.000Z' },
      { time: '12:00', expected: '1970-01-01T12:00:00.000Z' },
      { time: '23:59', expected: '1970-01-01T23:59:00.000Z' },
    ])('should parse the boundary time $time', ({ time, expected }) => {
      expect(parseTimeToDate(time).toISOString()).toBe(expected);
    });

    it('should not depend on the current system date', () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2030-12-31T15:00:00.000Z'));

      expect(parseTimeToDate('09:15').toISOString()).toBe(
        '1970-01-01T09:15:00.000Z',
      );
    });

    it('should keep 1970-01-01 when executed late at night in a negative UTC offset', () => {
      // 22:00 in São Paulo = 01:00Z of the next day
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2025-06-16T01:00:00.000Z'));

      expect(parseTimeToDate('08:30').toISOString()).toBe(
        '1970-01-01T08:30:00.000Z',
      );
    });

    it('should throw an error when the input is not a valid time', () => {
      expect(() => parseTimeToDate('invalid')).toThrow(
        'Hora inválida: "invalid". Formato esperado: HH:mm',
      );
    });

    it('should treat a null input as an empty time', () => {
      expect(() => parseTimeToDate(null as unknown as string)).toThrow(
        'Hora inválida: "null". Formato esperado: HH:mm',
      );
    });
  });

  // -------------------------------------------------------------------------
  // countBusinessDays
  // -------------------------------------------------------------------------
  describe('countBusinessDays', () => {
    it('should return 0 when start and end are the same day', () => {
      expect(countBusinessDays(utc('2025-01-06'), utc('2025-01-06'))).toBe(0);
    });

    it('should return 0 when the end date is before the start date', () => {
      expect(countBusinessDays(utc('2025-01-10'), utc('2025-01-06'))).toBe(0);
    });

    it('should exclude the start date and include the end date', () => {
      // Monday -> Tuesday
      expect(countBusinessDays(utc('2025-01-06'), utc('2025-01-07'))).toBe(1);
    });

    it('should count 4 business days from Monday to Friday of the same week', () => {
      expect(countBusinessDays(utc('2025-01-06'), utc('2025-01-10'))).toBe(4);
    });

    it('should count 5 business days across a full week', () => {
      // Monday -> next Monday
      expect(countBusinessDays(utc('2025-01-06'), utc('2025-01-13'))).toBe(5);
    });

    it('should skip Saturday and Sunday', () => {
      // Friday -> Monday
      expect(countBusinessDays(utc('2025-01-10'), utc('2025-01-13'))).toBe(1);
    });

    it('should return 0 when the range only covers the weekend', () => {
      // Friday -> Sunday
      expect(countBusinessDays(utc('2025-01-10'), utc('2025-01-12'))).toBe(0);
    });

    it('should count correctly across month boundaries', () => {
      // Friday 2025-01-31 -> Monday 2025-02-03
      expect(countBusinessDays(utc('2025-01-31'), utc('2025-02-03'))).toBe(1);
    });

    it('should include February 29 in leap years', () => {
      // Wednesday 2024-02-28 -> Friday 2024-03-01
      expect(countBusinessDays(utc('2024-02-28'), utc('2024-03-01'))).toBe(2);
    });

    it('should ignore the time of day and compare only UTC calendar days', () => {
      const start = new Date('2025-01-06T23:59:59.999Z'); // Monday
      const end = new Date('2025-01-07T00:00:00.000Z'); // Tuesday

      expect(countBusinessDays(start, end)).toBe(1);
    });

    it('should return 0 for times on the same UTC day', () => {
      const start = new Date('2025-01-06T08:00:00.000Z');
      const end = new Date('2025-01-06T18:00:00.000Z');

      expect(countBusinessDays(start, end)).toBe(0);
    });
  });
});
