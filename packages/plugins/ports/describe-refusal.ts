import type { PortMessage } from './types';

/** The English text of a refusal. */
export const describeRefusal: PortMessage = ({ reason, max, source, target }, types) => {
  const labelOf = (type = ''): string => types[type]?.label ?? type;
  if (reason === 'type') return `Not connected: ${labelOf(source?.type)} does not fit ${labelOf(target?.type)}.`;
  return `Not connected: this port takes no more than ${String(max)} ${max === 1 ? 'connection' : 'connections'}.`;
};
