import { booleanAttribute, numberAttribute } from '@angular/core';
import { defaults } from '@wireloom/kernel';

// As for a prop of React, `undefined` stands for the default of an input.

export const minSize = (value: unknown): number => numberAttribute(value, defaults.resizeMinSize);
export const maxSize = (value: unknown): number => numberAttribute(value, defaults.resizeMaxSize);
export const onByDefault = (value: unknown): boolean => value === undefined || booleanAttribute(value);
