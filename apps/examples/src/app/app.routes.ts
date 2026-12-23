import type { Routes } from '@angular/router';
import { Home } from './home';
import { exampleRoutes } from './examples.generated';

export const routes: Routes = [{ path: '', component: Home }, ...exampleRoutes];
