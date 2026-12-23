import { provideZonelessChangeDetection } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './page/app';
import { installReplay } from './page/replay';

if (location.pathname === '/replay') installReplay();
else {
  bootstrapApplication(App, { providers: [provideZonelessChangeDetection()] }).catch((error: unknown) =>
    console.error(error),
  );
}
