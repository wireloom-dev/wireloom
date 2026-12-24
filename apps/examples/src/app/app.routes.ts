import type { Routes } from '@angular/router';
import { Empty } from './empty';
import { Home } from './home';
import { exampleRoutes } from './examples.generated';

export const routes: Routes = [{ path: '', component: Home }, { path: 'empty', component: Empty }, ...exampleRoutes];
