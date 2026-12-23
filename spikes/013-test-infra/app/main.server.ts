import { bootstrapApplication, type BootstrapContext } from '@angular/platform-browser';
import { App, serverConfig } from './app';

export default (context: BootstrapContext) => bootstrapApplication(App, serverConfig, context);
