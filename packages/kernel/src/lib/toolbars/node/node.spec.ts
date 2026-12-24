import { describe, expect, it } from 'vitest';

import { Position } from '../../model/index.js';
import type { Align } from '../../model/index.js';
import { getNodeToolbarTransform } from './index.js';

const rect = { x: 10, y: 20, width: 100, height: 40 };
const viewport = { x: 5, y: 7, zoom: 2 };

describe('getNodeToolbarTransform', () => {
  it.each<[Position, Align, string]>([
    [Position.Top, 'start', 'translate(25px, 37px) translate(0%, -100%)'],
    [Position.Top, 'center', 'translate(125px, 37px) translate(-50%, -100%)'],
    [Position.Top, 'end', 'translate(225px, 37px) translate(-100%, -100%)'],
    [Position.Right, 'start', 'translate(235px, 47px) translate(0%, 0%)'],
    [Position.Right, 'center', 'translate(235px, 87px) translate(0%, -50%)'],
    [Position.Right, 'end', 'translate(235px, 127px) translate(0%, -100%)'],
    [Position.Bottom, 'start', 'translate(25px, 137px) translate(0%, 0%)'],
    [Position.Bottom, 'center', 'translate(125px, 137px) translate(-50%, 0%)'],
    [Position.Bottom, 'end', 'translate(225px, 137px) translate(-100%, 0%)'],
    [Position.Left, 'start', 'translate(15px, 47px) translate(-100%, 0%)'],
    [Position.Left, 'center', 'translate(15px, 87px) translate(-100%, -50%)'],
    [Position.Left, 'end', 'translate(15px, 127px) translate(-100%, -100%)'],
  ])('%s, %s', (position, align, expected) => {
    expect(getNodeToolbarTransform(rect, viewport, position, 10, align)).toBe(expected);
  });
});
