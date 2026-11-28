import type { FastifyReply } from 'fastify';
import type { SessionUser } from './domain.js';

export interface PageOptions {
  title: string;
  body: string;
  user?: SessionUser | null;
}

const HTML_ESCAPES: Readonly<Record<string, string>> = Object.freeze({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
});

export function esc(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch] ?? ch);
}

export function errorMessage(message: string): string {
  return `<p class="error" data-error>${esc(message)}</p>`;
}

function userNav(user: SessionUser): string {
  const areaLink =
    user.role === 'organizer'
      ? '<a href="/org/events">Área do organizador</a>'
      : '<a href="/me/tickets">Meus ingressos</a>';
  return [
    `<span data-session-user="${esc(user.email)}" data-session-role="${esc(user.role)}">${esc(user.name)}</span>`,
    areaLink,
    '<form method="post" action="/logout" class="inline"><button type="submit">Sair</button></form>',
  ].join(' ');
}

function visitorNav(): string {
  return '<a href="/login">Entrar</a> <a href="/signup">Criar conta</a>';
}

export function page(opts: PageOptions): string {
  const nav = opts.user ? userNav(opts.user) : visitorNav();
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(opts.title)}</title>
</head>
<body>
<header><a href="/">Catraca</a> <nav>${nav}</nav></header>
<main>
${opts.body}
</main>
</body>
</html>
`;
}

export function sendPage(reply: FastifyReply, status: number, opts: PageOptions): FastifyReply {
  return reply.code(status).type('text/html; charset=utf-8').send(page(opts));
}
