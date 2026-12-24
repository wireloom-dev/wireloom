import type { CommittedTransaction, Edge, TransactionMeta } from '@wireloom/kernel';
import { FlowTransactions, type LiveTransaction } from '../../contracts';
import type { FlowElements, MaybePromise, Unregister } from '../../types';
import { noop } from '../../utils/noop';
import { notImplemented } from '../../utils/not-implemented';

/** Stub of WP-100. */
export class DefaultFlowTransactions extends FlowTransactions {
  override transact(): never {
    return notImplemented('WP-100');
  }
  override commit(): CommittedTransaction | undefined {
    return notImplemented('WP-100');
  }
  override openMeta(): TransactionMeta | undefined {
    return undefined;
  }
  override begin(): LiveTransaction {
    return notImplemented('WP-100');
  }
  override isLive(): boolean {
    return false;
  }
  override intercept(): Unregister {
    return noop;
  }
  override guard(): Unregister {
    return noop;
  }
  override canConnect(): boolean {
    return notImplemented('WP-100');
  }
  override beforeConnect(): MaybePromise<Edge | null> {
    return notImplemented('WP-100');
  }
  override beforeReconnect(): MaybePromise<Edge | null> {
    return notImplemented('WP-100');
  }
  override beforeDelete(): MaybePromise<FlowElements | null> {
    return notImplemented('WP-100');
  }
}
