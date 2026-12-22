// Used only by esbuild's --inject flag. Inline the four game textures,
// excluding artwork used solely in the design notes.
import carpet from '../assets/carpet.jpg';
import concrete from '../assets/concrete.jpg';
import limestone from '../assets/limestone.jpg';
import oak from '../assets/oak.jpg';

export const LOCKDOWN_JPEG={carpet,concrete,limestone,oak};
