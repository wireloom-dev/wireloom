/** One keyboard listener set per document, reference counted, shared by every flow on the page. */
type Listener = (event: KeyboardEvent | null) => void;
const sources = new WeakMap<Document, { listeners: Set<Listener>; detach: () => void }>();

/** `null` means the window lost focus: every pressed key is released. */
export function listenKeys(document: Document, listener: Listener): () => void {
  let source = sources.get(document);
  if (!source) {
    const listeners = new Set<Listener>();
    const emit = (event: Event) => listeners.forEach((l) => l(event as KeyboardEvent));
    const blur = () => listeners.forEach((l) => l(null));
    document.addEventListener('keydown', emit);
    document.addEventListener('keyup', emit);
    document.defaultView?.addEventListener('blur', blur);
    source = {
      listeners,
      detach: () => {
        document.removeEventListener('keydown', emit);
        document.removeEventListener('keyup', emit);
        document.defaultView?.removeEventListener('blur', blur);
      },
    };
    sources.set(document, source);
  }
  const { listeners, detach } = source;
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) {
      detach();
      sources.delete(document);
    }
  };
}
