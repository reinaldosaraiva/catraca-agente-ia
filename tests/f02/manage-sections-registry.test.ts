import { describe, expect, it } from 'vitest';
import {
  getManageAction,
  listManageSections,
  registerManageAction,
  registerManageSection,
} from '../../src/events/manage-sections.js';

const noopAction = async () => ({ kind: 'redirect' as const });

describe('registro de seções da gestão', () => {
  it('lista seções por order e depois por id', () => {
    registerManageSection({ id: 'test-unit-b', order: 50, render: () => '' });
    registerManageSection({ id: 'test-unit-a', order: 50, render: () => '' });
    registerManageSection({ id: 'test-unit-c', order: 10, render: () => '' });
    const ids = listManageSections()
      .map((s) => s.id)
      .filter((id) => id.startsWith('test-unit-'));
    expect(ids).toEqual(['test-unit-c', 'test-unit-a', 'test-unit-b']);
  });

  it('id de seção duplicado lança erro', () => {
    registerManageSection({ id: 'test-unit-dup', order: 1, render: () => '' });
    expect(() => registerManageSection({ id: 'test-unit-dup', order: 2, render: () => '' })).toThrow(Error);
  });
});

describe('registro de ações da gestão', () => {
  it('ação registrada é encontrada pelo nome', () => {
    const action = { name: 'test-unit-ping', handle: noopAction };
    registerManageAction(action);
    expect(getManageAction('test-unit-ping')).toBe(action);
  });

  it('ação não registrada devolve undefined', () => {
    expect(getManageAction('test-unit-ausente')).toBeUndefined();
  });

  it.each(['edit', 'publish', 'new'])('nome reservado %s lança erro', (name) => {
    expect(() => registerManageAction({ name, handle: noopAction })).toThrow(Error);
  });

  it('nome duplicado lança erro', () => {
    registerManageAction({ name: 'test-unit-dup', handle: noopAction });
    expect(() => registerManageAction({ name: 'test-unit-dup', handle: noopAction })).toThrow(Error);
  });

  it('nome que não serve como segmento de URL lança erro', () => {
    expect(() => registerManageAction({ name: 'a/b', handle: noopAction })).toThrow(Error);
  });
});
