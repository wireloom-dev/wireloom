import { RenderMode, type ServerRoute } from '@angular/ssr';

/** Without a server the host answers, with the 404.html that apps/docs/tools/pages.mjs makes. */
export const NO_SUCH_PAGE: ServerRoute = { path: '**', renderMode: RenderMode.Client };
