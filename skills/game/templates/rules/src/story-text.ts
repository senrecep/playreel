import type { Story } from './story.ts';

export const STORY: Story = {
  start: 'gate',
  vars: { trust: 0, coin: 1 },
  nodes: {
    gate: {
      who: 'Guard', line: 'The bridge is closed tonight.',
      choices: [
        { text: 'Give him your coin', to: 'paid', if: { var: 'coin', op: '>=', value: 1 }, add: { coin: -1, trust: 2 } },
        { text: 'Ask why', to: 'why', add: { trust: 1 } },
        { text: 'Turn back', to: 'home' },
      ],
    },
    paid: { who: 'Guard', line: 'He looks at the coin for a long time.', next: 'why' },
    why: {
      who: 'Guard', line: 'Something walks on it after dark.',
      choices: [
        { text: 'Offer to go with him', to: 'together', if: { var: 'trust', op: '>=', value: 2 } },
        { text: 'Go alone', to: 'alone' },
      ],
    },
    together: { line: 'Two lamps cross the bridge.', end: 'together' },
    alone: { line: 'Your lamp goes out in the middle.', end: 'alone' },
    home: { line: 'You sleep badly.', end: 'home' },
  },
};
