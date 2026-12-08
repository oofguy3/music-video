// One place that loads the native canvas (CommonJS) for ESM modules and worker threads.
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const napi = require('@napi-rs/canvas');

export const { createCanvas, GlobalFonts, Path2D, ImageData } = napi;

let fontsReady = false;
/** Register the fonts text is drawn with: system Inter if present, and the bundled display faces
 *  in video/fonts (Bangers for comic lettering, Anton for captions; both SIL OFL). Safe to call repeatedly. */
export function ensureFonts() {
  if (fontsReady) return;
  fontsReady = true;
  const tryReg = (path, name) => { try { GlobalFonts.registerFromPath(path, name); } catch { /* optional */ } };
  tryReg('/usr/share/fonts/opentype/inter/Inter-Light.otf', 'Inter Light');
  tryReg('/usr/share/fonts/opentype/inter/Inter-Regular.otf', 'Inter');
  tryReg('/usr/share/fonts/opentype/inter/InterDisplay-Light.otf', 'Inter Display Light');
  tryReg('/usr/share/fonts/opentype/inter/InterDisplay-Black.otf', 'Inter Display Black');
  const bundled = new URL('../fonts/', import.meta.url);
  tryReg(fileURLToPath(new URL('Bangers-Regular.ttf', bundled)), 'Bangers');
  tryReg(fileURLToPath(new URL('Anton-Regular.ttf', bundled)), 'Anton');
}
