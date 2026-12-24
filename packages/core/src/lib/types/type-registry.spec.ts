import { Component, TemplateRef, signal, viewChildren, type Type } from '@angular/core';
import { render } from '../../../../primitives/src/lib/testing-internal';
import { ConnectionLineRegistry } from './connection-line-registry';
import { NodeTypeRegistry } from './type-registry';

@Component({ template: '<ng-template /><ng-template />' })
class Templates {
  readonly all = viewChildren(TemplateRef);
}

@Component({ template: '' })
class Task {}

const templates = async (): Promise<[TemplateRef<unknown>, TemplateRef<unknown>]> => {
  const [first, second] = (await render(Templates)).component.all();
  if (!first || !second) throw new Error('No templates.');
  return [first, second];
};

describe('the registries', () => {
  it('prefers the template added last, then the component', async () => {
    const [first, second] = await templates();
    const registry = new NodeTypeRegistry();
    expect(registry.resolve('task')).toBeUndefined();
    const types = signal<Record<string, Type<unknown>>>({ task: Task });
    registry.connect(types);
    expect(registry.resolve('task')).toBe(Task);
    expect(registry.resolve('toString')).toBeUndefined();
    registry.add('task', first);
    const remove = registry.add('task', second);
    expect(registry.resolve('task')).toBe(second);
    remove();
    expect(registry.resolve('task')).toBe(first);
    expect(registry.resolve('other')).toBeUndefined();
  });

  it('prefers a template to the component for the connection line', async () => {
    const [first] = await templates();
    const registry = new ConnectionLineRegistry();
    expect(registry.view()).toBeUndefined();
    registry.connect(signal(Task));
    expect(registry.view()).toBe(Task);
    const remove = registry.add(first);
    expect(registry.view()).toBe(first);
    remove();
    expect(registry.view()).toBe(Task);
  });
});
