// Painel do evento (spec F06 RN05, RN06): só formata o EventStats já lido da view event_stats (D6).
import type { EventStats } from '../domain.js';
import { formatBRL } from '../format.js';

export interface PanelRow {
  key: 'confirmed' | 'pending' | 'checkins' | 'available' | 'revenue' | 'refunded';
  label: string;
  value: string;
}

export function formatCentsBRL(cents: number): string {
  return formatBRL(cents);
}

export function toPanel(stats: EventStats): readonly PanelRow[] {
  return [
    { key: 'confirmed', label: 'Confirmados', value: String(stats.confirmed) },
    { key: 'pending', label: 'Pendentes', value: String(stats.pending) },
    { key: 'checkins', label: 'Check-ins', value: String(stats.checkins) },
    { key: 'available', label: 'Vagas disponíveis', value: String(stats.available) },
    { key: 'revenue', label: 'Receita', value: formatCentsBRL(stats.revenueCents) },
    { key: 'refunded', label: 'Estornados', value: String(stats.refunded) },
  ];
}
