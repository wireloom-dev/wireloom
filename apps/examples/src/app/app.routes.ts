import type { Routes } from '@angular/router';
import { Empty } from './empty';
import { exampleRoutes } from './examples.generated';

export const routes: Routes = [{ path: 'empty', component: Empty }, ...exampleRoutes];
