import { describe, expect, it } from 'vitest';
import type { EventRow } from '../../src/domain.js';
import { renderEventForm, renderEventList, renderManagePage } from '../../src/events/views.js';

function makeEvent(overrides: Partial<EventRow> = {}): EventRow {
  const at = new Date('2026-12-05T21:00:00-03:00');
  return {
    id: 'evt_abcd1234',
    organizerId: 'usr_x',
    name: '<Show & "Cia">',
    venue: 'Bar <b>',
    startsAt: at,
    capacity: 2,
    priceCents: 15050,
    status: 'draft',
    createdAt: at,
    updatedAt: at,
    publishedAt: null,
    cancelledAt: null,
    ...overrides,
  };
}

describe('renderEventList', () => {
  it('marca cada evento com data-event-id, link e rótulo de status escapados', () => {
    const html = renderEventList([makeEvent()]);
    expect(html).toContain('<li data-event-id="evt_abcd1234">');
    expect(html).toContain('href="/org/events/evt_abcd1234"');
    expect(html).toContain('&lt;Show &amp; &quot;Cia&quot;&gt;');
    expect(html).toContain('rascunho');
    expect(html).toContain('href="/org/events/new"');
  });
});

describe('renderEventForm', () => {
  it('re-renderiza valores digitados escapados e um data-error por mensagem', () => {
    const html = renderEventForm({ name: '"><x', startsAt: '', venue: '', capacity: '', price: '' }, ['A', 'B']);
    expect(html).toContain('action="/org/events/new"');
    expect(html).toContain('value="&quot;&gt;&lt;x"');
    expect(html.match(/data-error/g)).toHaveLength(2);
  });
});

describe('renderManagePage', () => {
  it('rascunho tem cabeçalho, edição preenchida e publicação', () => {
    const html = renderManagePage({ event: makeEvent(), sectionsBefore: [], sectionsAfter: [], errors: [] });
    expect(html).toContain('<h1 data-event-name>&lt;Show &amp; &quot;Cia&quot;&gt;</h1>');
    expect(html).toContain('data-event-status="draft"');
    expect(html).toContain('action="/org/events/evt_abcd1234/edit" data-form="edit"');
    expect(html).toContain('action="/org/events/evt_abcd1234/publish" data-form="publish"');
    expect(html).toContain('value="2026-12-05T21:00"');
    expect(html).toContain('value="150,50"');
    expect(html).toContain('R$ 150,50');
    expect(html).toContain('05/12/2026 21:00');
  });

  it('publicado não oferece publicação', () => {
    const html = renderManagePage({ event: makeEvent({ status: 'published' }), sectionsBefore: [], sectionsAfter: [], errors: [] });
    expect(html).toContain('data-form="edit"');
    expect(html).not.toContain('data-form="publish"');
  });

  it('cancelado não oferece formulários', () => {
    const html = renderManagePage({ event: makeEvent({ status: 'cancelled' }), sectionsBefore: [], sectionsAfter: [], errors: [] });
    expect(html).toContain('data-event-status="cancelled"');
    expect(html).not.toContain('data-form=');
  });

  it('seções antes e depois do bloco de edição e erros escapados', () => {
    const html = renderManagePage({
      event: makeEvent(),
      sectionsBefore: ['<section id="antes"></section>'],
      sectionsAfter: ['<section id="depois"></section>'],
      errors: ['<erro>'],
    });
    const before = html.indexOf('id="antes"');
    const edit = html.indexOf('data-form="edit"');
    const after = html.indexOf('id="depois"');
    expect(before).toBeLessThan(edit);
    expect(edit).toBeLessThan(after);
    expect(html).toContain('<p class="error" data-error>&lt;erro&gt;</p>');
  });
});
