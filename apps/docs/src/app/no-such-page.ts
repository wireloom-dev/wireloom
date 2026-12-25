import { RenderMode, type ServerRoute } from '@angular/ssr';

/** An address without a page. The build for static hosting puts no-such-page.static.ts in the place of this file. */
export const NO_SUCH_PAGE: ServerRoute = { path: '**', renderMode: RenderMode.Server, status: 404 };
