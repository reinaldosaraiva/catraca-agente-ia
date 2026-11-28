import { describe, expect, it } from 'vitest';
import { parseToolArgs, toPublicEventJson } from '../../src/events/public-events-tool.js';

describe('ferramenta public-events (D14)', () => {
  it('sem argumentos lista todos', () => {
    expect(parseToolArgs([])).toEqual({ id: null });
  });

  it('--id seleciona um evento', () => {
    expect(parseToolArgs(['--id', 'evt_abcd1234'])).toEqual({ id: 'evt_abcd1234' });
  });

  it('--id sem valor é erro', () => {
    expect(() => parseToolArgs(['--id'])).toThrow('uso: public-events [--id <eventId>]');
  });

  it('argumento desconhecido é erro', () => {
    expect(() => parseToolArgs(['--x'])).toThrow('uso: public-events [--id <eventId>]');
  });

  it('serializa startsAt com -03:00', () => {
    const json = toPublicEventJson({
      id: 'evt_abcd1234', name: 'Show', venue: 'Bar', startsAt: new Date('2026-12-06T00:00:00Z'),
      priceCents: 10000, capacity: 2, availableSeats: 2,
    });
    expect(json).toEqual({
      id: 'evt_abcd1234', name: 'Show', venue: 'Bar', startsAt: '2026-12-05T21:00:00-03:00',
      priceCents: 10000, capacity: 2, availableSeats: 2,
    });
  });
});
