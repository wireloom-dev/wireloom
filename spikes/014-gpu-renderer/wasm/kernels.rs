// The four compute kernels, the same algorithms in the same order as kernels.mjs. Arithmetic is
// f64 on f32 storage, as in JavaScript, so results are bit for bit identical.
use std::slice::{from_raw_parts as read, from_raw_parts_mut as write};

#[no_mangle]
pub extern "C" fn alloc(bytes: usize) -> *mut u8 {
    let mut buffer = Vec::<u64>::with_capacity(bytes.div_ceil(8));
    let pointer = buffer.as_mut_ptr();
    std::mem::forget(buffer);
    pointer as *mut u8
}

#[no_mangle]
pub extern "C" fn add(a: u32, b: u32) -> u32 {
    a.wrapping_add(b)
}

/// Indices of the boxes (x0, y0, x1, y1) that overlap the rectangle.
#[no_mangle]
pub unsafe extern "C" fn scan(boxes: *const f32, n: usize, x0: f32, y0: f32, x1: f32, y1: f32, out: *mut u32) -> u32 {
    let boxes = read(boxes, n * 4);
    let out = write(out, n);
    let mut found = 0;
    for (i, b) in boxes.chunks_exact(4).enumerate() {
        if b[0] <= x1 && b[2] >= x0 && b[1] <= y1 && b[3] >= y0 {
            out[found] = i as u32;
            found += 1;
        }
    }
    found as u32
}

fn axis(p0: f64, p1: f64, p2: f64, p3: f64) -> (f64, f64) {
    let mut low = p0.min(p3);
    let mut high = p0.max(p3);
    let a = p3 - 3.0 * p2 + 3.0 * p1 - p0;
    let b = 2.0 * (p2 - 2.0 * p1 + p0);
    let c = p1 - p0;
    let mut visit = |t: f64| {
        if t > 0.0 && t < 1.0 {
            let u = 1.0 - t;
            let v = u * u * u * p0 + 3.0 * u * u * t * p1 + 3.0 * u * t * t * p2 + t * t * t * p3;
            low = low.min(v);
            high = high.max(v);
        }
    };
    if a.abs() < 1e-9 {
        if b != 0.0 {
            visit(-c / b);
        }
    } else {
        let d = b * b - 4.0 * a * c;
        if d >= 0.0 {
            visit((-b + d.sqrt()) / (2.0 * a));
            visit((-b - d.sqrt()) / (2.0 * a));
        }
    }
    (low, high)
}

/// Exact bounds of n cubics (8 numbers each).
#[no_mangle]
pub unsafe extern "C" fn bounds(curves: *const f32, n: usize, out: *mut f32) {
    let out = write(out, n * 4);
    for (c, o) in read(curves, n * 8).chunks_exact(8).zip(out.chunks_exact_mut(4)) {
        let x = axis(c[0] as f64, c[2] as f64, c[4] as f64, c[6] as f64);
        let y = axis(c[1] as f64, c[3] as f64, c[5] as f64, c[7] as f64);
        o.copy_from_slice(&[x.0 as f32, y.0 as f32, x.1 as f32, y.1 as f32]);
    }
}

/// One force directed step: all pairs repel, edges pull.
#[no_mangle]
pub unsafe extern "C" fn force(pos: *mut f32, n: usize, edges: *const u32, m: usize, disp: *mut f32) {
    let pos = write(pos, n * 2);
    let disp = write(disp, n * 2);
    let k = 100.0f64;
    for i in 0..n {
        let (x, y) = (pos[i * 2] as f64, pos[i * 2 + 1] as f64);
        let (mut dx_sum, mut dy_sum) = (0.0f64, 0.0f64);
        for j in 0..n {
            let dx = x - pos[j * 2] as f64;
            let dy = y - pos[j * 2 + 1] as f64;
            let f = k * k / (dx * dx + dy * dy + 0.01);
            dx_sum += dx * f;
            dy_sum += dy * f;
        }
        disp[i * 2] = dx_sum as f32;
        disp[i * 2 + 1] = dy_sum as f32;
    }
    for e in read(edges, m * 2).chunks_exact(2) {
        let (a, b) = (e[0] as usize * 2, e[1] as usize * 2);
        let dx = pos[a] as f64 - pos[b] as f64;
        let dy = pos[a + 1] as f64 - pos[b + 1] as f64;
        let f = (dx * dx + dy * dy).sqrt() / k;
        disp[a] = (disp[a] as f64 - dx * f) as f32;
        disp[a + 1] = (disp[a + 1] as f64 - dy * f) as f32;
        disp[b] = (disp[b] as f64 + dx * f) as f32;
        disp[b + 1] = (disp[b + 1] as f64 + dy * f) as f32;
    }
    for i in 0..n * 2 {
        pos[i] = (pos[i] as f64 + (disp[i] as f64).clamp(-10.0, 10.0)) as f32;
    }
}

// Hand written SIMD, to see the best case. Scan returns the same hits; the f32 repulsion does not
// return the same bits as the f64 JavaScript, only the same forces within rounding.
use std::arch::wasm32::*;

#[no_mangle]
pub unsafe extern "C" fn scan_simd(boxes: *const f32, n: usize, x0: f32, y0: f32, x1: f32, y1: f32, out: *mut u32) -> u32 {
    let out = write(out, n);
    let limit = f32x4(x1, y1, -x0, -y0);
    let sign = f32x4(1.0, 1.0, -1.0, -1.0);
    let mut found = 0;
    for i in 0..n {
        // box <= (x1, y1) and box end >= (x0, y0), as one comparison of four lanes.
        let b = v128_load(boxes.add(i * 4) as *const v128);
        if i32x4_all_true(f32x4_le(f32x4_mul(b, sign), limit)) {
            out[found] = i as u32;
            found += 1;
        }
    }
    found as u32
}

/// Positions as two arrays (all x, then all y); repulsion only, which is the O(n^2) part.
#[no_mangle]
pub unsafe extern "C" fn repel_simd(xs: *const f32, ys: *const f32, n: usize, disp: *mut f32) {
    let disp = write(disp, n * 2);
    let k2 = f32x4_splat(10_000.0);
    let eps = f32x4_splat(0.01);
    for i in 0..n {
        let x = f32x4_splat(*xs.add(i));
        let y = f32x4_splat(*ys.add(i));
        let (mut sx, mut sy) = (f32x4_splat(0.0), f32x4_splat(0.0));
        for j in (0..n / 4 * 4).step_by(4) {
            let dx = f32x4_sub(x, v128_load(xs.add(j) as *const v128));
            let dy = f32x4_sub(y, v128_load(ys.add(j) as *const v128));
            let f = f32x4_div(k2, f32x4_add(f32x4_add(f32x4_mul(dx, dx), f32x4_mul(dy, dy)), eps));
            sx = f32x4_add(sx, f32x4_mul(dx, f));
            sy = f32x4_add(sy, f32x4_mul(dy, f));
        }
        let sum = |v: v128| {
            f32x4_extract_lane::<0>(v) + f32x4_extract_lane::<1>(v) + f32x4_extract_lane::<2>(v) + f32x4_extract_lane::<3>(v)
        };
        let (mut tx, mut ty) = (sum(sx), sum(sy));
        for j in n / 4 * 4..n {
            let dx = *xs.add(i) - *xs.add(j);
            let dy = *ys.add(i) - *ys.add(j);
            let f = 10_000.0 / (dx * dx + dy * dy + 0.01);
            tx += dx * f;
            ty += dy * f;
        }
        disp[i * 2] = tx;
        disp[i * 2 + 1] = ty;
    }
}

/// Orthogonal A* on an occupancy grid with a turn penalty. Writes the cost of each route.
#[no_mangle]
pub unsafe extern "C" fn route(grid: *const u8, w: usize, h: usize, pairs: *const u32, count: usize, out: *mut u32) {
    let grid = read(grid, w * h);
    let out = write(out, count);
    let mut best = vec![u32::MAX; w * h * 4];
    let mut heap: Vec<(u32, u32)> = Vec::with_capacity(w * h);
    for (r, pair) in read(pairs, count * 2).chunks_exact(2).enumerate() {
        let (from, to) = (pair[0] as usize, pair[1] as usize);
        let (tx, ty) = ((to % w) as isize, (to / w) as isize);
        let estimate = |x: isize, y: isize| (((x - tx).abs() + (y - ty).abs()) * 10) as u32;
        best.fill(u32::MAX);
        heap.clear();
        for direction in 0..4 {
            best[from * 4 + direction] = 0;
            push(&mut heap, (estimate((from % w) as isize, (from / w) as isize), (from * 4 + direction) as u32));
        }
        out[r] = u32::MAX;
        while let Some((priority, state)) = pop(&mut heap) {
            let cell = state as usize / 4;
            let direction = state as usize % 4;
            let (x, y) = ((cell % w) as isize, (cell / w) as isize);
            let cost = best[state as usize];
            if priority > cost + estimate(x, y) {
                continue;
            }
            if cell == to {
                out[r] = cost;
                break;
            }
            for (next, (dx, dy)) in [(1isize, 0isize), (0, 1), (-1, 0), (0, -1)].iter().enumerate() {
                let (nx, ny) = (x + dx, y + dy);
                if nx < 0 || ny < 0 || nx >= w as isize || ny >= h as isize {
                    continue;
                }
                let n = ny as usize * w + nx as usize;
                if grid[n] != 0 {
                    continue;
                }
                let step = cost + 10 + if next == direction { 0 } else { 5 };
                if step < best[n * 4 + next] {
                    best[n * 4 + next] = step;
                    push(&mut heap, (step + estimate(nx, ny), (n * 4 + next) as u32));
                }
            }
        }
    }
}

fn push(heap: &mut Vec<(u32, u32)>, item: (u32, u32)) {
    heap.push(item);
    let mut i = heap.len() - 1;
    while i > 0 {
        let parent = (i - 1) / 2;
        if heap[parent].0 <= item.0 {
            break;
        }
        heap[i] = heap[parent];
        i = parent;
    }
    heap[i] = item;
}

fn pop(heap: &mut Vec<(u32, u32)>) -> Option<(u32, u32)> {
    let top = *heap.first()?;
    let last = heap.pop()?;
    let size = heap.len();
    if size > 0 {
        let mut i = 0;
        loop {
            let mut child = i * 2 + 1;
            if child >= size {
                break;
            }
            if child + 1 < size && heap[child + 1].0 < heap[child].0 {
                child += 1;
            }
            if heap[child].0 >= last.0 {
                break;
            }
            heap[i] = heap[child];
            i = child;
        }
        heap[i] = last;
    }
    Some(top)
}
