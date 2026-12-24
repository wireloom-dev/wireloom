import { EdgeLayer, type EdgeRenderer } from '../contracts';

/** The default layer. It draws nothing itself, so every edge is SVG. */
export class SvgEdgeLayer extends EdgeLayer {
  override draws(): boolean {
    return false;
  }
  override create(): EdgeRenderer | null {
    return null;
  }
}
