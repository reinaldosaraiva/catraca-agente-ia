import { describe, expect, it } from 'vitest';
import type { EventRow } from '../../src/domain.js';
import { MAX_FORM_FIELD_LENGTH, parseFormBody } from '../../src/events/routes.js';
import { centsToReaisInput, renderEventList, renderManagePage } from '../../src/events/views.js';

const EVENT: EventRow = {
  id: 'evt_abcd1234',
  organizerId: 'usr_aaaaaaaa',
  name: '<b>Show</b>',
  venue: 'Bar & "Cia"',
  startsAt: new Date('2026-12-05T21:00:00-03:00'),
  capacity: 2,
  priceCents: 10005,
  status: 'draft',
  createdAt: new Date(),
  updatedAt: new Date(),
  publishedAt: null,
  cancelledAt: null,
};

function manage(status: EventRow['status']): string {
  return renderManagePage({ event: { ...EVENT, status }, errors: ['erro <1>'], sectionsBefore: ['<s1>'], sectionsAfter: ['<s2>'] });
}

describe('parseFormBody', () => {
  it('aceita campos textuais dentro do limite', () => {
    expect(parseFormBody({ a: 'x', b: '' })).toEqual({ a: 'x', b: '' });
    expect(parseFormBody(undefined)).toEqual({});
  });

  it('recusa campo acima do limite, repetido ou não textual', () => {
    expect(parseFormBody({ a: 'x'.repeat(MAX_FORM_FIELD_LENGTH + 1) })).toBeNull();
    expect(parseFormBody({ a: ['1', '2'] })).toBeNull();
    expect(parseFormBody('texto')).toBeNull();
  });
});

describe('views', () => {
  it('preço em reais com vírgula', () => {
    expect(centsToReaisInput(10005)).toBe('100,05');
    expect(centsToReaisInput(1)).toBe('0,01');
  });

  it('lista escapa nome e usa data-event-id', () => {
    const html = renderEventList([EVENT]);
    expect(html).toContain('<li data-event-id="evt_abcd1234"><a href="/org/events/evt_abcd1234">&lt;b&gt;Show&lt;/b&gt;</a>');
    expect(html).toContain('05/12/2026 21:00 - rascunho');
  });

  it('rascunho: cabeçalho, erro, seções na ordem, edição e publicação', () => {
    const html = manage('draft');
    expect(html).toContain('<h1 data-event-name>&lt;b&gt;Show&lt;/b&gt;</h1>');
    expect(html).toContain('<span data-event-status="draft">rascunho</span>');
    expect(html).toContain('Bar &amp; &quot;Cia&quot;');
    expect(html).toContain('R$ 100,05');
    expect(html).toContain('<p class="error" data-error>erro &lt;1&gt;</p>');
    expect(html).toContain('value="2026-12-05T21:00"');
    expect(html.indexOf('<s1>')).toBeLessThan(html.indexOf('data-form="edit"'));
    expect(html.indexOf('data-form="publish"')).toBeLessThan(html.indexOf('<s2>'));
  });

  it('publicado: edição sem publicação; cancelado: nenhum formulário', () => {
    expect(manage('published')).toContain('data-form="edit"');
    expect(manage('published')).not.toContain('data-form="publish"');
    expect(manage('cancelled')).not.toContain('data-form=');
    expect(manage('cancelled')).toContain('data-event-status="cancelled"');
  });
});
