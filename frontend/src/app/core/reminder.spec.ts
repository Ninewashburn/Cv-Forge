import { describe, expect, it } from 'vitest';

import { dayIn, isDue, reminderFile } from './reminder';

describe('relances', () => {
  const now = new Date(2026, 11, 31, 23, 30);

  it('compte en jours du calendrier local, même le soir du 31 décembre', () => {
    expect(dayIn(0, now)).toBe('2026-12-31');
    expect(dayIn(7, now)).toBe('2027-01-07');
  });

  it('signale une relance du jour ou en retard, pas une relance à venir', () => {
    expect(isDue('2026-12-31', now)).toBe(true);
    expect(isDue('2026-12-01', now)).toBe(true);
    expect(isDue('2027-01-01', now)).toBe(false);
    expect(isDue(null, now)).toBe(false);
  });

  it('écrit un événement d une journée que les agendas acceptent', async () => {
    const text = await reminderFile('Dev, Angular; CDI', '2027-01-31', 'abc').text();
    expect(text).toContain('DTSTART;VALUE=DATE:20270131\r\n');
    expect(text).toContain('DTEND;VALUE=DATE:20270201\r\n');
    expect(text).toContain('SUMMARY:Relancer : Dev\\, Angular\\; CDI\r\n');
  });
});
