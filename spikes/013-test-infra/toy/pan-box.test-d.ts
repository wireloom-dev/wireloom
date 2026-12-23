// Type layer: checked by `tsc`, never executed. The `@ts-expect-error` lines prove that a wrong
// type is a failure: were inference lost (`any`), they would become unused and fail the check.
import type { InputSignal, OutputEmitterRef } from '@angular/core';
import { expectTypeOf } from 'vitest';
import type { PanBox } from './pan-box';

interface Person {
  readonly name: string;
}

declare const box: PanBox<Person>;

expectTypeOf(box.item).toEqualTypeOf<InputSignal<Person>>();
expectTypeOf(box.item()).toEqualTypeOf<Person>();
expectTypeOf(box.moved).toEqualTypeOf<OutputEmitterRef<Person>>();
expectTypeOf(box.label).parameters.toEqualTypeOf<[]>();
expectTypeOf(box.label()).parameter(0).toEqualTypeOf<Person>();

// @ts-expect-error the item type flows to the output
box.moved.subscribe((item: number) => item);
// @ts-expect-error a string is not a Person
expectTypeOf(box.item()).toEqualTypeOf<string>();
