import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { appConfig } from './app/app.config';
import { installRecorder } from './shared/recorder';

// First, so that its listeners run before those of the library.
installRecorder();

bootstrapApplication(App, appConfig).catch((error: unknown) => {
  console.error(error);
});
