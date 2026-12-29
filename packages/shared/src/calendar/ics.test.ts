import { describe, expect, it } from 'vitest'
import { buildIcs } from './ics'

const now = new Date('2026-12-27T21:00:00Z')

describe('buildIcs', () => {
  it('builds an all-day event with a reminder the evening before', () => {
    const ics = buildIcs(
      [
        {
          uid: 'bill-1@finance-wolf',
          date: '2026-12-28',
          summary: 'Pagar luz',
          description: 'Partida 123',
        },
      ],
      now,
    )

    expect(ics).toBe(
      [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Finance Wolf//ES',
        'CALSCALE:GREGORIAN',
        'X-WR-CALNAME:Finance Wolf',
        'BEGIN:VEVENT',
        'UID:bill-1@finance-wolf',
        'DTSTAMP:20261227T210000Z',
        'DTSTART;VALUE=DATE:20261228',
        'DTEND;VALUE=DATE:20261229',
        'TRANSP:TRANSPARENT',
        'SUMMARY:Pagar luz',
        'DESCRIPTION:Partida 123',
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        'DESCRIPTION:Pagar luz',
        'TRIGGER:-PT15H',
        'END:VALARM',
        'END:VEVENT',
        'END:VCALENDAR',
        '',
      ].join('\r\n'),
    )
  })

  it('escapes special characters and rolls the end date over month and year', () => {
    const ics = buildIcs(
      [{ uid: 'a@x', date: '2026-12-31', summary: 'A, B; C\\D', description: 'line1\nline2' }],
      now,
    )

    expect(ics).toContain('SUMMARY:A\\, B\\; C\\\\D')
    expect(ics).toContain('DESCRIPTION:line1\\nline2')
    expect(ics).toContain('DTEND;VALUE=DATE:20270101')
  })

  it('folds lines longer than 75 bytes', () => {
    const ics = buildIcs([{ uid: 'a@x', date: '2026-12-28', summary: 'x'.repeat(200) }], now)

    for (const line of ics.split('\r\n')) {
      expect(line.length).toBeLessThanOrEqual(75)
    }
    expect(ics.replace(/\r\n /g, '')).toContain(`SUMMARY:${'x'.repeat(200)}`)
  })

  it('returns a valid empty calendar without events', () => {
    const ics = buildIcs([], now)

    expect(ics).toContain('BEGIN:VCALENDAR')
    expect(ics).not.toContain('BEGIN:VEVENT')
    // RFC 5545 requires at least one component.
    expect(ics).toContain('BEGIN:VTIMEZONE\r\nTZID:America/Argentina/Buenos_Aires\r\n')
  })
})
