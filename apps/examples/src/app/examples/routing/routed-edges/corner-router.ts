import type { EdgeRouter } from '@wireloom/routing';

/** A router of the application: down first, then to the side, whatever is in the way. */
export const cornerRouter: EdgeRouter = {
  route: ({ sourceX, targetY }) => ({ points: [{ x: sourceX, y: targetY }] }),
};
