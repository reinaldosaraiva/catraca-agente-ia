// Ponto de extensão da página de gestão (spec F02 §4.3): F06 e F07 registram seções e ações aqui.
import type { EventRow, EventStats, SessionUser } from '../domain.js';

export const EDIT_BLOCK_ORDER = 100;
export const RESERVED_ACTION_NAMES: readonly string[] = Object.freeze(['edit', 'publish']);
const ACTION_NAME_PATTERN = /^[a-z][a-z0-9-]{0,31}$/;

export interface ManageSectionContext {
  event: EventRow;
  stats: EventStats;
  organizer: SessionUser;
  flash: Readonly<Record<string, unknown>>;
}

export interface ManageSection {
  id: string;
  order: number;
  render(ctx: ManageSectionContext): string | Promise<string>;
}

export interface ManageActionInput {
  event: EventRow;
  organizer: SessionUser;
  body: Readonly<Record<string, string>>;
}

export type ManageActionResult =
  | { kind: 'redirect' }
  | { kind: 'render'; status?: number; flash: Record<string, unknown> };

export interface ManageAction {
  name: string;
  handle(input: ManageActionInput): Promise<ManageActionResult>;
}

const sections = new Map<string, ManageSection>();
const actions = new Map<string, ManageAction>();

function compareSections(a: ManageSection, b: ManageSection): number {
  if (a.order !== b.order) return a.order - b.order;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

// A ordem 100 pertence ao bloco de edição da F02; aceitá-la deixaria a seção sem lugar definido na página.
export function registerManageSection(section: ManageSection): void {
  if (sections.has(section.id)) throw new Error(`seção de gestão duplicada: ${section.id}`);
  if (!Number.isFinite(section.order) || section.order === EDIT_BLOCK_ORDER) {
    throw new Error(`ordem inválida para a seção ${section.id}: ${section.order} (100 é do bloco de edição)`);
  }
  sections.set(section.id, section);
}

export function registerManageAction(action: ManageAction): void {
  if (RESERVED_ACTION_NAMES.includes(action.name)) throw new Error(`nome de ação reservado: ${action.name}`);
  if (!ACTION_NAME_PATTERN.test(action.name)) throw new Error(`nome de ação inválido: ${action.name}`);
  if (actions.has(action.name)) throw new Error(`ação de gestão duplicada: ${action.name}`);
  actions.set(action.name, action);
}

export function listManageSections(): readonly ManageSection[] {
  return Object.freeze([...sections.values()].sort(compareSections));
}

export function getManageAction(name: string): ManageAction | undefined {
  return actions.get(name);
}
