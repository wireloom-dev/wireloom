import { getBezierPath, type Edge, type InternalNode, type Rect } from '@wireloom/core';

const margin = 20;

const escape = (text: string): string =>
  text.replace(/[&<>"]/g, (character) => `&#${String(character.charCodeAt(0))};`);

/**
 * A stand-in for html-to-image, which the workspace does not have (plan/icr/WP-336-dependencies.md). It draws
 * a picture of the document and not of the page: each node is a box with its label, each edge a curve from the
 * bottom of its source to the top of its target. Styles, custom nodes and handles are not in it.
 */
export function picture(nodes: readonly InternalNode[], edges: readonly Edge[], bounds: Rect): string {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const box = (node: InternalNode) => ({
    ...node.internals.positionAbsolute,
    width: node.measured.width ?? 0,
    height: node.measured.height ?? 0,
  });
  const curves = edges.flatMap((edge) => {
    const source = byId.get(edge.source);
    const target = byId.get(edge.target);
    if (!source || !target) return [];
    const from = box(source);
    const to = box(target);
    const [path] = getBezierPath({
      sourceX: from.x + from.width / 2,
      sourceY: from.y + from.height,
      targetX: to.x + to.width / 2,
      targetY: to.y,
    });
    return [`<path d="${path}" fill="none" stroke="#b1b1b7"/>`];
  });
  const boxes = nodes.map((node) => {
    const { x, y, width, height } = box(node);
    const label = typeof node.data['label'] === 'string' ? node.data['label'] : node.id;
    return (
      `<rect x="${String(x)}" y="${String(y)}" width="${String(width)}" height="${String(height)}" rx="3" fill="#fff" stroke="#1a192b"/>` +
      `<text x="${String(x + width / 2)}" y="${String(y + height / 2)}" text-anchor="middle" dominant-baseline="middle">${escape(label)}</text>`
    );
  });
  const width = bounds.width + 2 * margin;
  const height = bounds.height + 2 * margin;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${String(width)}" height="${String(height)}" ` +
    `viewBox="${String(bounds.x - margin)} ${String(bounds.y - margin)} ${String(width)} ${String(height)}" font-family="sans-serif" font-size="12">` +
    `<rect x="${String(bounds.x - margin)}" y="${String(bounds.y - margin)}" width="100%" height="100%" fill="#fff"/>` +
    `${curves.join('')}${boxes.join('')}</svg>`
  );
}
