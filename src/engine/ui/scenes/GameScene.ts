import Phaser from 'phaser';
import { addIngredient, emptyDrink, selectContainer } from '../../core/drink';
import { evaluateDrink } from '../../core/evaluate';
import { gameEvents } from '../../core/events';
import { pourFinished, pourStep, rampFactor, releasePour, startPour, type PourState } from '../../core/pour';
import { targetBand } from '../../core/targets';
import type {
  ContainerDef, EvaluationResult, Id, IngredientDef, Interaction, PreparedDrink, RecipeDef, StationDef, ThemeDefinition,
} from '../../core/types';
import { getContext } from '../context';
import { mix, textStyle } from '../draw';
import { Particles, popText } from '../fx';
import { GAME_W, LAYOUT } from '../layout';
import { t } from '../text';
import { ContainerView } from '../views/ContainerView';
import { OrderBubble } from '../views/OrderBubble';
import { RoundButton } from '../views/RoundButton';
import { ShelfView } from '../views/ShelfView';
import { StationCard } from '../views/StationCard';

type HoldInteraction = Extract<Interaction, { kind: 'hold' }>;

interface ActivePour {
  card: StationCard;
  ingredient: IngredientDef;
  hold: HoldInteraction;
  state: PourState;
}

/** The bar: counter with the order on top, work spot, stations and container shelf below. */
export class GameScene extends Phaser.Scene {
  private theme!: ThemeDefinition;
  private ingredients = new Map<Id, IngredientDef>();
  private containers = new Map<Id, ContainerDef>();
  private drink: PreparedDrink = emptyDrink();
  private cup: ContainerView | null = null;
  private pour: ActivePour | null = null;
  private stream!: Phaser.GameObjects.Graphics;
  private particles!: Particles;
  private shelf!: ShelfView;
  private serveBtn!: RoundButton;
  private trashBtn!: RoundButton;
  private hintText!: Phaser.GameObjects.Text;
  private bubble!: OrderBubble;
  private overflowAnnounced = false;
  // M2 practice: cycle through the recipe pool (replaced by the shift in M3).
  private practiceIndex = 0;

  constructor() {
    super('Game');
  }

  create(): void {
    this.theme = getContext(this).theme;
    this.ingredients = new Map(this.theme.ingredients.map((i) => [i.id, i]));
    this.containers = new Map(this.theme.containers.map((c) => [c.id, c]));
    this.drink = emptyDrink();
    this.cup = null;
    this.pour = null;
    this.overflowAnnounced = false;

    this.drawBackground();
    this.createWorkArea();
    this.createStations();
    this.bubble = new OrderBubble(this, LAYOUT.bubbleX, LAYOUT.bubbleY, this.theme);
    this.particles = new Particles(this);

    // Release anywhere stops the pour, even outside the station or the canvas.
    this.input.on('pointerup', () => this.stopPour());
    this.input.on('gameout', () => this.stopPour());
    this.game.events.on('blur', this.stopPour, this);
    this.events.once('shutdown', () => this.game.events.off('blur', this.stopPour, this));

    this.nextPracticeOrder();
  }

  // ---------------------------------------------------------------- layout

  private drawBackground(): void {
    const p = this.theme.palette;
    const g = this.add.graphics();
    // Wall with stripes.
    g.fillStyle(p.wall, 1).fillRect(0, 0, GAME_W, LAYOUT.counterTopY);
    g.fillStyle(p.wallStripe, 1);
    for (let x = 0; x < GAME_W; x += 120) g.fillRect(x, LAYOUT.hudH, 60, LAYOUT.counterTopY - LAYOUT.hudH);
    // HUD strip.
    g.fillStyle(p.counter, 1).fillRect(0, 0, GAME_W, LAYOUT.hudH);
    g.fillStyle(p.text, 1).fillRect(0, LAYOUT.hudH - 6, GAME_W, 6);
    if (this.theme.backdropArt) {
      this.add.image(GAME_W / 2, LAYOUT.hudH + 20, this.theme.backdropArt).setOrigin(0.5, 0).setDisplaySize(GAME_W, 560);
    }
    // Work surface (barista side) and the stations area.
    const work = mix(p.counterTop, p.wall, 0.55);
    g.fillStyle(work, 1).fillRect(0, LAYOUT.workTop, GAME_W, LAYOUT.stationsTop - LAYOUT.workTop);
    g.fillStyle(mix(work, p.text, 0.06), 1);
    for (let y = LAYOUT.workTop + 90; y < LAYOUT.stationsTop; y += 110) g.fillRect(0, y, GAME_W, 4);
    g.fillStyle(p.floor, 1).fillRect(0, LAYOUT.stationsTop, GAME_W, 1920 - LAYOUT.stationsTop);
    g.fillStyle(mix(p.floor, 0x000000, 0.15), 1);
    for (let y = LAYOUT.stationsTop + 70; y < 1920; y += 140) g.fillRect(0, y, GAME_W, 5);
    g.fillStyle(p.text, 1).fillRect(0, LAYOUT.stationsTop - 6, GAME_W, 8);

    // The counter is drawn above the customer (depth) so the legs stay hidden.
    const counter = this.add.graphics().setDepth(5);
    counter.fillStyle(p.counter, 1).fillRect(0, LAYOUT.counterTopY, GAME_W, LAYOUT.workTop - LAYOUT.counterTopY);
    counter.fillStyle(p.counterTop, 1).fillRect(0, LAYOUT.counterTopY, GAME_W, LAYOUT.counterFrontY - LAYOUT.counterTopY);
    counter.fillStyle(p.text, 1).fillRect(0, LAYOUT.counterTopY - 4, GAME_W, 6).fillRect(0, LAYOUT.workTop - 6, GAME_W, 6);
    counter.fillStyle(mix(p.counter, 0x000000, 0.18), 1);
    for (let x = 60; x < GAME_W; x += 180) counter.fillRect(x, LAYOUT.counterFrontY + 8, 6, LAYOUT.workTop - LAYOUT.counterFrontY - 18);
  }

  private createWorkArea(): void {
    const p = this.theme.palette;
    this.stream = this.add.graphics().setDepth(20);
    this.trashBtn = new RoundButton(this, 140, LAYOUT.actionY, 78, p.panelDark, 'trash', t('ui.trash'), p, () => this.trash());
    this.serveBtn = new RoundButton(this, 940, LAYOUT.actionY, 92, p.good, 'serve', t('ui.serve'), p, () => this.serve());
    this.hintText = this.add
      .text(GAME_W / 2, LAYOUT.workTop + 60, '', textStyle(40, p.textLight, { fontStyle: 'bold', stroke: '#3b2a22', strokeThickness: 8 }))
      .setOrigin(0.5)
      .setDepth(40)
      .setAlpha(0);
  }

  private createStations(): void {
    const p = this.theme.palette;
    const pourStations = this.theme.stations.filter((s) => s.interaction.kind !== 'select');
    const gap = 24;
    const w = Math.min(320, (GAME_W - gap * (pourStations.length + 1)) / pourStations.length);
    const total = pourStations.length * w + (pourStations.length - 1) * gap;
    pourStations.forEach((st, i) => {
      const x = (GAME_W - total) / 2 + w / 2 + i * (w + gap);
      new StationCard(this, x, LAYOUT.stationRowY, Math.round(w), LAYOUT.stationH, st, p, (card) => this.onStationDown(card));
    });
    const shelfStation = this.theme.stations.find((s) => s.interaction.kind === 'select');
    if (shelfStation && shelfStation.interaction.kind === 'select') {
      const options = shelfStation.interaction.options.map((id) => this.containers.get(id)!).filter(Boolean);
      this.shelf = new ShelfView(this, LAYOUT.shelfRowY, GAME_W, LAYOUT.shelfH, options, p, (id) => this.onSelectContainer(id, shelfStation));
    }
  }

  // ---------------------------------------------------------------- orders (practice in M2)

  protected currentRecipe(): RecipeDef | null {
    const pool = this.theme.shift.recipePool;
    const id = pool[this.practiceIndex % pool.length];
    return this.theme.recipes.find((r) => r.id === id) ?? null;
  }

  private nextPracticeOrder(): void {
    const recipe = this.currentRecipe();
    if (!recipe) return;
    this.bubble.setOrder(recipe);
    this.bubble.show();
  }

  // ---------------------------------------------------------------- interactions

  private onSelectContainer(id: Id, station: StationDef): void {
    if (this.drink.segments.length > 0 || this.drink.overflowed) {
      this.hint('ui.emptyFirst');
      this.shelf.shake(id);
      this.trashBtn.shake();
      return;
    }
    if (this.drink.container === id) return;
    selectContainer(this.drink, id);
    this.cup?.destroy();
    const def = this.containers.get(id)!;
    this.cup = new ContainerView(this, LAYOUT.workCentreX, LAYOUT.cupBottomY, def, this.ingredients, this.theme.palette).setDepth(10);
    this.cup.setScale(0.6).setAlpha(0);
    this.tweens.add({ targets: this.cup, scale: 1, alpha: 1, duration: 220, ease: 'Back.easeOut' });
    this.shelf.setSelected(id);
    this.shelf.pop(id);
    this.refreshCup();
    gameEvents.emit('container:select', { container: id });
    if (station.sound) gameEvents.emit('ui:click', {});
  }

  private onStationDown(card: StationCard): void {
    const it = card.station.interaction;
    if (it.kind === 'select') return;
    const ingredient = this.ingredients.get(it.ingredient);
    if (!ingredient) return;
    if (!this.drink.container || !this.cup) {
      this.hint('ui.pickCup');
      card.punch();
      return;
    }
    if (it.kind === 'tap') {
      const cap = this.containers.get(this.drink.container)!.capacity;
      const volume = it.amountPerTap * (ingredient.volumePerUnit ?? 0);
      const spilled = addIngredient(this.drink, ingredient.id, it.amountPerTap, volume, cap);
      if (spilled > 0) this.onSpill(spilled, ingredient);
      card.punch();
      const top = this.cup.surfacePoint(this.drink.level);
      this.particles.sprinkle(top.x, LAYOUT.spoutY + 40, top.y, this.cup.artWidth * 0.35, 26, ingredient.color);
      gameEvents.emit('tap', { station: card.station.id, ingredient: ingredient.id, sound: card.station.sound });
      this.time.delayedCall(260, () => this.refreshCup());
      return;
    }
    if (this.pour && !this.pour.state.released) return; // another station is already pouring
    if (this.pour) this.flushDrip(this.pour);
    this.pour = { card, ingredient, hold: it, state: startPour() };
    card.setPouring(true);
    gameEvents.emit('pour:start', { station: card.station.id, ingredient: ingredient.id, sound: card.station.sound });
  }

  /** Lets the last drops of a released pour fall at once (a new pour is starting). */
  private flushDrip(pour: ActivePour): void {
    if (pour.state.dripLeft > 0 && this.drink.container) {
      const cap = this.containers.get(this.drink.container)!.capacity;
      const spilled = addIngredient(this.drink, pour.ingredient.id, pour.state.dripLeft, pour.state.dripLeft, cap);
      if (spilled > 0) this.onSpill(spilled, pour.ingredient);
    }
    pour.state.dripLeft = 0;
    this.pour = null;
  }

  private stopPour(): void {
    const pour = this.pour;
    if (!pour || pour.state.released) return;
    releasePour(pour.state, pour.hold.dripMl);
    pour.card.setPouring(false);
    gameEvents.emit('pour:stop', { station: pour.card.station.id, ingredient: pour.ingredient.id, sound: pour.card.station.sound });
  }

  private onSpill(ml: number, ingredient: IngredientDef): void {
    if (!this.cup) return;
    this.cup.addSpill(ml, ingredient.color);
    if (this.overflowAnnounced) return;
    this.overflowAnnounced = true;
    const rimX = this.cup.x;
    const rimY = this.cup.rimY;
    this.particles.burst(rimX - this.cup.artWidth * 0.3, rimY, 18, ingredient.color, 650);
    this.particles.burst(rimX + this.cup.artWidth * 0.3, rimY, 18, ingredient.color, 650);
    popText(this, rimX, rimY - 70, t('fx.overflow'), 110, this.theme.palette.textLight, { angle: -8, hold: 900, rise: 60 });
    this.cameras.main.shake(260, 0.006);
    this.tweens.add({ targets: this.cup, angle: { from: -7, to: 7 }, duration: 70, yoyo: true, repeat: 4, onComplete: () => this.cup?.setAngle(0) });
    gameEvents.emit('drink:overflow', { container: this.drink.container ?? '', ingredient: ingredient.id });
    this.onOverflowReaction();
  }

  /** Hook for the customer's shocked face (M3). */
  protected onOverflowReaction(): void {}

  private trash(): void {
    if (!this.drink.container && this.drink.segments.length === 0) return;
    this.stopPour();
    this.pour = null;
    this.stream.clear();
    const container = this.drink.container;
    const cup = this.cup;
    this.cup = null;
    if (cup) {
      this.tweens.add({
        targets: cup,
        x: this.trashBtn.x,
        y: this.trashBtn.y + 40,
        scale: 0.15,
        angle: -100,
        duration: 320,
        ease: 'Quad.easeIn',
        onComplete: () => cup.destroy(),
      });
    }
    this.trashBtn.press();
    this.resetDrink();
    gameEvents.emit('drink:trash', { container });
  }

  private serve(): void {
    if (!this.drink.container || !this.cup) {
      this.hint('ui.nothingToServe');
      this.serveBtn.shake();
      return;
    }
    const recipe = this.currentRecipe();
    if (!recipe) return;
    this.stopPour();
    this.pour = null;
    this.stream.clear();
    const evaluation = evaluateDrink(recipe, this.drink, { acceptableFactor: this.theme.scoring.acceptableFactor });
    this.showResult(evaluation);
    this.cup.redraw(this.drink, null, false);
    const cup = this.cup;
    this.cup = null;
    this.tweens.add({
      targets: cup,
      y: LAYOUT.counterTopY + 20,
      x: LAYOUT.customerX + 150,
      scale: 0.55,
      duration: 380,
      ease: 'Quad.easeOut',
      onComplete: () => this.tweens.add({ targets: cup, alpha: 0, duration: 400, delay: 500, onComplete: () => cup.destroy() }),
    });
    this.resetDrink();
    this.bubble.hide();
    this.practiceIndex++;
    this.time.delayedCall(900, () => this.nextPracticeOrder());
  }

  private showResult(e: EvaluationResult): void {
    const p = this.theme.palette;
    const color = e.outcome === 'perfect' ? p.good : e.outcome === 'acceptable' ? 0xf2c14e : p.bad;
    popText(this, GAME_W / 2, LAYOUT.workTop + 150, t(`result.${e.outcome}`), 96, color, { hold: 900 });
    if (e.reasons.length) {
      popText(this, GAME_W / 2, LAYOUT.workTop + 250, t(`reason.${e.reasons[0]}`), 44, p.textLight, { hold: 1000, rise: 40 });
    }
  }

  private resetDrink(): void {
    this.drink = emptyDrink();
    this.overflowAnnounced = false;
    this.shelf.setSelected(null);
  }

  private hint(key: string): void {
    this.tweens.killTweensOf(this.hintText);
    this.hintText.setText(t(key)).setAlpha(1).setScale(0.8);
    this.tweens.add({ targets: this.hintText, scale: 1, duration: 160, ease: 'Back.easeOut' });
    this.tweens.add({ targets: this.hintText, alpha: 0, delay: 1300, duration: 400 });
  }

  // ---------------------------------------------------------------- frame

  private refreshCup(dtMs = 0): void {
    if (!this.cup) return;
    const recipe = this.currentRecipe();
    const pouring = this.pour && !pourFinished(this.pour.state) ? this.pour.ingredient.id : null;
    const band = recipe
      ? targetBand(recipe, this.drink, pouring, (id) => this.isLevelIngredient(id), this.theme.scoring.acceptableFactor)
      : null;
    this.cup.redraw(this.drink, band, !!pouring, dtMs);
  }

  private isLevelIngredient(id: Id): boolean {
    const ing = this.ingredients.get(id);
    return !!ing && (ing.unit === 'ml' || (ing.volumePerUnit ?? 0) > 0);
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(delta, 50);
    this.particles.update(dt);
    this.stream.clear();
    const pour = this.pour;
    if (pour && this.cup && this.drink.container) {
      const ml = pourStep(pour.state, dt, pour.hold.flowRate, pour.hold.rampMs, pour.hold.dripMl);
      if (ml > 0) {
        const cap = this.containers.get(this.drink.container)!.capacity;
        const spilled = addIngredient(this.drink, pour.ingredient.id, ml, ml, cap);
        if (spilled > 0) this.onSpill(spilled, pour.ingredient);
        this.drawStream(pour, ml > 0);
      }
      if (pourFinished(pour.state)) this.pour = null;
    } else if (pour && pourFinished(pour.state)) {
      this.pour = null;
    }
    pour?.card.tick(dt);
    this.refreshCup(dt);
  }

  private drawStream(pour: ActivePour, flowing: boolean): void {
    if (!this.cup || !flowing) return;
    const surface = this.cup.surfacePoint(this.drink.level);
    const endY = this.drink.overflowed ? this.cup.rimY : surface.y;
    const strength = pour.state.released ? 0.25 : Math.max(0.3, rampFactor(pour.state.heldMs, pour.hold.rampMs));
    const w = 6 + 16 * strength;
    const g = this.stream;
    // Spout.
    g.fillStyle(this.theme.palette.text, 1).fillRoundedRect(surface.x - 34, LAYOUT.spoutY - 30, 68, 34, 10);
    g.fillStyle(mix(this.theme.palette.text, 0xffffff, 0.25), 1).fillRoundedRect(surface.x - 18, LAYOUT.spoutY - 2, 36, 16, 6);
    // Stream with a slight wiggle.
    const wiggle = Math.sin(this.time.now / 40) * 1.5;
    g.fillStyle(pour.ingredient.color, 1).fillRoundedRect(surface.x - w / 2 + wiggle, LAYOUT.spoutY + 10, w, endY - LAYOUT.spoutY - 6, w / 2);
    // Splash ring where it lands.
    g.fillStyle(mix(pour.ingredient.color, 0xffffff, 0.4), 0.8).fillEllipse(surface.x, endY, w * 2.6, w * 0.8);
  }
}
