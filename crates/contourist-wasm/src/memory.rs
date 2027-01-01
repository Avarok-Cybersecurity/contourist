//! The buffers the two sides share. JavaScript asks for one by size, writes its input at the
//! address it gets, and reads the output at the address and length the call left here. The module
//! has one thread and no call is made inside another, so nothing is ever borrowed twice.

use std::cell::RefCell;

#[derive(Default)]
pub struct Buffers {
    /// Inputs: a run of bytes, a second one, and a histogram's counts.
    pub bytes: Vec<u8>,
    pub more: Vec<u8>,
    pub counts: Vec<f64>,
    /// Outputs: bytes or numbers, and the size of an image.
    pub out: Vec<u8>,
    pub numbers: Vec<f64>,
    pub width: u32,
    pub height: u32,
}

thread_local! {
    static BUFFERS: RefCell<Buffers> = RefCell::default();
}

pub fn with<R>(f: impl FnOnce(&mut Buffers) -> R) -> R {
    BUFFERS.with(|b| f(&mut b.borrow_mut()))
}

/// Makes `buffer` hold `len` values and returns its address for JavaScript to write at.
pub fn reserve<T: Copy + Default>(buffer: &mut Vec<T>, len: usize) -> usize {
    *buffer = vec![T::default(); len];
    buffer.as_mut_ptr().expose_provenance()
}
