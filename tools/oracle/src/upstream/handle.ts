/** Upstream reference for the rules of connecting: which handle is meant and whether it is valid. */
import type { ConnectionMode, HandleBounds, HandleType, NodeLookup, XYPosition } from '@xyflow/system';
import { systemSource } from './load';

export { ConnectionMode, getConnectionStatus, getHandlePosition, initialConnection } from '@xyflow/system';

const utils = await systemSource<{
  getClosestHandle: (
    position: XYPosition,
    connectionRadius: number,
    nodeLookup: NodeLookup,
    fromHandle: { nodeId: string; type: HandleType; id?: string | null },
  ) => HandleBounds | null;
  getHandle: (
    nodeId: string,
    handleType: HandleType,
    handleId: string | null,
    nodeLookup: NodeLookup,
    connectionMode: ConnectionMode,
    withAbsolutePosition?: boolean,
  ) => HandleBounds | null;
  isConnectionValid: (isInsideConnectionRadius: boolean, isHandleValid: boolean) => boolean | null;
}>('xyhandle/utils.ts');

export const { getClosestHandle, getHandle, isConnectionValid } = utils;
