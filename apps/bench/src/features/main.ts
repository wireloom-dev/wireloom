// A second page, so that the features are not in the bundle of the one the libraries are compared with.
//   ng build bench --configuration production,features
import { provideBrowserGlobalErrorListeners } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { installRecorder } from '../shared/recorder';
import { FEATURE, FeaturesApp } from './features-app';
import { FEATURES } from './names';
import { providersOf } from './providers';

installRecorder();

const name = new URLSearchParams(location.search).get('feature') ?? 'none';
const feature = FEATURES.find((each) => each === name);
if (!feature) throw new Error(`There is no feature "${name}".`);

bootstrapApplication(FeaturesApp, {
  providers: [provideBrowserGlobalErrorListeners(), { provide: FEATURE, useValue: feature }, providersOf(feature)],
}).catch((error: unknown) => {
  console.error(error);
});
