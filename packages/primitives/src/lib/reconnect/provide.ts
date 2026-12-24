import type { Provider } from '@angular/core';

/** Nothing: `provideConnection()` has the gesture `reconnect`, beside `connect` (plan/icr/WP-131-provide-reconnect.md). */
export function provideReconnect(): Provider[] {
  return [];
}
