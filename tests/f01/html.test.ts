import { describe, expect, it } from 'vitest';
import type { SessionUser } from '../../src/domain.js';
import { errorMessage, esc, page } from '../../src/html.js';

const organizer: SessionUser = { id: 'usr_aaaaaaaa', name: 'Org <A>', email: 'org.a@catraca.dev', role: 'organizer' };
const participant: SessionUser = { id: 'usr_bbbbbbbb', name: 'Part', email: 'p@example.com', role: 'participant' };

describe('esc', () => {
  it('escapa <script>, aspas e &', () => {
    expect(esc('<script>alert("x")</script>')).toBe('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');
    expect(esc("O'Neil & Cia")).toBe('O&#39;Neil &amp; Cia');
  });

  it('null e undefined viram string vazia', () => {
    expect(esc(null)).toBe('');
    expect(esc(undefined)).toBe('');
    expect(esc(42)).toBe('42');
  });
});

describe('errorMessage', () => {
  it('usa o marcador data-error e escapa a mensagem', () => {
    expect(errorMessage('a<b')).toBe('<p class="error" data-error>a&lt;b</p>');
  });
});

describe('page', () => {
  it('visitante vê links de login e cadastro e nenhum marcador de sessão', () => {
    const html = page({ title: 'T', body: '<p>x</p>' });
    expect(html).toContain('<html lang="pt-BR">');
    expect(html).toContain('<meta charset="utf-8">');
    expect(html).toContain('href="/login"');
    expect(html).toContain('href="/signup"');
    expect(html).not.toContain('data-session-user');
  });

  it('organizador vê marcador de sessão, logout e link da área do organizador', () => {
    const html = page({ title: 'T', body: '', user: organizer });
    expect(html).toContain('data-session-user="org.a@catraca.dev" data-session-role="organizer"');
    expect(html).toContain('action="/logout"');
    expect(html).toContain('href="/org/events"');
    expect(html).toContain('Org &lt;A&gt;');
    expect(html).not.toContain('href="/me/tickets"');
  });

  it('participante vê link de meus ingressos', () => {
    const html = page({ title: 'T', body: '', user: participant });
    expect(html).toContain('href="/me/tickets"');
    expect(html).not.toContain('href="/org/events"');
  });
});
