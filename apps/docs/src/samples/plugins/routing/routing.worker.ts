import { orthogonalRouter } from '@wireloom/routing';
import { serveRouter } from '@wireloom/routing/worker';

serveRouter(orthogonalRouter());
