import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { appConfig } from './app/config';

bootstrapApplication(App, appConfig).catch((error: unknown) => console.error(error));
