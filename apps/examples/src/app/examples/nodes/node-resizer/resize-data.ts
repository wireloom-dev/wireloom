/** The limits a node of this page may have in its data. */
export interface ResizeData {
  readonly [key: string]: unknown;
  readonly label: string;
  readonly minWidth?: number;
  readonly minHeight?: number;
  readonly maxWidth?: number;
  readonly maxHeight?: number;
  readonly keepAspectRatio?: boolean;
}
