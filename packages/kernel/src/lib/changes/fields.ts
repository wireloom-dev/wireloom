/*
 * Changes seen as writes to fields. `coalesce` keeps the last write of each field, `invert` puts the
 * old value of each field back; both then need the smallest list of changes that writes these fields.
 */
import type { DataChange, DimensionChange, Dimensions, PositionChange, XYPosition } from '../model/index.js';
import type { ElementChange } from './apply.js';
import { dataChange, selectionChange } from './changes.js';

/** The value a field gets, and the type of the change that writes it. */
export type FieldWrite = { value: unknown; by: 'position' | 'dimensions' | 'select' | 'update' };

/** What a list of changes writes to one element. */
export type FieldWrites = {
  /** By field name, `data` excepted. */
  fields: Map<string, FieldWrite>;
  data?: Omit<DataChange, 'id' | 'type'>;
  /** Not a field of a node; a position change carries it for its readers. */
  positionAbsolute?: XYPosition | undefined;
};

/** The last write to every field. The list holds no `add`, `remove` or `replace`. */
export function collectWrites<T>(changes: readonly ElementChange<T>[]): FieldWrites {
  const writes: FieldWrites = { fields: new Map() };
  const { fields } = writes;
  for (const change of changes) {
    const write = (field: string, value: unknown): void => {
      if (value !== undefined) fields.set(field, { value, by: change.type as FieldWrite['by'] });
    };
    switch (change.type) {
      case 'select':
        write('selected', change.selected);
        break;
      case 'position':
        write('position', change.position);
        write('dragging', change.dragging);
        if (change.position) writes.positionAbsolute = change.positionAbsolute;
        break;
      case 'dimensions': {
        const { dimensions, setAttributes, resizing } = change;
        write('measured', dimensions);
        if (setAttributes === true || setAttributes === 'width') write('width', dimensions?.width);
        if (setAttributes === true || setAttributes === 'height') write('height', dimensions?.height);
        write('resizing', resizing);
        break;
      }
      case 'update':
        for (const [field, value] of Object.entries(change.item)) {
          if (field === 'data') writes.data = { data: value as Record<string, unknown>, replace: true };
          // An explicit `undefined` clears the field, as in `Object.assign`.
          else fields.set(field, { value, by: 'update' });
        }
        break;
      case 'data':
        writes.data =
          change.replace || !writes.data ? change : { ...writes.data, data: { ...writes.data.data, ...change.data } };
        break;
    }
  }
  return writes;
}

/** At most one change of each type that together do these writes; every field is in one of them. */
export function writesToChanges<T>(id: string, { fields, data, positionAbsolute }: FieldWrites): ElementChange<T>[] {
  const position: PositionChange = { id, type: 'position' };
  const dimensions: DimensionChange = { id, type: 'dimensions' };
  const update: Record<string, unknown> = {};
  const changes: ElementChange<T>[] = [];

  const measured = fields.get('measured');
  const size = measured?.by === 'dimensions' ? (measured.value as Dimensions) : undefined;
  const attributes: ('width' | 'height')[] = [];

  for (const [field, { value, by }] of fields) {
    if (by === 'select') changes.push(selectionChange(id, value as boolean));
    else if (by === 'position') Object.assign(position, { [field]: value });
    else if (by === 'update') update[field] = value;
    else if (field === 'measured') dimensions.dimensions = value as Dimensions;
    else if (field === 'resizing') dimensions.resizing = value as boolean;
    // A dimension change can set `width` and `height` only to the measured size.
    else if (size?.[field as 'width' | 'height'] === value) attributes.push(field as 'width' | 'height');
    else update[field] = value;
  }

  const [attribute] = attributes;
  if (attribute) dimensions.setAttributes = attributes.length === 2 ? true : attribute;
  if (position.position && positionAbsolute) position.positionAbsolute = positionAbsolute;

  for (const change of [position, dimensions]) if (Object.keys(change).length > 2) changes.push(change);
  if (Object.keys(update).length > 0) changes.push({ id, type: 'update', item: update as Partial<T> });
  if (data) changes.push(data.replace ? dataChange(id, data.data, true) : dataChange(id, data.data));
  return changes;
}
