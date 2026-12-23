import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './demo';
import { config } from './config';

bootstrapApplication(App, config)
  .then((app) => app.whenStable().then(() => document.body.setAttribute('data-stable', String(performance.now()))))
  .catch((error: unknown) => console.error(error));
