// Reutiliza os formatadores da F01 (D12): R$ com espaço ASCII e dd/mm/aaaa HH:MM em America/Sao_Paulo.
import { formatBRL as formatBRLBase, formatDateTimeBR } from '../format.js';

export function formatBRL(cents: number): string {
  return formatBRLBase(cents);
}

export function formatDateTime(d: Date): string {
  return formatDateTimeBR(d);
}
