import type { TicketStatus } from '../domain.js';

export function statusLabel(status: TicketStatus): string {
  switch (status) {
    case 'pending':
      return 'pendente';
    case 'confirmed':
      return 'confirmado';
    case 'declined':
      return 'recusado';
    case 'cancelled':
      return 'cancelado';
    case 'refunded':
      return 'estornado';
    default: {
      const unreachable: never = status;
      throw new Error(`status desconhecido: ${String(unreachable)}`);
    }
  }
}
