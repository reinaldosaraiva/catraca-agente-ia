import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { isEntrypoint, parseIdArg, toPublicEventJson } from '../../src/tools/public-events.js';

const dir = mkdtempSync(join(tmpdir(), 'catraca-tool-'));
const script = join(dir, 'public-events.js');
const link = join(dir, 'link.js');
writeFileSync(script, '');
symlinkSync(script, link);

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('parseIdArg (seção 8)', () => {
  it('sem argumentos devolve undefined (lista)', () => {
    expect(parseIdArg([])).toBeUndefined();
  });

  it('--id <eventId> devolve o id', () => {
    expect(parseIdArg(['--id', 'evt_abcd1234'])).toBe('evt_abcd1234');
  });

  it.each([[['--id']], [['--id', '']], [['--x', 'evt_a']], [['--id', 'evt_a', 'extra']], [['--id', 'x'.repeat(65)]]])(
    'recusa argumentos inválidos %j antes do banco',
    (args) => {
      expect(() => parseIdArg(args)).toThrow('uso: public-events [--id <eventId>]');
    },
  );
});

describe('toPublicEventJson', () => {
  it('serializa startsAt em -03:00 mantendo os demais campos', () => {
    const event = {
      id: 'evt_x',
      name: 'Show',
      venue: 'Bar',
      startsAt: new Date('2026-12-06T00:00:00Z'),
      priceCents: 10000,
      capacity: 2,
      availableSeats: 2,
    };
    expect(toPublicEventJson(event)).toEqual({ ...event, startsAt: '2026-12-05T21:00:00-03:00' });
  });
});

describe('isEntrypoint (realpath nos dois lados)', () => {
  const moduleUrl = pathToFileURL(script).href;

  it('reconhece o próprio arquivo', () => {
    expect(isEntrypoint(moduleUrl, script)).toBe(true);
  });

  it('reconhece o arquivo chamado por symlink', () => {
    expect(isEntrypoint(moduleUrl, link)).toBe(true);
  });

  it('recusa outro script, caminho inexistente ou argv ausente', () => {
    expect(isEntrypoint(moduleUrl, join(dir, 'outro.js'))).toBe(false);
    expect(isEntrypoint(moduleUrl, undefined)).toBe(false);
    expect(isEntrypoint(pathToFileURL(join(dir, 'sumiu.js')).href, script)).toBe(false);
  });
});
