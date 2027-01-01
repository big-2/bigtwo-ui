//! Forward pass of the Expert network. JavaScript writes the weights and feature indices into
//! this module's memory. All features are 0 or 1, so a row is a list of the ones that are on.
#![no_std]
use core::arch::wasm32::*;
use core::ptr::{addr_of, addr_of_mut};

const FEATURES: usize = 487;
const WIDTH: usize = 512;
const MODEL: usize = (FEATURES + 1) * WIDTH + 2 * (WIDTH + 1) * WIDTH + WIDTH + 1;

#[repr(C, align(16))]
struct Aligned<const N: usize>([f32; N]);

static mut WEIGHTS: Aligned<MODEL> = Aligned([0.0; MODEL]);
static mut INDICES: [u32; 256] = [0; 256];
static mut SHARED: Aligned<WIDTH> = Aligned([0.0; WIDTH]);
static mut HIDDEN: [Aligned<WIDTH>; 2] = [Aligned([0.0; WIDTH]), Aligned([0.0; WIDTH])];

#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    unreachable()
}

/// Layer by layer: weights (inputs x outputs), then biases.
#[no_mangle]
pub extern "C" fn weights() -> *mut f32 {
    addr_of_mut!(WEIGHTS) as *mut f32
}

#[no_mangle]
pub extern "C" fn indices() -> *mut u32 {
    addr_of_mut!(INDICES) as *mut u32
}

/// Adds the listed input rows of the first layer to `out`.
unsafe fn add_features(count: usize, out: *mut f32) {
    let first = addr_of!(WEIGHTS) as *const f32;
    let indices = addr_of!(INDICES) as *const u32;
    for i in 0..count {
        let row = first.add(*indices.add(i) as usize * WIDTH);
        for j in (0..WIDTH).step_by(4) {
            let sum = f32x4_add(v128_load(out.add(j) as _), v128_load(row.add(j) as _));
            v128_store(out.add(j) as _, sum);
        }
    }
}

/// Starts a position with the features all its moves share.
#[no_mangle]
pub unsafe extern "C" fn start(count: usize) {
    let shared = addr_of_mut!(SHARED) as *mut f32;
    let bias = (addr_of!(WEIGHTS) as *const f32).add(FEATURES * WIDTH);
    core::ptr::copy_nonoverlapping(bias, shared, WIDTH);
    add_features(count, shared);
}

/// Hidden layer: relu(input) x weights + bias. Inputs that are off cost nothing.
unsafe fn layer(input: *const f32, weights: *const f32, out: *mut f32) {
    core::ptr::copy_nonoverlapping(weights.add(WIDTH * WIDTH), out, WIDTH);
    let mut rows = [weights; 4];
    let mut values = [f32x4_splat(0.0); 4];
    let mut pending = 0;
    for i in 0..WIDTH {
        let value = *input.add(i);
        if value > 0.0 {
            rows[pending] = weights.add(i * WIDTH);
            values[pending] = f32x4_splat(value);
            pending += 1;
            if pending == 4 {
                add_rows(&rows, &values, out);
                pending = 0;
            }
        }
    }
    for value in values.iter_mut().skip(pending) {
        *value = f32x4_splat(0.0);
    }
    if pending > 0 {
        add_rows(&rows, &values, out);
    }
}

#[inline(always)]
unsafe fn add_rows(rows: &[*const f32; 4], values: &[v128; 4], out: *mut f32) {
    for j in (0..WIDTH).step_by(4) {
        let term = |k: usize| f32x4_mul(values[k], v128_load(rows[k].add(j) as _));
        let sum = f32x4_add(f32x4_add(term(0), term(1)), f32x4_add(term(2), term(3)));
        v128_store(out.add(j) as _, f32x4_add(v128_load(out.add(j) as _), sum));
    }
}

/// Score of one move, given the features only it has.
#[no_mangle]
pub unsafe extern "C" fn score(count: usize) -> f32 {
    let hidden = addr_of_mut!(HIDDEN) as *mut f32;
    let (a, b) = (hidden, hidden.add(WIDTH));
    core::ptr::copy_nonoverlapping(addr_of!(SHARED) as *const f32, a, WIDTH);
    add_features(count, a);
    let mut weights = (addr_of!(WEIGHTS) as *const f32).add((FEATURES + 1) * WIDTH);
    layer(a, weights, b);
    weights = weights.add((WIDTH + 1) * WIDTH);
    layer(b, weights, a);
    weights = weights.add((WIDTH + 1) * WIDTH);
    let mut total = *weights.add(WIDTH);
    for i in 0..WIDTH {
        total += (*a.add(i)).max(0.0) * *weights.add(i);
    }
    total
}
