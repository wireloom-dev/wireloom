// The nodes and edges read their places from one texture. So a node that moves is one write, whatever hangs on it, and
// a drag of the selection is one uniform. The curve as a strip of one instance, smoothed in the fragment shader, is the
// idea of WP-422 (packages/renderers/webgl/shaders.ts).

const common = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp usampler2D;
uniform vec3 view;
uniform vec2 size;
uniform vec2 drag;
uniform sampler2D places;
uniform usampler2D nodeFlags;

ivec2 cell(uint index) { return ivec2(index & 2047u, index >> 11u); }
uint flagsOf(uint index) { return texelFetch(nodeFlags, cell(index), 0).r; }
vec4 placeOf(uint index, uint flags) {
  vec4 place = texelFetch(places, cell(index), 0);
  if ((flags & 1u) != 0u) place.xy += drag;
  return place;
}
/** From pixels of the page to the clip space. */
vec4 clip(vec2 pixel) { return vec4(pixel.x / size.x * 2.0 - 1.0, 1.0 - pixel.y / size.y * 2.0, 0.0, 1.0); }
const vec4 nowhere = vec4(2.0, 2.0, 2.0, 1.0);
`;

export const edgeVertex = `${common}
uniform float parts;
in uvec2 ends;
in uint edgeFlags;
out float across;
flat out float reach;
flat out vec4 color;

void main() {
  uint sourceFlags = flagsOf(ends.x);
  uint targetFlags = flagsOf(ends.y);
  gl_Position = nowhere;
  if (((edgeFlags | sourceFlags | targetFlags) & 2u) != 0u) return;
  vec4 source = placeOf(ends.x, sourceFlags);
  vec4 target = placeOf(ends.y, targetFlags);
  // As getBezierPath() of the kernel, from the middle of the bottom to the middle of the top.
  vec2 a = (source.xy + vec2(source.z * 0.5, source.w)) * view.z + view.xy;
  vec2 d = (target.xy + vec2(target.z * 0.5, 0.0)) * view.z + view.xy;
  float down = (d.y - a.y) / view.z;
  float control = (down >= 0.0 ? 0.5 * down : 6.25 * sqrt(-down)) * view.z;
  vec2 b = a + vec2(0.0, control);
  vec2 c = d - vec2(0.0, control);
  vec2 low = min(min(a, b), min(c, d));
  vec2 high = max(max(a, b), max(c, d));
  if (high.x < 0.0 || high.y < 0.0 || low.x > size.x || low.y > size.y) return;

  float t = float(gl_VertexID >> 1) / parts;
  float u = 1.0 - t;
  vec2 point = u * u * u * a + 3.0 * u * u * t * b + 3.0 * u * t * t * c + t * t * t * d;
  vec2 along = 3.0 * u * u * (b - a) + 6.0 * u * t * (c - b) + 3.0 * t * t * (d - c);
  along = dot(along, along) > 1e-6 ? normalize(along) : normalize(d - a + vec2(1e-3, 0.0));
  bool isSelected = (edgeFlags & 1u) != 0u;
  float width = isSelected ? max(1.5, 1.5 * view.z) : view.z;
  reach = max(width, 1.0) * 0.5 + 0.5;
  across = (gl_VertexID & 1) == 0 ? -reach : reach;
  // A line of less than a pixel is a pixel wide and fainter, but never too faint to see.
  float strength = clamp(width, isSelected ? 0.6 : 0.12, 1.0);
  color = (isSelected ? vec4(0.15, 0.39, 0.92, 1.0) : vec4(0.69, 0.69, 0.72, 1.0)) * strength;
  gl_Position = clip(point + vec2(-along.y, along.x) * across);
}`;

export const edgeFragment = `#version 300 es
precision highp float;
in float across;
flat in float reach;
flat in vec4 color;
out vec4 result;
void main() {
  result = color * clamp(reach - abs(across), 0.0, 1.0);
}`;

/** How far a handle stands out of its node. */
const edge = '4.0';

export const nodeVertex = `${common}
uniform usampler2D labels;
out vec2 local;
flat out vec2 box;
flat out uint flags;
flat out uvec4 label;

void main() {
  uint index = uint(gl_InstanceID);
  flags = flagsOf(index);
  gl_Position = nowhere;
  if ((flags & 2u) != 0u) return;
  vec4 place = placeOf(index, flags);
  box = place.zw;
  vec2 low = (place.xy - ${edge}) * view.z + view.xy;
  vec2 high = (place.xy + box + ${edge}) * view.z + view.xy;
  if (high.x < 0.0 || high.y < 0.0 || low.x > size.x || low.y > size.y) return;
  label = texelFetch(labels, cell(index), 0);
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  local = corner * (box + 2.0 * ${edge}) - ${edge};
  gl_Position = clip((place.xy + local) * view.z + view.xy);
}`;

export const nodeFragment = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D glyphs;
uniform float zoom;
in vec2 local;
flat in vec2 box;
flat in uint flags;
flat in uvec4 label;
out vec4 result;

/** How far outside of a rounded rectangle. */
float outside(vec2 point, vec2 size, float radius) {
  vec2 away = abs(point - size * 0.5) - size * 0.5 + radius;
  return length(max(away, 0.0)) + min(max(away.x, away.y), 0.0) - radius;
}

void main() {
  bool isSelected = (flags & 1u) != 0u;
  float pixel = 1.0 / zoom;
  vec3 ink = isSelected ? vec3(0.15, 0.39, 0.92) : vec3(0.1, 0.1, 0.17);
  vec3 paper = isSelected ? vec3(0.86, 0.92, 1.0) : vec3(1.0);
  // Far away there is no room for a border, and the node is a grey rectangle as the eye would see it.
  float far = clamp((0.12 - zoom) / 0.08, 0.0, 1.0);
  float gap = outside(local, box, 4.0);
  float inside = clamp(0.5 - gap / pixel, 0.0, 1.0);
  float border = clamp(0.5 + (gap + max(1.0, 0.7 * pixel)) / pixel, 0.0, 1.0);
  vec3 color = mix(paper, ink, mix(border, isSelected ? 0.9 : 0.45, far));

  // The label: which letter this pixel is in, and what the picture of the letters has there. Nothing is laid out.
  vec2 letter = (local - vec2(10.0, 6.0)) / vec2(6.6, 15.0);
  if (zoom > 0.22 && letter.x > 0.0 && letter.x < 16.0 && letter.y > 0.0 && letter.y < 1.0) {
    int at = int(letter.x);
    uint code = (label[at >> 2] >> uint((at & 3) * 8)) & 255u;
    if (code > 32u) {
      vec2 cell = vec2(float((code - 32u) & 15u), float((code - 32u) >> 4u));
      vec2 scale = vec2(1.0 / 16.0, 1.0 / 6.0);
      vec2 place = (cell + vec2(fract(letter.x), letter.y)) * scale;
      vec2 step = scale / vec2(6.6, 15.0) * pixel;
      float cover = textureGrad(glyphs, place, vec2(step.x, 0.0), vec2(0.0, step.y)).a;
      color = mix(color, vec3(0.0), cover * smoothstep(0.22, 0.35, zoom));
    }
  }
  float dots = min(distance(local, vec2(box.x * 0.5, 0.0)), distance(local, vec2(box.x * 0.5, box.y))) - 3.0;
  float dot = clamp(0.5 - dots / pixel, 0.0, 1.0) * (1.0 - far);
  color = mix(color, vec3(0.1, 0.1, 0.17), dot);
  float cover = max(inside, dot);
  if (far > 0.0) cover = mix(cover, 1.0, far);
  result = vec4(color * cover, cover);
}`;
