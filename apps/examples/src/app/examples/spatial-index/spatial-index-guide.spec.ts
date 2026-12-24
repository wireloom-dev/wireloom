// The sample of docs/guides/plugins/spatial-index.md and the page of this group, against the built packages.
import { TestBed } from '@angular/core/testing';
import { FlowHarness, provideWireloomTesting } from '@wireloom/core/testing';
import { LargeDiagram } from '../../../../../docs/src/samples/plugins/spatial-index/large-diagram';
import SpatialIndexes from './spatial-indexes/spatial-indexes';

it('uses the index of the guide for what is in view', async () => {
  TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
  const fixture = TestBed.createComponent(LargeDiagram);
  const at = (id: string, x: number) => ({ id, position: { x, y: 0 }, data: {} });
  fixture.componentRef.setInput('nodes', [at('a', 0), at('b', 300), at('far', 5000)]);
  const flow = FlowHarness.find(fixture);
  await flow.settle();
  await flow.settle();
  expect(flow.runtime.spatial.nodeIndex.constructor.name).toContain('PackedRTree');
  expect(flow.runtime.spatial.visibleNodeIds()).toEqual(['a', 'b']);
});

it('shows the same with each index', async () => {
  TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
  const fixture = TestBed.createComponent(SpatialIndexes);
  const root = fixture.nativeElement as HTMLElement;
  const seen: Record<string, unknown> = {};
  await FlowHarness.find(fixture).settle();
  for (const button of root.querySelectorAll('button')) {
    button.click();
    fixture.detectChanges();
    const flow = FlowHarness.find(fixture);
    await flow.settle();
    await flow.settle();
    const { spatial } = flow.runtime;
    seen[spatial.nodeIndex.constructor.name.replace(/^_/, '')] = spatial.visibleNodeIds();
    expect(root.querySelector('output')?.textContent).toMatch(/^\d+ of 447 nodes in view$/);
  }
  expect(Object.keys(seen)).toEqual(['GridIndex', 'PackedRTree', 'DynamicRTree', 'HierarchicalGrid']);
  const [first, ...others] = Object.values(seen);
  expect((first as string[]).length).toBeGreaterThan(20);
  expect((first as string[]).length).toBeLessThan(100);
  for (const other of others) expect(other).toEqual(first);
});
