import type { EdgeRouter } from '@wireloom/routing';

/** Leads every edge along a bus at one height, unless a node lies on it. */
export function busRouter(height: number): EdgeRouter {
  return {
    route: ({ sourceX, targetX, obstacles, source, target }) => {
      const isTaken = obstacles.some(
        (node) =>
          node.id !== source &&
          node.id !== target &&
          node.y < height &&
          node.y + node.height > height &&
          node.x < Math.max(sourceX, targetX) &&
          node.x + node.width > Math.min(sourceX, targetX),
      );
      const y = isTaken ? height + 60 : height;
      return {
        points: [
          { x: sourceX, y },
          { x: targetX, y },
        ],
      };
    },
  };
}
