import Phaser from 'phaser';
import { bandCandidate } from '../../core/assign';
import { dailySeed, dayNumber, romeDateKey } from '../../core/daily';
import { addIngredient, emptyDrink, selectContainer } from '../../core/drink';
import { gameEvents } from '../../core/events';
import { pourFinished, pourStep, rampFactor, releasePour, startPour, type PourState } from '../../core/pour';
import { mulberry32, randomSeed } from '../../core/rng';
import { generateShiftPlan, ShiftController, type SeatedCustomer } from '../../core/shift';
import { buildSummary } from '../../core/summary';
import { newlyUnlocked, themeForShift, unlockedRecipes } from '../../core/progression';
import { processGauge, targetBand } from '../../core/targets';
import type {
  ContainerDef, CustomerOrder, EvaluationResult, GameMode, Id, IngredientDef, Interaction, OrderRecord, PreparedDrink,
  RecipeDef, ThemeDefinition,
} from '../../core/types';
import { readProgress } from '../../../services/progress';
import { getContext } from '../context';
import type { GameStartData, ReceiptStartData } from '../sceneData';
import { mix, panelTexture, textStyle } from '../draw';
import { Particles, popText } from '../fx';
import { GAME_H, GAME_W, LAYOUT, stationsLayout, type StationsLayout } from '../layout';
import { formatMoney, t } from '../text';
import { ContainerView } from '../views/ContainerView';
import { CustomerView } from '../views/CustomerView';
import { Hud } from '../views/Hud';
import { OrderBubble } from '../views/OrderBubble';
import { PickStation } from '../views/PickStation';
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

/** One place at the counter: where it is, its bubble, and the customer standing there. */
interface Seat {
  x: number;
  bubble: OrderBubble;
  view: CustomerView | null;
  customer: SeatedCustomer | null;
}

const ARRIVE_WALK_MS = 600;
/** Keeps a short notice above a side seat on screen. */
const clampX = (x: number) => Math.min(GAME_W - 280, Math.max(280, x));
const INFO_MS = 3200;

/** The bar: counter with the customers on top, work spot, stations and container shelf below. */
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
  private info!: Phaser.GameObjects.Container;
  private hud!: Hud;
  private sl!: StationsLayout;
  private seats: Seat[] = [];
  /** Plan index of the customer the player tapped: the target band follows their order. */
  private focus: number | null = null;
  private overflowAnnounced = false;
  private steamMs = 0;

  private mode: GameMode = 'free';
  private dateKey = '';
  private seed = 0;
  private dayNumber = 0;
  private streak: number | undefined;
  private shift!: ShiftController;
  /** The theme as installed (progression and all); this.theme is the one of this shift. */
  private baseTheme!: ThemeDefinition;
  /** Tips earned in total before this shift (for the receipt's "new drink unlocked"). */
  private tipsBefore = 0;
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
    this.streak = this.mode === 'daily' ? data.streak : undefined;
  }

  create(): void {
    const { theme, services } = getContext(this);
    this.baseTheme = theme;
    this.tipsBefore = readProgress(services.storage).tipsCents;
    // Unlocked recipes join the free shift only: the daily shift is the same for everyone.
    this.theme = themeForShift(theme, this.mode === 'free' ? unlockedRecipes(theme, this.tipsBefore) : []);
    this.ingredients = new Map(this.theme.ingredients.map((i) => [i.id, i]));
    this.containers = new Map(this.theme.containers.map((c) => [c.id, c]));
    this.drink = emptyDrink();
    this.cup = null;
    this.pour = null;
    this.seats = [];
    this.focus = null;
    this.overflowAnnounced = false;
    this.tipsCents = 0;
    this.ended = false;
    this.sl = stationsLayout(this.theme);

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
      onQueue: (q) => this.hud.setQueue(q.map((o) => this.customerType(o).look)),
      onArrive: (c) => this.onCustomerArrive(c),
      onOrder: (c) => this.onCustomerOrder(c),
      onItemServed: (c, item, e) => this.onItemServed(c, item, e),
      onDone: (c, r) => this.onCustomerDone(c, r),
      onLeft: (c) => this.onCustomerLeft(c),
      onEnd: (records) => this.onShiftEnd(records),
    });
    this.hud.setCustomer(0, plan.length);
    this.hud.setTips(0);
    popText(this, GAME_W / 2, 480, t('ui.open'), 84, this.theme.palette.textLight, { hold: 900 });
    gameEvents.emit('shift:start', { mode: this.mode, dateKey: this.dateKey, plan });
  }

  private customerType(o: CustomerOrder) {
    return this.theme.customers.find((c) => c.id === o.customerType)!;
  }

  private seatOf(c: SeatedCustomer): Seat {
    return this.seats[c.seat];
  }

  private onCustomerArrive(c: SeatedCustomer): void {
    const seat = this.seatOf(c);
    seat.view?.destroy();
    const fromLeft = seat.x <= GAME_W / 2;
    seat.view = new CustomerView(this, fromLeft ? -260 : GAME_W + 260, LAYOUT.customerY, this.theme.customerArt, c.type).setDepth(2);
    seat.view.setScale(this.customerScale());
    seat.view.walkIn(seat.x, ARRIVE_WALK_MS);
    seat.customer = c;
    this.hud.setCustomer(c.order.index + 1, this.shift.plan.length);
    gameEvents.emit('customer:arrive', { order: c.order });
  }

  /** A regular's name for the bubble (generic customers have none). */
  private regularName(c: SeatedCustomer): string | undefined {
    return c.order.visit !== undefined ? t(c.type.nameKey) : undefined;
  }

  private onCustomerOrder(c: SeatedCustomer): void {
    const seat = this.seatOf(c);
    // A regular's «il solito!» visit hides the order: remember it, or peek (half tip).
    seat.bubble.setOrder(c.recipes, { name: this.regularName(c), hidden: c.usual && !c.peeked });
    seat.bubble.show();
    if (c.order.index === 0) this.time.delayedCall(700, () => this.hint('ui.bubbleHelp', 2200));
    if (c.order.index === this.shift.plan.length - 1) this.hint('ui.lastCustomer');
    gameEvents.emit('customer:order', { order: c.order });
  }

  private onItemServed(c: SeatedCustomer, item: number, e: EvaluationResult): void {
    const seat = this.seatOf(c);
    seat.bubble.markServed(item, e.outcome);
    this.showResult(e, seat.x);
    gameEvents.emit('drink:served', { order: c.order, recipe: c.order.items[item], evaluation: e });
  }

  private onCustomerDone(c: SeatedCustomer, record: OrderRecord): void {
    const seat = this.seatOf(c);
    const timeout = record.outcome === 'timeout';
    if (this.focus === c.order.index) this.focus = null;
    this.time.delayedCall(timeout ? 0 : 350, () => seat.bubble.hide());
    seat.view?.react(record.reaction);
    const toLeft = timeout || seat.x <= GAME_W / 2;
    seat.view?.walkOut(toLeft ? -260 : GAME_W + 260, 650, timeout ? 500 : 700);
    if (timeout) popText(this, seat.x, 420, t('result.timeout'), 52, this.theme.palette.bad, { hold: 900 });
    gameEvents.emit('customer:reaction', { order: c.order, reaction: record.reaction, timeout });
    gameEvents.emit('order:done', { order: c.order, record });
    if (record.tipCents > 0) this.giveTip(record.tipCents, seat.x);
    if (record.remembered) {
      const mul = new Intl.NumberFormat(getContext(this).services.i18n.lang).format(this.theme.shift.regulars?.rememberedTipMul ?? 1);
      this.time.delayedCall(250, () =>
        popText(this, clampX(seat.x), 230, t('ui.remembered', { n: mul }), 44, this.theme.palette.good, { hold: 900, angle: 3 }),
      );
    }
    if ((record.combo ?? 0) >= 2) {
      this.time.delayedCall(450, () =>
        popText(this, seat.x, 300, t('ui.combo', { n: record.combo ?? 0 }), 54, this.theme.palette.accent, { hold: 700, angle: -4 }),
      );
      gameEvents.emit('combo', { combo: record.combo ?? 0 });
    }
    gameEvents.emit('shift:progress', { mode: this.mode, dateKey: this.dateKey, records: [...this.shift.records] });
  }

  private onCustomerLeft(c: SeatedCustomer): void {
    const seat = this.seatOf(c);
    seat.view?.destroy();
    seat.view = null;
    seat.customer = null;
    gameEvents.emit('customer:leave', { order: c.order });
  }

  private onShiftEnd(records: OrderRecord[]): void {
    if (this.ended) return;
    this.ended = true;
    const usualVisits = this.shift.plan.filter((o) => (o.visit ?? 0) > 0).length;
    const summary = buildSummary(this.theme, this.mode, this.dateKey, this.dayNumber, records, true, usualVisits);
    if (this.streak) summary.streak = this.streak;
    const unlocked = newlyUnlocked(this.baseTheme, this.tipsBefore, this.tipsBefore + summary.totalTipsCents);
    if (unlocked.length) summary.unlocked = unlocked;
    gameEvents.emit('shift:end', { summary });
    this.stopPour();
    this.time.delayedCall(500, () => this.cameras.main.fadeOut(350, 0x3b, 0x2a, 0x22));
    this.time.delayedCall(900, () => this.scene.start('Receipt', { summary } satisfies ReceiptStartData));
  }

  private giveTip(cents: number, x: number): void {
    this.tipsCents += cents;
    const total = this.tipsCents;
    const from = { x: x + 40, y: 470 };
    const to = this.hud.tipsAnchor;
    popText(this, from.x, from.y, `+${formatMoney(cents)}`, 50, 0xf2c14e, { hold: 500, rise: 30 });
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

  /** Tapping a bubble: show the recipe descriptions and make the target band follow this order. */
  private onBubbleTap(seat: Seat): void {
    const c = seat.customer;
    if (!c || c.phase !== 'ordering') return;
    if (c.usual && !c.peeked && this.shift.peek(c)) {
      // Paid peek: the order shows up, the tip will be halved and it does not count as remembered.
      seat.bubble.setOrder(c.recipes, { name: this.regularName(c) });
      seat.bubble.patience.set(this.shift.patienceLeft(c));
      c.results.forEach((r, i) => r && seat.bubble.markServed(i, r.outcome));
      popText(this, clampX(seat.x), 230, t('ui.peeked'), 40, this.theme.palette.bad, { hold: 1000 });
    }
    this.focus = c.order.index;
    for (const s of this.seats) s.bubble.setFocused(s === seat);
    this.showInfo(c.recipes);
    gameEvents.emit('ui:click', {});
  }

  /** The order the target band is drawn for (focused customer first, then the most urgent). */
  private currentRecipe(): RecipeDef | null {
    if (!this.shift?.canServe) return null;
    return bandCandidate(this.drink, this.shift.candidates(), this.focus)?.recipe ?? null;
  }

  // ---------------------------------------------------------------- layout

  private customerScale(): number {
    return this.seats.length > 1 ? 0.86 : 1;
  }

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
    g.fillStyle(work, 1).fillRect(0, LAYOUT.workTop, GAME_W, this.sl.stationsTop - LAYOUT.workTop);
    g.fillStyle(mix(work, p.text, 0.06), 1);
    for (let y = LAYOUT.workTop + 90; y < this.sl.stationsTop; y += 110) g.fillRect(0, y, GAME_W, 4);
    g.fillStyle(p.floor, 1).fillRect(0, this.sl.stationsTop, GAME_W, GAME_H - this.sl.stationsTop);
    g.fillStyle(mix(p.floor, 0x000000, 0.15), 1);
    for (let y = this.sl.stationsTop + 70; y < GAME_H; y += 140) g.fillRect(0, y, GAME_W, 5);
    g.fillStyle(p.text, 1).fillRect(0, this.sl.stationsTop - 6, GAME_W, 8);

    // The counter is drawn above the customers (depth) so the legs stay hidden.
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
    const n = Math.max(1, this.theme.shift.seats ?? 1);
    const slot = GAME_W / n;
    const bubbleW = Math.min(480, slot - 24);
    // The bubble's tail points at the top of the customer's head.
    const headTop = LAYOUT.customerY - this.theme.customerArt.height * 0.75 * (n > 1 ? 0.86 : 1);
    for (let i = 0; i < n; i++) {
      const x = slot * (i + 0.5);
      const seat: Seat = { x, view: null, customer: null, bubble: null! };
      seat.bubble = new OrderBubble(this, x, headTop - 6, this.theme, bubbleW, () => this.onBubbleTap(seat)).setDepth(8);
      this.seats.push(seat);
    }
    this.createInfoCard();
  }

  /** The card with the translated descriptions, shown when a bubble is tapped. */
  private createInfoCard(): void {
    this.info = this.add.container(GAME_W / 2, LAYOUT.workTop + 12).setDepth(45).setVisible(false);
  }

  private showInfo(recipes: RecipeDef[]): void {
    const p = this.theme.palette;
    const w = 900;
    const rowH = 76;
    const h = 24 + recipes.length * rowH;
    this.info.removeAll(true);
    const bg = this.add.image(0, 0, panelTexture(this.textures, w, h, 28, p.paper, p.accent)).setOrigin(0.5, 0).setDisplaySize(w, h + 8);
    this.info.add(bg);
    recipes.forEach((r, i) => {
      const y = 16 + i * rowH;
      const name = this.add.text(-w / 2 + 34, y, r.name, textStyle(36, p.text, { fontStyle: '900' }));
      const desc = this.add
        .text(-w / 2 + 34, y + 42, t(r.descKey), textStyle(28, p.text))
        .setAlpha(0.8);
      if (desc.width > w - 72) desc.setScale((w - 72) / desc.width);
      this.info.add([name, desc]);
    });
    this.tweens.killTweensOf(this.info);
    this.hintText.setAlpha(0);
    this.info.setVisible(true).setAlpha(1).setScale(0.9);
    this.tweens.add({ targets: this.info, scale: 1, duration: 160, ease: 'Back.easeOut' });
    this.tweens.add({ targets: this.info, alpha: 0, delay: INFO_MS, duration: 350, onComplete: () => this.info.setVisible(false) });
  }

  private createWorkArea(): void {
    const p = this.theme.palette;
    this.stream = this.add.graphics().setDepth(20);
    this.trashBtn = new RoundButton(this, 140, this.sl.actionY, 78, p.panelDark, 'trash', t('ui.trash'), p, () => this.trash());
    this.serveBtn = new RoundButton(this, 940, this.sl.actionY, 92, p.good, 'serve', t('ui.serve'), p, () => this.serve());
    this.hintText = this.add
      .text(GAME_W / 2, LAYOUT.workTop + 60, '', textStyle(40, p.textLight, { fontStyle: 'bold', stroke: '#3b2a22', strokeThickness: 8 }))
      .setOrigin(0.5)
      .setDepth(40)
      .setAlpha(0);
  }

  private createStations(): void {
    const p = this.theme.palette;
    for (const { station, x, y, w, h } of this.sl.places) {
      const it = station.interaction;
      if (it.kind === 'pick') {
        const options = it.options.map((id) => this.ingredients.get(id)!).filter(Boolean);
        new PickStation(this, x, y, w, h, station, options, p, (id, view) => this.onPick(id, view));
      } else {
        new StationCard(this, x, y, w, h, station, p, (card) => this.onStationDown(card));
      }
    }
    const shelfStation = this.theme.stations.find((s) => s.interaction.kind === 'select');
    if (shelfStation && shelfStation.interaction.kind === 'select') {
      const options = shelfStation.interaction.options.map((id) => this.containers.get(id)!).filter(Boolean);
      this.shelf = new ShelfView(this, this.sl.shelfY, GAME_W, this.sl.shelfH, options, p, (id) => this.onSelectContainer(id));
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
    // Many rows of stations leave a shorter work spot: tall containers shrink to fit under the spouts.
    const fit = Math.min(1, (this.sl.cupBottomY - LAYOUT.spoutY - 40) / def.displayHeight);
    this.cup = new ContainerView(this, LAYOUT.workCentreX, this.sl.cupBottomY, def, this.ingredients, this.theme.palette, fit).setDepth(10);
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
    if (it.kind === 'select' || it.kind === 'pick') return;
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

  /** A piece taken from a display case ("pick"): one unit in the container. */
  private onPick(id: Id, view: PickStation): void {
    if (this.ended) return;
    const ingredient = this.ingredients.get(id);
    if (!ingredient) return;
    if (!this.drink.container || !this.cup) {
      this.hint('ui.pickCup');
      return;
    }
    const cap = this.containers.get(this.drink.container)!.capacity;
    const spilled = addIngredient(this.drink, id, 1, ingredient.volumePerUnit ?? 0, cap);
    if (spilled > 0) this.onSpill(spilled, ingredient);
    view.punch(id);
    gameEvents.emit('tap', { station: view.station.id, ingredient: id, sound: view.station.sound });
  }

  /** Lets the last drops of a released pour fall at once (a new pour is starting, or serving). */
  private flushDrip(pour: ActivePour): void {
    if (pour.state.dripLeft > 0 && this.drink.container) {
      const cap = this.containers.get(this.drink.container)!.capacity;
      const ing = pour.ingredient;
      const volume = ing.layer === 'process' ? 0 : ing.unit === 'ml' ? pour.state.dripLeft : pour.state.dripLeft * (ing.volumePerUnit ?? 0);
      const spilled = addIngredient(this.drink, ing.id, pour.state.dripLeft, volume, cap);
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
    for (const s of this.seats) if (s.customer?.phase === 'ordering') s.view?.shock();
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
    // The cup lands on the counter next to the customer, in front of them (above the counter).
    const x = this.seatOf(result.customer).x;
    cup.setDepth(6);
    this.tweens.add({
      targets: cup,
      y: LAYOUT.counterFrontY + 6,
      x: x + (x > GAME_W / 2 ? -120 : 120),
      scale: 0.38,
      duration: 380,
      ease: 'Quad.easeOut',
      onComplete: () => this.tweens.add({ targets: cup, alpha: 0, duration: 300, delay: 500, onComplete: () => cup.destroy() }),
    });
  }

  private showResult(e: EvaluationResult, x: number): void {
    const p = this.theme.palette;
    const color = e.outcome === 'perfect' ? p.good : e.outcome === 'acceptable' ? 0xf2c14e : p.bad;
    // Above the customer it went to, kept clear of the Trash and Serve buttons.
    const cx = Math.min(GAME_W - 300, Math.max(300, x));
    popText(this, cx, LAYOUT.workTop + 105, t(`result.${e.outcome}`), 84, color, { hold: 900 });
    if (e.reasons.length) {
      popText(this, cx, LAYOUT.workTop + 190, t(`reason.${e.reasons[0]}`), 42, p.textLight, { hold: 1000, rise: 40 });
    }
  }

  private resetDrink(): void {
    this.drink = emptyDrink();
    this.overflowAnnounced = false;
    this.shelf.setSelected(null);
  }

  private hint(key: string, holdMs = 1300): void {
    this.tweens.killTweensOf(this.hintText);
    this.hintText.setText(t(key)).setAlpha(1).setScale(0.8);
    this.tweens.add({ targets: this.hintText, scale: 1, duration: 160, ease: 'Back.easeOut' });
    this.tweens.add({ targets: this.hintText, alpha: 0, delay: holdMs, duration: 400 });
  }

  // ---------------------------------------------------------------- frame

  private refreshCup(dtMs = 0): void {
    if (!this.cup) return;
    const recipe = this.currentRecipe();
    const pouring = this.pour && !pourFinished(this.pour.state) ? this.pour.ingredient.id : null;
    const pouringDef = pouring ? this.ingredients.get(pouring) : undefined;
    const band =
      recipe && pouringDef?.layer !== 'process'
        ? targetBand(recipe, this.drink, pouring, (id) => this.mlPerUnit(id), this.theme.scoring.acceptableFactor)
        : null;
    this.cup.redraw(this.drink, band, !!pouring, dtMs);
    // A process step (shaking): its timer gauge while it runs and once started.
    const processId =
      pouringDef?.layer === 'process'
        ? pouringDef.id
        : recipe?.steps.find((st) => this.ingredients.get(st.ingredient)?.layer === 'process' && this.drink.segments.some((sg) => sg.ingredient === st.ingredient))?.ingredient;
    if (recipe && processId) this.cup.drawProcess(processGauge(recipe, this.drink, processId, this.theme.scoring.acceptableFactor), !!pouring);
  }

  /** Ml one unit of an ingredient adds to the level (1 for liquids; 0 = no target band). */
  private mlPerUnit(id: Id): number {
    const ing = this.ingredients.get(id);
    if (!ing || ing.layer === 'process') return 0;
    return ing.unit === 'ml' ? 1 : ing.volumePerUnit ?? 0;
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(delta, 50);
    if (!this.ended) this.shift.tick(dt);
    for (const seat of this.seats) {
      const c = seat.customer;
      if (!c || c.phase !== 'ordering') continue;
      const left = this.shift.patienceLeft(c);
      seat.bubble.patience.set(left, dt);
      seat.view?.setMood(left);
    }
    this.particles.update(dt);
    this.stream.clear();
    const pour = this.pour;
    if (pour && this.cup && this.drink.container) {
      const ml = pourStep(pour.state, dt, pour.hold.flowRate, pour.hold.rampMs, pour.hold.dripMl);
      const ing = pour.ingredient;
      const process = ing.layer === 'process';
      if (ml > 0 && process) {
        // Shaking (or any process): no stream, the container jiggles while the timer runs.
        const cap = this.containers.get(this.drink.container)!.capacity;
        addIngredient(this.drink, ing.id, ml, 0, cap);
        this.cup.setAngle(Math.sin(this.time.now / 35) * 7);
        this.cup.x = LAYOUT.workCentreX + Math.sin(this.time.now / 23) * 10;
      } else if (ml > 0) {
        this.steamMs += dt;
        if (this.steamMs > 110 && !pour.state.released) {
          this.steamMs = 0;
          const top = this.cup.surfacePoint(this.drink.level);
          this.particles.steam(top.x + (Math.random() - 0.5) * this.cup.artWidth * 0.4, this.cup.rimY - 10);
        }
        const cap = this.containers.get(this.drink.container)!.capacity;
        const volume = ing.unit === 'ml' ? ml : ml * (ing.volumePerUnit ?? 0);
        const spilled = addIngredient(this.drink, ing.id, ml, volume, cap);
        if (spilled > 0) this.onSpill(spilled, ing);
        this.drawStream(pour);
      }
      if (pourFinished(pour.state)) {
        this.pour = null;
        if (process) this.cup.setAngle(0).setX(LAYOUT.workCentreX);
      }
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
