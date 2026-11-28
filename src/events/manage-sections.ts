import type { EventRow, EventStats, SessionUser } from '../domain.js';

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

// 'new' também é reservado: '/org/events/new' é rota estática da F02.
const RESERVED_ACTION_NAMES: ReadonlySet<string> = new Set(['edit', 'publish', 'new']);
const ACTION_NAME_PATTERN = /^[a-z0-9-]{1,40}$/;

const sections = new Map<string, ManageSection>();
const actions = new Map<string, ManageAction>();

export function registerManageSection(section: ManageSection): void {
  if (sections.has(section.id)) throw new Error(`seção de gestão duplicada: ${section.id}`);
  sections.set(section.id, section);
}

export function registerManageAction(action: ManageAction): void {
  if (!ACTION_NAME_PATTERN.test(action.name)) throw new Error(`nome de ação inválido: ${action.name}`);
  if (RESERVED_ACTION_NAMES.has(action.name)) throw new Error(`nome de ação reservado: ${action.name}`);
  if (actions.has(action.name)) throw new Error(`ação de gestão duplicada: ${action.name}`);
  actions.set(action.name, action);
}

export function listManageSections(): readonly ManageSection[] {
  return [...sections.values()].sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

export function getManageAction(name: string): ManageAction | undefined {
  return actions.get(name);
}
