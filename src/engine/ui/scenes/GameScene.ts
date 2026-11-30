import Phaser from 'phaser';
import { dailySeed, dayNumber, romeDateKey } from '../../core/daily';
import { addIngredient, emptyDrink, selectContainer } from '../../core/drink';
import { gameEvents } from '../../core/events';
import { pourFinished, pourStep, rampFactor, releasePour, startPour, type PourState } from '../../core/pour';
import { mulberry32, randomSeed } from '../../core/rng';
import { generateShiftPlan, ShiftController } from '../../core/shift';
import { buildSummary } from '../../core/summary';
import { targetBand } from '../../core/targets';
import type {
  ContainerDef, CustomerOrder, EvaluationResult, GameMode, Id, IngredientDef, Interaction, OrderRecord, PreparedDrink,
  RecipeDef, ThemeDefinition,
} from '../../core/types';
import { getContext } from '../context';
import type { GameStartData, ReceiptStartData } from '../sceneData';
import { mix, textStyle } from '../draw';
import { Particles, popText } from '../fx';
import { GAME_W, LAYOUT } from '../layout';
import { formatMoney, t } from '../text';
import { ContainerView } from '../views/ContainerView';
import { CustomerView } from '../views/CustomerView';
import { Hud } from '../views/Hud';
import { BUBBLE_H, OrderBubble } from '../views/OrderBubble';
import { PatienceBar } from '../views/PatienceBar';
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

const ARRIVE_WALK_MS = 600;

/** The bar: counter with the customer on top, work spot, stations and container shelf below. */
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
  private patience!: PatienceBar;
  private customerName!: Phaser.GameObjects.Text;
  private hud!: Hud;
  private customer: CustomerView | null = null;
  private overflowAnnounced = false;
  private steamMs = 0;

  private mode: GameMode = 'free';
  private dateKey = '';
  private seed = 0;
  private dayNumber = 0;
  private shift!: ShiftController;
  private tipsCents = 0;
  private ended = false;

  constructor() {
    super('Game');
  }

  /** Started by MenuScene with GameStartData; with no data it is a free shift with a random seed. */
  init(data: Partial<GameStartData> = {}): void {
    const theme = getContext(this).theme;
    this.mode = data.mode ?? 'free';
    this.dateKey = data.dateKey ?? romeDateKey();
    this.seed = data.seed ?? (this.mode === 'daily' ? dailySeed(theme.id, theme.version, this.dateKey) : randomSeed());
    this.dayNumber = data.dayNumber ?? (this.mode === 'daily' ? dayNumber(this.dateKey, theme.dailyEpoch) : 0);
  }

  create(): void {
    this.theme = getContext(this).theme;
    this.ingredients = new Map(this.theme.ingredients.map((i) => [i.id, i]));
    this.containers = new Map(this.theme.containers.map((c) => [c.id, c]));
    this.drink = emptyDrink();
    this.cup = null;
    this.pour = null;
    this.customer = null;
    this.overflowAnnounced = false;
    this.tipsCents = 0;
    this.ended = false;

    this.drawBackground();
    this.createWorkArea();
    this.createStations();
    this.createCounterUi();
    this.particles = new Particles(this);
    this.cameras.main.fadeIn(250, 0x3b, 0x2a, 0x22);

    // Release anywhere stops the pour, even outside the station or the canvas.
    this.input.on('pointerup', () => this.stopPour());
    this.input.on('gameout', () => this.stopPour());
    this.game.events.on('blur', this.stopPour, this);
    this.game.events.on('hidden', this.pause, this); // phone call, app switch: pause the shift
    this.events.once('shutdown', () => {
      this.game.events.off('blur', this.stopPour, this);
      this.game.events.off('hidden', this.pause, this);
    });

    this.startShift();
  }

  /** Stops time (patience included) and shows the pause overlay. */
  private pause(): void {
    if (this.ended || !this.scene.isActive()) return;
    this.stopPour();
    if (this.pour) this.flushDrip(this.pour);
    this.stream.clear();
    this.scene.pause();
    this.scene.launch('Pause', { mode: this.mode });
  }

  // ---------------------------------------------------------------- shift

  private startShift(): void {
    const plan = generateShiftPlan(this.theme, mulberry32(this.seed));
    this.shift = new ShiftController(this.theme, plan, {
      onArrive: (o) => this.onCustomerArrive(o),
      onOrder: (o) => this.onCustomerOrder(o),
      onServed: (o, r, e) => this.onServed(o, r, e),
      onTimeout: (o, r) => this.onTimeout(o, r),
      onLeft: (o) => this.onCustomerLeft(o),
      onEnd: (records) => this.onShiftEnd(records),
    });
    this.hud.setCustomer(1, plan.length);
    this.hud.setTips(0);
    popText(this, GAME_W / 2, 480, t('ui.open'), 84, this.theme.palette.textLight, { hold: 900 });
    gameEvents.emit('shift:start', { mode: this.mode, dateKey: this.dateKey, plan });
  }

  private onCustomerArrive(order: CustomerOrder): void {
    const type = this.theme.customers.find((c) => c.id === order.customerType)!;
    this.customer?.destroy();
    this.customer = new CustomerView(this, -260, LAYOUT.customerY, this.theme.customerArt, type).setDepth(2);
    this.customer.walkIn(LAYOUT.customerX, ARRIVE_WALK_MS);
    this.hud.setCustomer(order.index + 1, this.shift.plan.length);
    this.customerName.setText(t(type.nameKey));
    gameEvents.emit('customer:arrive', { order });
  }

  private onCustomerOrder(order: CustomerOrder): void {
    const recipe = this.theme.recipes.find((r) => r.id === order.recipe)!;
    this.bubble.setOrder(recipe);
    this.bubble.show();
    this.patience.setVisible(true);
    this.customerName.setVisible(true);
    if (order.index === this.shift.plan.length - 1) this.hint('ui.lastCustomer');
    gameEvents.emit('customer:order', { order });
  }

  private onServed(order: CustomerOrder, record: OrderRecord, evaluation: EvaluationResult): void {
    this.hideOrder();
    this.showResult(evaluation);
    this.customer?.react(record.reaction);
    this.customer?.walkOut(GAME_W + 260, 650, 700);
    gameEvents.emit('drink:served', { order, record, evaluation });
    gameEvents.emit('customer:reaction', { order, reaction: record.reaction, timeout: false });
    if (record.tipCents > 0) this.giveTip(record.tipCents);
    gameEvents.emit('shift:progress', { mode: this.mode, dateKey: this.dateKey, records: [...this.shift.records] });
  }

  private onTimeout(order: CustomerOrder, record: OrderRecord): void {
    this.hideOrder();
    this.customer?.react('angry');
    this.customer?.walkOut(-260, 650, 500);
    popText(this, LAYOUT.customerX, 420, t('result.timeout'), 64, this.theme.palette.bad, { hold: 900 });
    gameEvents.emit('customer:reaction', { order, reaction: record.reaction, timeout: true });
    gameEvents.emit('shift:progress', { mode: this.mode, dateKey: this.dateKey, records: [...this.shift.records] });
  }

  private onCustomerLeft(order: CustomerOrder): void {
    this.customer?.destroy();
    this.customer = null;
    gameEvents.emit('customer:leave', { order });
  }

  private onShiftEnd(records: OrderRecord[]): void {
    if (this.ended) return;
    this.ended = true;
    const summary = buildSummary(this.theme, this.mode, this.dateKey, this.dayNumber, records, true);
    gameEvents.emit('shift:end', { summary });
    this.stopPour();
    this.time.delayedCall(500, () => this.cameras.main.fadeOut(350, 0x3b, 0x2a, 0x22));
    this.time.delayedCall(900, () => this.scene.start('Receipt', { summary } satisfies ReceiptStartData));
  }

  private giveTip(cents: number): void {
    this.tipsCents += cents;
    const total = this.tipsCents;
    const from = { x: LAYOUT.customerX + 60, y: 470 };
    const to = this.hud.tipsAnchor;
    popText(this, from.x, from.y, `+${formatMoney(cents)}`, 54, 0xf2c14e, { hold: 500, rise: 30 });
    const coin = this.add.graphics().setDepth(55);
    coin.fillStyle(this.theme.palette.text, 1).fillCircle(0, 0, 22);
    coin.fillStyle(0xf2c14e, 1).fillCircle(0, 0, 17);
    coin.setPosition(from.x, from.y);
    this.tweens.add({
      targets: coin,
      x: to.x,
      y: to.y,
      duration: 650,
      delay: 250,
      ease: 'Cubic.easeIn',
      onComplete: () => {
        coin.destroy();
        this.hud.setTips(total, true);
        gameEvents.emit('tip', { cents, totalCents: total });
      },
    });
  }

  private hideOrder(): void {
    this.bubble.hide();
    this.patience.setVisible(false);
    this.customerName.setVisible(false);
  }

  /** The recipe the band is drawn for: only while a customer is waiting for it. */
  private currentRecipe(): RecipeDef | null {
    return this.shift?.canServe ? this.shift.currentRecipe : null;
  }

  // ---------------------------------------------------------------- layout

  private drawBackground(): void {
    const p = this.theme.palette;
    const g = this.add.graphics();
    // Wall with stripes.
    g.fillStyle(p.wall, 1).fillRect(0, 0, GAME_W, LAYOUT.counterTopY);
    g.fillStyle(p.wallStripe, 1);
    for (let x = 0; x < GAME_W; x += 120) g.fillRect(x, LAYOUT.hudH, 60, LAYOUT.counterTopY - LAYOUT.hudH);
    if (this.theme.backdropArt) {
      this.add.image(GAME_W / 2, LAYOUT.hudH + 20, this.theme.backdropArt).setOrigin(0.5, 0).setDisplaySize(GAME_W, 560);
    }
    // HUD strip.
    const hud = this.add.graphics().setDepth(29);
    hud.fillStyle(p.counter, 1).fillRect(0, 0, GAME_W, LAYOUT.hudH);
    hud.fillStyle(p.text, 1).fillRect(0, LAYOUT.hudH - 6, GAME_W, 6);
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

  private createCounterUi(): void {
    const p = this.theme.palette;
    this.hud = new Hud(this, GAME_W, LAYOUT.hudH, p, () => this.pause());
    this.bubble = new OrderBubble(this, LAYOUT.bubbleX, LAYOUT.bubbleY, this.theme).setDepth(8);
    const barY = LAYOUT.bubbleY + BUBBLE_H / 2 + 50;
    this.patience = new PatienceBar(this, LAYOUT.bubbleX, barY, 440, p).setDepth(8).setVisible(false);
    this.customerName = this.add
      .text(LAYOUT.bubbleX, barY + 50, '', textStyle(32, p.text, { fontStyle: 'bold' }))
      .setOrigin(0.5)
      .setDepth(8)
      .setVisible(false);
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
      this.shelf = new ShelfView(this, LAYOUT.shelfRowY, GAME_W, LAYOUT.shelfH, options, p, (id) => this.onSelectContainer(id));
    }
  }

  // ---------------------------------------------------------------- interactions

  private onSelectContainer(id: Id): void {
    if (this.ended) return;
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
  }

  private onStationDown(card: StationCard): void {
    if (this.ended) return;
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
      return;
    }
    if (this.pour && !this.pour.state.released) return; // another station is already pouring
    if (this.pour) this.flushDrip(this.pour);
    this.pour = { card, ingredient, hold: it, state: startPour() };
    card.setPouring(true);
    gameEvents.emit('pour:start', { station: card.station.id, ingredient: ingredient.id, sound: card.station.sound });
  }

  /** Lets the last drops of a released pour fall at once (a new pour is starting, or serving). */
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
    this.customer?.shock();
    gameEvents.emit('drink:overflow', { container: this.drink.container ?? '', ingredient: ingredient.id });
  }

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
    if (this.ended) return;
    if (!this.shift.canServe) {
      this.hint('ui.waitCustomer');
      this.serveBtn.shake();
      return;
    }
    if (!this.drink.container || !this.cup) {
      this.hint('ui.nothingToServe');
      this.serveBtn.shake();
      return;
    }
    // Let a dripping pour finish before judging.
    if (this.pour) {
      this.stopPour();
      this.flushDrip(this.pour);
    }
    this.stream.clear();
    this.cup.redraw(this.drink, null, false);
    const cup = this.cup;
    this.cup = null;
    const result = this.shift.serve(this.drink);
    this.resetDrink();
    if (!result) {
      cup.destroy();
      return;
    }
    this.tweens.add({
      targets: cup,
      y: LAYOUT.counterTopY + 20,
      x: LAYOUT.customerX + 170,
      scale: 0.55,
      duration: 380,
      ease: 'Quad.easeOut',
      onComplete: () => this.tweens.add({ targets: cup, alpha: 0, duration: 300, delay: 500, onComplete: () => cup.destroy() }),
    });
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
    if (!this.ended) this.shift.tick(dt);
    if (this.shift.canServe) {
      const left = this.shift.patienceLeft;
      this.patience.set(left, dt);
      this.customer?.setMood(left);
    }
    this.particles.update(dt);
    this.stream.clear();
    const pour = this.pour;
    if (pour && this.cup && this.drink.container) {
      const ml = pourStep(pour.state, dt, pour.hold.flowRate, pour.hold.rampMs, pour.hold.dripMl);
      if (ml > 0) {
        this.steamMs += dt;
        if (this.steamMs > 110 && !pour.state.released) {
          this.steamMs = 0;
          const top = this.cup.surfacePoint(this.drink.level);
          this.particles.steam(top.x + (Math.random() - 0.5) * this.cup.artWidth * 0.4, this.cup.rimY - 10);
        }
        const cap = this.containers.get(this.drink.container)!.capacity;
        const spilled = addIngredient(this.drink, pour.ingredient.id, ml, ml, cap);
        if (spilled > 0) this.onSpill(spilled, pour.ingredient);
        this.drawStream(pour);
      }
      if (pourFinished(pour.state)) this.pour = null;
    } else if (pour && pourFinished(pour.state)) {
      this.pour = null;
    }
    pour?.card.tick(dt);
    this.refreshCup(dt);
  }

  private drawStream(pour: ActivePour): void {
    if (!this.cup) return;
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
