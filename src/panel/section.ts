// Seção do painel na página de gestão; renderiza ctx.stats (EventStats de event_stats, D6).
import type { EventStats } from '../domain.js';
import { registerManageSection } from '../events/manage-sections.js';
import { esc } from '../html.js';
import { toPanel } from './panel.js';

export const PANEL_SECTION_ORDER = 20;

export function renderPanelSection(stats: EventStats): string {
  const rows = toPanel(stats)
    .map((row) => `    <dt>${esc(row.label)}</dt><dd data-stat="${row.key}">${esc(row.value)}</dd>`)
    .join('\n');
  return `<section data-section="panel">
  <h2>Painel</h2>
  <dl>
${rows}
  </dl>
</section>`;
}

registerManageSection({ id: 'panel', order: PANEL_SECTION_ORDER, render: (ctx) => renderPanelSection(ctx.stats) });
