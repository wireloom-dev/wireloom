//! The force simulation of `src/force.ts` in the same order, so that the results are the same to the last bit. Change
//! both together; `src/force-kernel.spec.ts` compares them.
//!
//! Only additions, multiplications, divisions and square roots of 64 bit numbers are used: WebAssembly and JavaScript
//! round all of them in the same way.
#![no_std]

use core::arch::wasm32::*;
use core::slice::from_raw_parts_mut;

#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    unreachable()
}

const LEAF: usize = 8;
const FAN: usize = 4;
const THETA: f64 = 0.81;
const COOLING: f64 = 0.0228;
const FRICTION: f64 = 0.6;
const GRAVITY: f64 = 0.05;
const CELLS: usize = 2048;
const STACK: usize = 128;

/// Hands out the parts of a block of memory, each at a multiple of 16 bytes.
struct Arena(usize);

impl Arena {
    unsafe fn take<T>(&mut self, count: usize) -> &'static mut [T] {
        let start = self.0;
        self.0 += (count * size_of::<T>() + 15) & !15;
        from_raw_parts_mut(start as *mut T, count)
    }
}

/// An element without a check of the index. Every index comes from the tree or from the task, whose springs are
/// checked before they come here.
macro_rules! at {
    ($array:expr, $index:expr) => {
        *$array.get_unchecked_mut($index)
    };
}

/// Two numbers from an array. It may read one behind the end, so the arrays of the tree are longer than the tree.
macro_rules! pair {
    ($array:expr, $index:expr) => {
        v128_load64x2($array.as_ptr().add($index))
    };
}

unsafe fn v128_load64x2(from: *const f64) -> v128 {
    v128_load(from.cast())
}

fn low(a: f64, b: f64) -> f64 {
    if b < a { b } else { a }
}

fn high(a: f64, b: f64) -> f64 {
    if b > a { b } else { a }
}

fn root(value: f64) -> f64 {
    f64x2_extract_lane::<0>(f64x2_sqrt(f64x2_splat(value)))
}

fn sum(v: v128) -> f64 {
    f64x2_extract_lane::<0>(v) + f64x2_extract_lane::<1>(v)
}

fn spread(value: u32) -> u32 {
    let mut bits = value;
    bits = (bits | (bits << 8)) & 0x00ff00ff;
    bits = (bits | (bits << 4)) & 0x0f0f0f0f;
    bits = (bits | (bits << 2)) & 0x33333333;
    (bits | (bits << 1)) & 0x55555555
}

struct Simulation {
    n: usize,
    x: &'static mut [f64],
    y: &'static mut [f64],
    radius: &'static mut [f64],
    vx: &'static mut [f64],
    vy: &'static mut [f64],
    order: &'static mut [u32],
    other: &'static mut [u32],
    keys: &'static mut [u32],
    counts: &'static mut [u32],
    sx: &'static mut [f64],
    sy: &'static mut [f64],
    sr: &'static mut [f64],
    leaves: usize,
    size: usize,
    from: &'static mut [u32],
    to: &'static mut [u32],
    x0: &'static mut [f64],
    y0: &'static mut [f64],
    x1: &'static mut [f64],
    y1: &'static mut [f64],
    cx: &'static mut [f64],
    cy: &'static mut [f64],
    mass: &'static mut [f64],
    lx: &'static mut [f64],
    ly: &'static mut [f64],
    lm: &'static mut [f64],
    stack: &'static mut [u32],
}

/// Runs the simulation on the arrays at `block`, one after the other: x, y, radius, free, then source, target,
/// length, strength and bias. Returns the end of the memory it needs; with no steps it does nothing else.
///
/// # Safety
/// The memory must reach to the end this returns, and the ends of the springs must be less than `n`.
#[no_mangle]
pub unsafe extern "C" fn simulate(block: usize, n: usize, m: usize, repulsion: f64, warmth: f64, steps: u32) -> usize {
    let mut arena = Arena(block);
    let x = arena.take::<f64>(n);
    let y = arena.take::<f64>(n);
    let radius = arena.take::<f64>(n);
    let free = arena.take::<f64>(n);
    let source = arena.take::<u32>(m);
    let target = arena.take::<u32>(m);
    let length = arena.take::<f64>(m);
    let strength = arena.take::<f64>(m);
    let bias = arena.take::<f64>(m);
    let leaves = n.div_ceil(LEAF);
    let most = 2 * leaves + 16;
    let mut s = Simulation {
        n,
        x,
        y,
        radius,
        vx: arena.take(n),
        vy: arena.take(n),
        order: arena.take(n),
        other: arena.take(n),
        keys: arena.take(n),
        counts: arena.take(CELLS),
        sx: arena.take(n),
        sy: arena.take(n),
        sr: arena.take(n),
        leaves,
        size: 0,
        from: arena.take(most),
        to: arena.take(most),
        x0: arena.take(most),
        y0: arena.take(most),
        x1: arena.take(most),
        y1: arena.take(most),
        cx: arena.take(most),
        cy: arena.take(most),
        mass: arena.take(most),
        lx: arena.take(n + most),
        ly: arena.take(n + most),
        lm: arena.take(n + most),
        stack: arena.take(STACK),
    };
    if steps == 0 || n == 0 {
        return arena.0;
    }
    s.vx.fill(0.0);
    s.vy.fill(0.0);
    s.plant();

    let mut alpha = warmth;
    for _ in 0..steps {
        alpha -= alpha * COOLING;
        for spring in 0..m {
            let (a, b) = (at!(source, spring) as usize, at!(target, spring) as usize);
            let mut dx = (at!(s.x, b) + at!(s.vx, b)) - (at!(s.x, a) + at!(s.vx, a));
            let dy = (at!(s.y, b) + at!(s.vy, b)) - (at!(s.y, a) + at!(s.vy, a));
            let mut square = dx * dx + dy * dy;
            if square == 0.0 {
                dx = 1.0;
                square = 1.0;
            }
            let distance = root(square);
            let pull = (distance - at!(length, spring)) / distance * alpha * at!(strength, spring);
            let (by_x, by_y) = (dx * pull, dy * pull);
            let part = at!(bias, spring);
            let rest = 1.0 - part;
            at!(s.vx, b) -= by_x * part;
            at!(s.vy, b) -= by_y * part;
            at!(s.vx, a) += by_x * rest;
            at!(s.vy, a) += by_y * rest;
        }
        s.sort();
        s.repel(repulsion * alpha);
        s.collide();
        let gravity = GRAVITY * alpha;
        for i in 0..n {
            let moves = at!(free, i);
            at!(s.vx, i) = (at!(s.vx, i) - at!(s.x, i) * gravity) * FRICTION * moves;
            at!(s.vy, i) = (at!(s.vy, i) - at!(s.y, i) * gravity) * FRICTION * moves;
            at!(s.x, i) += at!(s.vx, i);
            at!(s.y, i) += at!(s.vy, i);
        }
    }
    arena.0
}

impl Simulation {
    /// The ranges of the tree, which depend on the number of bodies only.
    unsafe fn plant(&mut self) {
        for body in (0..self.n).step_by(LEAF) {
            self.add(body, (body + LEAF).min(self.n));
        }
        let mut below = 0;
        loop {
            let above = self.size;
            for child in (below..above).step_by(FAN) {
                self.add(child, (child + FAN).min(above));
            }
            below = above;
            if self.size - below <= 1 {
                break;
            }
        }
    }

    unsafe fn add(&mut self, from: usize, to: usize) {
        at!(self.from, self.size) = from as u32;
        at!(self.to, self.size) = to as u32;
        self.size += 1;
    }

    unsafe fn children(&mut self, node: usize) -> (usize, usize) {
        (at!(self.from, node) as usize, at!(self.to, node) as usize)
    }

    unsafe fn sort(&mut self) {
        let mut left = at!(self.x, 0);
        let mut right = left;
        let mut upper = at!(self.y, 0);
        let mut lower = upper;
        for i in 1..self.n {
            left = low(left, at!(self.x, i));
            right = high(right, at!(self.x, i));
            upper = low(upper, at!(self.y, i));
            lower = high(lower, at!(self.y, i));
        }
        let scale = (CELLS - 1) as f64 / high(high(right - left, lower - upper), 1.0);
        for i in 0..self.n {
            let column = ((at!(self.x, i) - left) * scale) as u32;
            let row = ((at!(self.y, i) - upper) * scale) as u32;
            at!(self.keys, i) = spread(column) | (spread(row) << 1);
            at!(self.other, i) = i as u32;
        }
        sort_digit(self.keys, self.counts, self.other, self.order, 0);
        sort_digit(self.keys, self.counts, self.order, self.other, 11);
        for i in 0..self.n {
            at!(self.order, i) = at!(self.other, i);
        }
    }

    unsafe fn box_up(&mut self) {
        for node in self.leaves..self.size {
            let (begin, end) = self.children(node);
            let mut left = at!(self.x0, begin);
            let mut upper = at!(self.y0, begin);
            let mut right = at!(self.x1, begin);
            let mut lower = at!(self.y1, begin);
            for child in begin + 1..end {
                left = low(left, at!(self.x0, child));
                upper = low(upper, at!(self.y0, child));
                right = high(right, at!(self.x1, child));
                lower = high(lower, at!(self.y1, child));
            }
            at!(self.x0, node) = left;
            at!(self.y0, node) = upper;
            at!(self.x1, node) = right;
            at!(self.y1, node) = lower;
        }
    }

    unsafe fn repel(&mut self, force: f64) {
        for i in 0..self.n {
            let body = at!(self.order, i) as usize;
            at!(self.sx, i) = at!(self.x, body);
            at!(self.sy, i) = at!(self.y, body);
        }
        self.weigh();
        let one = f64x2_splat(1.0);
        for leaf in 0..self.leaves {
            let count = self.pushers(leaf);
            let (begin, end) = self.children(leaf);
            for i in begin..end {
                let x = f64x2_splat(at!(self.sx, i));
                let y = f64x2_splat(at!(self.sy, i));
                let mut push_x = f64x2_splat(0.0);
                let mut push_y = push_x;
                let mut j = 0;
                while j < count {
                    let dx = f64x2_sub(pair!(self.lx, j), x);
                    let dy = f64x2_sub(pair!(self.ly, j), y);
                    let square = f64x2_add(f64x2_mul(dx, dx), f64x2_mul(dy, dy));
                    let push = f64x2_div(pair!(self.lm, j), f64x2_pmax(one, square));
                    push_x = f64x2_add(push_x, f64x2_mul(dx, push));
                    push_y = f64x2_add(push_y, f64x2_mul(dy, push));
                    j += 2;
                }
                let body = at!(self.order, i) as usize;
                at!(self.vx, body) -= force * sum(push_x);
                at!(self.vy, body) -= force * sum(push_y);
            }
        }
    }

    unsafe fn weigh(&mut self) {
        for leaf in 0..self.leaves {
            let (begin, end) = self.children(leaf);
            let mut left = at!(self.sx, begin);
            let mut right = left;
            let mut upper = at!(self.sy, begin);
            let mut lower = upper;
            let mut sum_x = left;
            let mut sum_y = upper;
            for i in begin + 1..end {
                let (x, y) = (at!(self.sx, i), at!(self.sy, i));
                left = low(left, x);
                right = high(right, x);
                upper = low(upper, y);
                lower = high(lower, y);
                sum_x += x;
                sum_y += y;
            }
            let weight = (end - begin) as f64;
            at!(self.x0, leaf) = left;
            at!(self.y0, leaf) = upper;
            at!(self.x1, leaf) = right;
            at!(self.y1, leaf) = lower;
            at!(self.cx, leaf) = sum_x / weight;
            at!(self.cy, leaf) = sum_y / weight;
            at!(self.mass, leaf) = weight;
        }
        self.box_up();
        for node in self.leaves..self.size {
            let (begin, end) = self.children(node);
            let (mut sum_x, mut sum_y, mut sum) = (0.0, 0.0, 0.0);
            for child in begin..end {
                let weight = at!(self.mass, child);
                sum_x += at!(self.cx, child) * weight;
                sum_y += at!(self.cy, child) * weight;
                sum += weight;
            }
            at!(self.cx, node) = sum_x / sum;
            at!(self.cy, node) = sum_y / sum;
            at!(self.mass, node) = sum;
        }
    }

    unsafe fn pushers(&mut self, leaf: usize) -> usize {
        let left = f64x2_splat(at!(self.x0, leaf));
        let upper = f64x2_splat(at!(self.y0, leaf));
        let right = f64x2_splat(at!(self.x1, leaf));
        let lower = f64x2_splat(at!(self.y1, leaf));
        let zero = f64x2_splat(0.0);
        let theta = f64x2_splat(THETA);
        let mut count = 0;
        let mut depth = 1;
        at!(self.stack, 0) = self.size as u32 - 1;
        while depth > 0 {
            depth -= 1;
            let node = at!(self.stack, depth) as usize;
            let (begin, end) = self.children(node);
            // Which of the children are far enough away, two at once.
            let mut far = 0;
            for half in [0, 2] {
                let child = begin + half;
                let (x, y) = (pair!(self.cx, child), pair!(self.cy, child));
                let dx = f64x2_pmax(zero, f64x2_pmax(f64x2_sub(left, x), f64x2_sub(x, right)));
                let dy = f64x2_pmax(zero, f64x2_pmax(f64x2_sub(upper, y), f64x2_sub(y, lower)));
                let wide = f64x2_pmax(
                    f64x2_sub(pair!(self.x1, child), pair!(self.x0, child)),
                    f64x2_sub(pair!(self.y1, child), pair!(self.y0, child)),
                );
                let away = f64x2_mul(theta, f64x2_add(f64x2_mul(dx, dx), f64x2_mul(dy, dy)));
                far |= u32::from(i64x2_bitmask(f64x2_lt(f64x2_mul(wide, wide), away))) << half;
            }
            for child in begin..end {
                if far >> (child - begin) & 1 == 1 {
                    at!(self.lx, count) = at!(self.cx, child);
                    at!(self.ly, count) = at!(self.cy, child);
                    at!(self.lm, count) = at!(self.mass, child);
                    count += 1;
                } else if child >= self.leaves {
                    at!(self.stack, depth) = child as u32;
                    depth += 1;
                } else {
                    let (first, last) = self.children(child);
                    for i in first..last {
                        at!(self.lx, count) = at!(self.sx, i);
                        at!(self.ly, count) = at!(self.sy, i);
                        at!(self.lm, count) = 1.0;
                        count += 1;
                    }
                }
            }
        }
        if count % 2 > 0 {
            at!(self.lx, count) = 0.0;
            at!(self.ly, count) = 0.0;
            at!(self.lm, count) = 0.0;
            count += 1;
        }
        count
    }

    unsafe fn collide(&mut self) {
        for i in 0..self.n {
            let body = at!(self.order, i) as usize;
            at!(self.sx, i) = at!(self.x, body) + at!(self.vx, body);
            at!(self.sy, i) = at!(self.y, body) + at!(self.vy, body);
            at!(self.sr, i) = at!(self.radius, body);
        }
        for leaf in 0..self.leaves {
            let (begin, end) = self.children(leaf);
            let (mut left, mut right) = (f64::INFINITY, f64::NEG_INFINITY);
            let (mut upper, mut lower) = (f64::INFINITY, f64::NEG_INFINITY);
            for i in begin..end {
                let (x, y, r) = (at!(self.sx, i), at!(self.sy, i), at!(self.sr, i));
                left = low(left, x - r);
                right = high(right, x + r);
                upper = low(upper, y - r);
                lower = high(lower, y + r);
            }
            at!(self.x0, leaf) = left;
            at!(self.y0, leaf) = upper;
            at!(self.x1, leaf) = right;
            at!(self.y1, leaf) = lower;
        }
        self.box_up();
        for leaf in 0..self.leaves {
            let left = f64x2_splat(at!(self.x0, leaf));
            let upper = f64x2_splat(at!(self.y0, leaf));
            let right = f64x2_splat(at!(self.x1, leaf));
            let lower = f64x2_splat(at!(self.y1, leaf));
            let mut depth = 1;
            at!(self.stack, 0) = self.size as u32 - 1;
            while depth > 0 {
                depth -= 1;
                let node = at!(self.stack, depth) as usize;
                let (begin, end) = self.children(node);
                let mut apart = 0;
                for half in [0, 2] {
                    let child = begin + half;
                    let beside = v128_or(
                        f64x2_gt(pair!(self.x0, child), right),
                        f64x2_lt(pair!(self.x1, child), left),
                    );
                    let above = v128_or(
                        f64x2_gt(pair!(self.y0, child), lower),
                        f64x2_lt(pair!(self.y1, child), upper),
                    );
                    apart |= u32::from(i64x2_bitmask(v128_or(beside, above))) << half;
                }
                for child in begin..end {
                    if apart >> (child - begin) & 1 == 1 {
                        continue;
                    }
                    if child >= self.leaves {
                        at!(self.stack, depth) = child as u32;
                        depth += 1;
                    } else if child >= leaf {
                        self.separate(leaf, child);
                    }
                }
            }
        }
    }

    unsafe fn separate(&mut self, one: usize, two: usize) {
        let (left, upper) = (at!(self.x0, two), at!(self.y0, two));
        let (right, lower) = (at!(self.x1, two), at!(self.y1, two));
        let (begin, end) = self.children(one);
        let (first, last) = self.children(two);
        for i in begin..end {
            let (x, y, r) = (at!(self.sx, i), at!(self.sy, i), at!(self.sr, i));
            if x - r > right || x + r < left || y - r > lower || y + r < upper {
                continue;
            }
            // Which of the bodies overlap, two at once. What `i` does to one of them changes nothing for the others.
            let mut near = 0;
            for half in (0..LEAF).step_by(2) {
                let j = first + half;
                let dx = f64x2_sub(f64x2_splat(x), pair!(self.sx, j));
                let dy = f64x2_sub(f64x2_splat(y), pair!(self.sy, j));
                let reach = f64x2_add(f64x2_splat(r), pair!(self.sr, j));
                let square = f64x2_add(f64x2_mul(dx, dx), f64x2_mul(dy, dy));
                near |= u32::from(i64x2_bitmask(f64x2_lt(square, f64x2_mul(reach, reach)))) << half;
            }
            near &= (1 << (last - first)) - 1;
            if one == two {
                near &= !1 << (i - first);
            }
            let (mut move_x, mut move_y) = (0.0, 0.0);
            while near > 0 {
                let j = first + near.trailing_zeros() as usize;
                near &= near - 1;
                let mut dx = x - at!(self.sx, j);
                let dy = y - at!(self.sy, j);
                let q = at!(self.sr, j);
                let reach = r + q;
                let mut square = dx * dx + dy * dy;
                if square == 0.0 {
                    dx = 1.0;
                    square = 1.0;
                }
                let distance = root(square);
                let push = (reach - distance) / distance;
                let share = q * q / (r * r + q * q);
                let rest = 1.0 - share;
                let (by_x, by_y) = (dx * push, dy * push);
                move_x += by_x * share;
                move_y += by_y * share;
                let (back_x, back_y) = (by_x * rest, by_y * rest);
                let body = at!(self.order, j) as usize;
                at!(self.sx, j) -= back_x;
                at!(self.sy, j) -= back_y;
                at!(self.vx, body) -= back_x;
                at!(self.vy, body) -= back_y;
            }
            let body = at!(self.order, i) as usize;
            at!(self.sx, i) = x + move_x;
            at!(self.sy, i) = y + move_y;
            at!(self.vx, body) += move_x;
            at!(self.vy, body) += move_y;
        }
    }
}

unsafe fn sort_digit(keys: &mut [u32], counts: &mut [u32], from: &mut [u32], to: &mut [u32], shift: u32) {
    counts.fill(0);
    for i in 0..from.len() {
        let digit = (at!(keys, at!(from, i) as usize) >> shift) as usize & (CELLS - 1);
        at!(counts, digit) += 1;
    }
    let mut sum = 0;
    for digit in 0..CELLS {
        let count = at!(counts, digit);
        at!(counts, digit) = sum;
        sum += count;
    }
    for i in 0..from.len() {
        let body = at!(from, i);
        let digit = (at!(keys, body as usize) >> shift) as usize & (CELLS - 1);
        let place = at!(counts, digit) as usize;
        at!(counts, digit) += 1;
        at!(to, place) = body;
    }
}
