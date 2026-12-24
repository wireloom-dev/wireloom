// In your project this file is a spec, for example editor.spec.ts.
import { TestBed } from '@angular/core/testing';
import { FlowHarness, provideWireloomTesting } from '@wireloom/core/testing';
import { expect, it } from 'vitest';
import { Editor } from './first-flow';

it('connects two nodes and moves one', async () => {
  TestBed.configureTestingModule({ providers: [provideWireloomTesting()] });
  const fixture = TestBed.createComponent(Editor);
  const flow = FlowHarness.find(fixture);
  await flow.settle();

  await flow.node('a').drag({ x: 100, y: 0 });
  await flow.connect({ source: 'b', target: 'a' });

  expect(flow.node('a').position().x).toBeCloseTo(100);
  expect(flow.edgeIds()).toHaveLength(2);
});
