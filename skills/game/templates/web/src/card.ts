// Tells the player when the graphics card refuses a part of the picture, and offers WebGL 2. Only for WebGPURenderer, behind its `await renderer.init()`:
//   watchCard(renderer);
// The view has to read the switch: new THREE.WebGPURenderer({ forceWebGL: new URLSearchParams(location.search).get('off')?.split(',').includes('webgpu') })
import { createNotice } from './update.ts';

/** As `onError` of three.js gives it. Without a listener it goes to the console alone: the thing is left out of the picture and the game goes on. */
interface Refusal { api: string; type: string; message?: string }

/** What was refused on this device, each once, for the feedback of the player and for tests. */
export const refused: string[] = [];

// The words stand here and not in text.ts, because most games never load this file. For another language hand over your own.
export function watchCard(renderer: { onError: (info: any) => void }, say = { text: 'This graphics card cannot draw a part of the game.', now: 'Draw it another way', later: 'Go on' }): void {
  const own = renderer.onError;
  renderer.onError = (info: Refusal) => {
    own.call(renderer, info);
    const line = `${info.type}: ${info.message ?? ''}`.slice(0, 300), first = !refused.length;
    if (!refused.includes(line) && refused.length < 20) refused.push(line); // the same one comes with every picture
    if (!first) return;
    createNotice('card').show(say.text, [say.now, () => {
      // The round is saved when the page goes. What was switched off stays off.
      const there = new URL(location.href), off = there.searchParams.get('off');
      there.searchParams.set('off', off ? `${off},webgpu` : 'webgpu');
      location.assign(there);
    }], [say.later]);
  };
}
