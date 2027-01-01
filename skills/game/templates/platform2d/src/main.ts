import Phaser from 'phaser';
import { createHarness, hidden } from './harness.ts';
import { createInput } from './input.ts';
import { LEVEL, TILE } from './level.ts';
import { use } from './settings.ts';
import { all, between, Sim, WORLD, type GameEvent } from './sim.ts';
import { playEvent, playMusic } from './sound.ts';
import { TEXT } from './text.ts';
import { TUNING as T } from './tuning.ts';

const sim = new Sim(Date.now());

class Play extends Phaser.Scene {
  private g!: Phaser.GameObjects.Graphics;
  private hills!: Phaser.GameObjects.Graphics;
  private hud!: Phaser.GameObjects.Container;
  private words!: Phaser.GameObjects.Text[]; // the score, the banner
  private shake = true;
  private squash = 0; // Above 0 he is flat from landing, below 0 long from jumping off. Only the picture knows.
  private harness = createHarness(sim, createInput(), () => this.audit(), between);

  create(): void {
    this.hills = this.add.graphics();
    for (let i = 0; i < 24; i++) this.hills.fillStyle(i % 2 ? 0x1c2436 : 0x202a40).fillCircle(i * 170 - 200, T.height + 60, 200 + ((i * 53) % 90));
    const ground = this.add.graphics(); // What never changes is drawn once.
    LEVEL.forEach((row, y) => [...row].forEach((c, x) => {
      const [left, up, low] = [x * TILE, y * TILE, (y + 1) * TILE];
      if (c === '#') ground.fillStyle(0x4a5670).fillRect(left, up, TILE, TILE);
      if (c === '#' && LEVEL[y - 1]?.[x] !== '#') ground.fillStyle(0x9fd356).fillRect(left, up, TILE, 7); // A light edge says: here one can stand.
      if (c === '^') for (let at = left; at < left + TILE; at += 16) ground.fillStyle(0xef476f).fillTriangle(at, low, at + 16, low, at + 8, low - T.spikes);
      if (c === 'E') ground.fillStyle(0xffffff).fillRect(left + 6, up - 18, TILE - 12, TILE + 18);
    }));
    this.g = this.add.graphics();
    const font = { fontFamily: 'system-ui, sans-serif', color: '#ffffff', align: 'center' };
    this.words = [this.add.text(24 - T.width / 2, 20 - T.height / 2, '', { ...font, fontSize: '28px' }), this.add.text(0, -60, '', { ...font, fontSize: '40px' }).setOrigin(0.5)];
    this.hud = this.add.container(0, 0, this.words);
    use('quality', (quality) => {
      const sharp = { low: 1, medium: 1.5, high: 2 }[quality];
      this.scale.setGameSize(T.width * sharp, T.height * sharp);
      this.cameras.main.setZoom(sharp);
      for (const text of this.words) text.setResolution(sharp);
    });
    use('shake', (on) => { this.shake = on; });
    this.warm();
  }
  /** As in the web template: one text, then two, behind the loading screen, so that no shader is made during play. */
  private warm(shown = 1): void {
    this.words.forEach((text, i) => text.setVisible(i < shown));
    this.game.events.once(Phaser.Core.Events.POST_RENDER, () => { if (shown < this.words.length) this.warm(shown + 1); else this.harness.ready(); });
  }

  update(_time: number, delta: number): void {
    this.harness.tick(delta);
    playMusic(this.harness.clock);
    const s = this.harness.shown, { player: p } = s, g = this.g.clear();
    for (const event of sim.events.splice(0)) this.feedback(event);
    const x = Phaser.Math.Clamp(s.eye.at[0], T.width / 2, WORLD.width - T.width / 2), y = Math.min(s.eye.at[1] - 60, WORLD.height - T.height / 2);
    this.cameras.main.centerOn(x, y);
    this.hud.setPosition(x, y);
    this.hills.setPosition(x * 0.6, y - T.height / 2); // Far things go along with the picture, so they seem to pass slowly.

    for (const c of s.coins) g.fillStyle(0xffd166).fillCircle(c.x, c.y - TILE / 2 + Math.sin(this.harness.clock * 3 + c.x) * 3, 11);
    for (const f of all('F')) g.fillStyle(s.home.x >= f.x ? 0x9fd356 : 0x6b7690).fillRect(f.x - 2, f.y - 66, 4, 66).fillTriangle(f.x, f.y - 66, f.x + 34, f.y - 54, f.x, f.y - 42);
    this.squash *= Math.exp(-delta / 70);
    const tall = T.tall * (1 - this.squash * 0.3), wide = T.half * 2 * (1 + this.squash * 0.3);
    g.fillStyle(s.phase === 'lost' ? 0xef476f : 0x4cc9f0).fillRoundedRect(p.x - wide / 2, p.y - tall, wide, tall, 8);
    for (const eye of [-5, 5]) g.fillStyle(0x10131c).fillCircle(p.x + eye + Math.sign(p.vx) * 5, p.y - tall + 13, 3);
    this.words[0].setText(TEXT.score(s.score, s.lives));
    this.words[1].setText(TEXT.banner[s.phase]);
  }

  private feedback(event: GameEvent): void {
    playEvent(event);
    if (event === 'jump' || event === 'land') this.squash = event === 'land' ? 1 : -1;
    if (event === 'hit' && this.shake) this.cameras.main.shake(180, 0.008);
  }
  private audit(): string[] {
    const { x, y } = this.hud, { player: p } = sim.state, screen = new Phaser.Geom.Rectangle(x - T.width / 2, y - T.height / 2, T.width, T.height), box = this.game.canvas.getBoundingClientRect();
    return [...hidden(box.x + ((p.x - screen.x) / T.width) * box.width, box.y + ((p.y - T.tall / 2 - screen.y) / T.height) * box.height),
      ...this.words.filter((t) => t.text && !Phaser.Geom.Rectangle.ContainsRect(screen, t.getBounds())).map((t) => `Text outside the screen: ${t.text}`)];
  }
}

new Phaser.Game({
  type: Phaser.AUTO, parent: 'game', width: T.width, height: T.height, backgroundColor: '#151b2b', scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH }, scene: [Play],
});
