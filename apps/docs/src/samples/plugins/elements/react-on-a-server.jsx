import { useEffect, useState } from 'react';

/** Renders the element once the page is hydrated: a server has nothing to show for it. */
export function Flow(props) {
  const [defined, setDefined] = useState(false);
  useEffect(() => {
    import('./flow-element.js').then(() => setDefined(true));
  }, []);
  return defined ? <wire-loom-element {...props} /> : <div style={{ height: 400 }} />;
}
