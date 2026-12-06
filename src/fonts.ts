import { loadFont as loadInter } from '@remotion/google-fonts/Inter';
import { loadFont as loadJetBrainsMono } from '@remotion/google-fonts/JetBrainsMono';
import { loadFont as loadPlayfairDisplay } from '@remotion/google-fonts/PlayfairDisplay';

const inter = loadInter('normal', {
  weights: ['400', '500', '600', '700', '800'],
  subsets: ['latin'],
});

const playfair = loadPlayfairDisplay('normal', {
  weights: ['400', '500', '600', '700'],
  subsets: ['latin'],
});

const mono = loadJetBrainsMono('normal', {
  weights: ['400', '500', '600', '700'],
  subsets: ['latin'],
});

export const FONT_INTER = inter.fontFamily;
export const FONT_PLAYFAIR = playfair.fontFamily;
export const FONT_MONO = mono.fontFamily;

let fontsReadyPromise: Promise<void> | null = null;

export function waitForFonts(): Promise<void> {
  if (!fontsReadyPromise) {
    fontsReadyPromise = Promise.all([
      inter.waitUntilDone(),
      playfair.waitUntilDone(),
      mono.waitUntilDone(),
    ]).then(() => undefined);
  }
  return fontsReadyPromise;
}
