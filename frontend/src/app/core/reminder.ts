/** Relances : dates locales au format AAAA-MM-JJ, et fichier pour l'agenda. */

const pad = (n: number): string => String(n).padStart(2, '0');

export function dayIn(days: number, from = new Date()): string {
  const day = new Date(from.getFullYear(), from.getMonth(), from.getDate() + days);
  return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
}

/** La relance est pour aujourd'hui, ou déjà passée. */
export const isDue = (day: string | null, now = new Date()): boolean =>
  day !== null && day <= dayIn(0, now);

/** Événement d'une journée, avec alerte à 9 h. Lu par tous les agendas : c'est
 *  lui qui prévient, puisque CVForge ne surveille rien une fois fermé. */
export function reminderFile(title: string, day: string, id: string): Blob {
  const compact = (value: string): string => value.replaceAll('-', '');
  const [year, month, date] = day.split('-').map(Number);
  const next = dayIn(1, new Date(year, month - 1, date));
  const summary = `Relancer : ${title}`.replace(/[\\;,]/g, '\\$&').replace(/\s+/g, ' ');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//CVForge//FR',
    'BEGIN:VEVENT',
    `UID:${id}@cvforge`,
    `DTSTAMP:${compact(dayIn(0))}T000000Z`,
    `DTSTART;VALUE=DATE:${compact(day)}`,
    `DTEND;VALUE=DATE:${compact(next)}`,
    `SUMMARY:${summary}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'TRIGGER:PT9H',
    `DESCRIPTION:${summary}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ];
  return new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
}
