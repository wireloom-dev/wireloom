import { SIGNAL_NODE, signalGetFn, signalSetFn, type SignalNode } from '@angular/core/primitives/signals';

/**
 * A signal for something every element has. `signal()` makes three functions and a list of properties for each
 * signal, which is four fifths of its memory: with several per node that is more than the nodes themselves. Whoever
 * reads a cell in a reactive context follows it, as any other signal.
 */
export class Cell<Value> {
  private readonly node: SignalNode<Value>;

  /** @param value - what it holds first */
  constructor(value: Value) {
    this.node = Object.create(SIGNAL_NODE) as SignalNode<Value>;
    this.node.value = value;
  }

  /** The value, for a reader that follows it. */
  get(): Value {
    return signalGetFn(this.node);
  }

  /** The value, without following it. */
  peek(): Value {
    return this.node.value;
  }

  /** Writes it. The same value again changes nothing. */
  set(value: Value): void {
    signalSetFn(this.node, value);
  }
}
