/** Texels in a row of the texture with the styles. */
export const STYLE_ROW = 1024;

/** A curve is cut so fine that no part of it is further than this from the line that is drawn, in device pixels. */
export const FLATNESS = 0.1;

/** What a joint has instead of a number where a line begins or ends. */
export const CAP = 1e9;

const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform sampler2D styles;
uniform float pixels; // device pixels in one unit of the flow
vec4 texel(int at) { return texelFetch(styles, ivec2(at % ${String(STYLE_ROW)}, at / ${String(STYLE_ROW)}), 0); }
`;

/** One instance is one straight line or one cubic curve. It becomes a band of triangles. */
export const LINE_VERTEX = `${HEAD}
layout(location = 0) in vec4 a;
layout(location = 1) in vec4 b;
layout(location = 2) in vec3 joints; // the length of the edge before it, and how it turns at its start and its end
layout(location = 3) in uint style;
uniform vec4 toClip; // clip = flow * toClip.xy + toClip.zw
uniform int parts;
uniform float offset; // of the dashes that move
out float across;
out vec2 ends;
out float along;
flat out vec2 span; // the length of the edge at both ends of the line
flat out vec4 color;
flat out float halfWidth;
flat out ivec2 dashes;

vec2 p0, p1, p2, p3;
vec2 speed(float t) {
  float u = 1.0 - t;
  return 3.0 * (u * u * (p1 - p0) + 2.0 * u * t * (p2 - p1) + t * t * (p3 - p2));
}
// The length of the curve up to t, by the formula of Gauss with eight points.
const vec4 X = vec4(0.1834346425, 0.5255324099, 0.7966664774, 0.9602898565);
const vec4 W = vec4(0.3626837834, 0.3137066459, 0.2223810345, 0.1012285363);
float lengthTo(float t) {
  float sum = 0.0;
  for (int i = 0; i < 4; i++) {
    sum += W[i] * (length(speed(0.5 * t * (1.0 - X[i]))) + length(speed(0.5 * t * (1.0 + X[i]))));
  }
  return 0.5 * t * sum;
}

void main() {
  // Outside of the picture, for what is not to be seen.
  gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
  int at = int(style);
  if (at == 0) return;
  int count = 1;
  p0 = a.xy;
  if (parts == 1) {
    p3 = a.zw;
    p1 = mix(p0, p3, 1.0 / 3.0);
    p2 = mix(p0, p3, 2.0 / 3.0);
  } else {
    p1 = a.zw;
    p2 = b.xy;
    p3 = b.zw;
    float bend = max(length(p0 - 2.0 * p1 + p2), length(p1 - 2.0 * p2 + p3));
    count = clamp(int(ceil(sqrt(0.75 * bend * pixels / ${String(FLATNESS)}))), 1, parts);
  }
  vec4 look = texel(at + 1);
  halfWidth = 0.5 * look.x * pixels;
  if (halfWidth <= 0.0 || (p0 == p3 && p0 == p1 && p0 == p2)) return;
  float reach = halfWidth + 1.0;
  vec4 hull = vec4(min(min(p0, p1), min(p2, p3)), max(max(p0, p1), max(p2, p3))) * toClip.xyxy + toClip.zwzw;
  vec2 margin = 4.0 * reach / pixels * abs(toClip.xy);
  if (hull.x - margin.x > 1.0 || hull.z + margin.x < -1.0 || hull.w - margin.y > 1.0 || hull.y + margin.y < -1.0) return;

  int part = min(gl_VertexID >> 1, count);
  float t = float(part) / float(count);
  float u = 1.0 - t;
  vec2 point = u * u * u * p0 + 3.0 * u * u * t * p1 + 3.0 * u * t * t * p2 + t * t * t * p3;
  vec2 direction = speed(t);
  // A control point may be at the end itself. The next one has the direction then.
  if (dot(direction, direction) < 1e-8) direction = t < 0.5 ? p2 - p0 : p3 - p1;
  if (dot(direction, direction) < 1e-8) direction = p3 - p0;
  direction = normalize(direction);

  across = (gl_VertexID & 1) == 0 ? -reach : reach;
  bool starts = joints.y >= ${CAP.toExponential()};
  bool stops = joints.z >= ${CAP.toExponential()};
  // At a corner both lines end on the line that halves it, and at an end there is a pixel more to fade out.
  float shift = 0.0;
  if (part == 0) shift = starts ? -1.0 : across * joints.y;
  if (part == count) shift = stops ? 1.0 : -across * joints.z;
  ends = vec2(
    starts ? (part == 0 ? 0.0 : distance(point, p0) * pixels) + shift : 1e6,
    stops ? (part == count ? 0.0 : distance(point, p3) * pixels) - shift : 1e6
  );
  shift /= pixels;
  dashes = ivec2(at + 2, int(look.y));
  along = 0.0;
  span = vec2(0.0);
  if (dashes.y > 0) {
    vec2 lengths = parts == 1 ? vec2(t, 1.0) * distance(p0, p3) : vec2(lengthTo(t), lengthTo(1.0));
    span = joints.x + look.z * offset + vec2(0.0, lengths.y);
    along = span.x + lengths.x + shift;
  }
  color = texel(at);
  point += vec2(-direction.y, direction.x) * across / pixels + direction * shift;
  gl_Position = vec4(point * toClip.xy + toClip.zw, 0.0, 1.0);
}`;

/**
 * How much of a pixel is on one side of a line, `far` pixels inside of it. `way` is the direction to the line: a pixel
 * is a square, so it is wider for a slanted one. `cover` is the same for a band around a line.
 */
const COVER = `
float sideOf(float far, vec2 way) {
  vec2 size = abs(way);
  float most = max(size.x, size.y);
  float least = min(size.x, size.y);
  float reach = 0.5 * (most + least);
  float rest = max(reach - abs(far), 0.0);
  // Only the triangle at a corner of the pixel is left, or it is cut from side to side.
  float beyond = rest < least ? rest * rest / (2.0 * most * least) : max(0.5 - abs(far) / most, 0.0);
  return far > 0.0 ? 1.0 - beyond : beyond;
}
float cover(float d, float h, vec2 way) { return sideOf(h - d, way) - sideOf(-h - d, way); }
out vec4 pixel;
void paint(vec4 color, float covered) {
  float alpha = color.a * covered;
  pixel = vec4(color.rgb * alpha, alpha);
}`;

export const LINE_FRAGMENT = `${HEAD}${COVER}
in float across;
in vec2 ends;
in float along;
flat in vec2 span;
flat in vec4 color;
flat in float halfWidth;
flat in ivec2 dashes; // the first texel with their lengths, and how many there are

// How much of the line up to two points is in a dash.
vec2 dashed(vec2 to) {
  float total = 0.0;
  float drawn = 0.0;
  for (int i = 0; i < dashes.y; i += 2) {
    vec4 four = texel(dashes.x + i / 4);
    vec2 pair = (i & 2) == 0 ? four.xy : four.zw;
    total += pair.x + pair.y;
    drawn += pair.x;
  }
  vec2 rounds = floor(to / total);
  vec2 rest = to - rounds * total;
  vec2 sum = rounds * drawn;
  float from = 0.0;
  for (int i = 0; i < dashes.y; i += 2) {
    vec4 four = texel(dashes.x + i / 4);
    vec2 pair = (i & 2) == 0 ? four.xy : four.zw;
    sum += clamp(rest - from, 0.0, pair.x);
    from += pair.x + pair.y;
  }
  return sum;
}

void main() {
  vec2 way = normalize(vec2(dFdx(across), dFdy(across)));
  float covered = cover(across, halfWidth, way) * sideOf(ends.x, way) * sideOf(ends.y, way);
  if (dashes.y > 0) {
    // A dash that ends at a corner does not go around it.
    vec2 sum = dashed(clamp(along, span.x, span.y) + vec2(-0.5, 0.5) / pixels);
    covered *= clamp((sum.y - sum.x) * pixels, 0.0, 1.0);
  }
  paint(color, covered);
}`;

/** One instance is one marker, in the square around its outline. */
export const MARKER_VERTEX = `${HEAD}
layout(location = 0) in vec4 place; // the end of the edge, and the direction of the marker
layout(location = 1) in uint style;
uniform vec4 toClip;
out vec2 at;
flat out vec2 direction;
flat out int outline;

void main() {
  gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
  outline = int(style);
  if (outline == 0) return;
  vec4 look = texel(outline + 1);
  if (look.x <= 0.0) return;
  direction = place.zw;
  vec4 box = texel(outline + 2);
  float margin = 0.5 * look.y + 1.5 / (look.x * pixels);
  at = mix(box.xy - margin, box.zw + margin, vec2(gl_VertexID & 1, gl_VertexID >> 1));
  vec2 point = place.xy + look.x * vec2(at.x * place.z - at.y * place.w, at.x * place.w + at.y * place.z);
  gl_Position = vec4(point * toClip.xy + toClip.zw, 0.0, 1.0);
}`;

export const MARKER_FRAGMENT = `${HEAD}${COVER}
in vec2 at;
flat in vec2 direction;
flat in int outline;

vec2 corner(int i) {
  vec4 two = texel(outline + 3 + i / 2);
  return (i & 1) == 0 ? two.xy : two.zw;
}

void main() {
  vec4 look = texel(outline + 1);
  vec2 nearest = vec2(1e9);
  bool inside = false;
  vec2 from = corner(0);
  for (int i = 1; i < int(look.w); i++) {
    vec2 to = corner(i);
    vec2 side = to - from;
    vec2 way = at - from;
    vec2 gap = way - side * clamp(dot(way, side) / dot(side, side), 0.0, 1.0);
    if (dot(gap, gap) < dot(nearest, nearest)) nearest = gap;
    if ((from.y > at.y) != (to.y > at.y) && way.x < side.x * way.y / side.y) inside = !inside;
    from = to;
  }
  float scale = look.x * pixels;
  float gap = length(nearest);
  vec2 way = gap > 0.0 ? nearest / gap : vec2(1.0, 0.0);
  way = vec2(way.x * direction.x - way.y * direction.y, way.x * direction.y + way.y * direction.x);
  float outside = (inside ? -gap : gap) * scale;
  float stroke = 0.5 * look.y * scale;
  paint(texel(outline), look.z > 0.0 ? sideOf(stroke - outside, way) : cover(outside, stroke, way));
}`;
