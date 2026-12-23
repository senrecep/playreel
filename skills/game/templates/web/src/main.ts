import Phaser from 'phaser';
import { createHarness } from './harness.ts';
import { createInput } from './input.ts';
import { Sim } from './sim.ts';
import { TUNING as T } from './tuning.ts';

const sim = new Sim(Date.now());

class Play extends Phaser.Scene {
  private g!: Phaser.GameObjects.Graphics;
  private score!: Phaser.GameObjects.Text;
  private banner!: Phaser.GameObjects.Text;
  private harness = createHarness(sim, createInput(), () => this.audit());

  create(): void {
    this.g = this.add.graphics();
    const font = { fontFamily: 'system-ui, sans-serif', color: '#ffffff' };
    this.score = this.add.text(24, 20, '', { ...font, fontSize: '32px' });
    this.banner = this.add
      .text(T.width / 2, T.height / 2, '', { ...font, fontSize: '40px', align: 'center' })
      .setOrigin(0.5);
    this.harness.ready();
  }

  update(_time: number, delta: number): void {
    this.harness.tick(delta);
    const s = sim.state;
    for (const event of sim.events.splice(0)) this.feedback(event);

    this.g.clear();
    this.g.fillStyle(0x8892a6);
    for (const r of s.rocks) this.g.fillCircle(r.x, r.y, T.rockRadius);
    this.g.fillStyle(0xffd166);
    for (const c of s.coins) this.g.fillCircle(c.x, c.y, T.coinRadius);
    this.g.fillStyle(s.phase === 'lost' ? 0xef476f : 0x4cc9f0);
    this.g.fillCircle(s.player.x, s.player.y, T.playerRadius);

    this.score.setText(`${s.score} / ${T.winScore}`);
    this.banner.setText(
      { ready: 'Catch the gold, dodge the rocks\nSpace or tap to start', playing: '', won: 'You won\nSpace or tap', lost: 'Hit!\nSpace or tap' }[s.phase],
    );
  }

  private feedback(event: string): void {
    if (event === 'hit') this.cameras.main.shake(180, 0.012);
    if (event === 'coin') this.tweens.add({ targets: this.score, scale: { from: 1.3, to: 1 }, duration: 140 });
  }

  private audit(): string[] {
    const screen = new Phaser.Geom.Rectangle(0, 0, T.width, T.height);
    return [this.score, this.banner]
      .filter((t) => t.text && !Phaser.Geom.Rectangle.ContainsRect(screen, t.getBounds()))
      .map((t) => `Text outside the screen: ${t.text}`);
  }
}

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: T.width,
  height: T.height,
  backgroundColor: '#10131c',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [Play],
});
