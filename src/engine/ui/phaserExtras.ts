// The build uses Phaser's slim "phaser-core" entry. Modules it lacks are added here; importing a
// factory registers its `scene.add.*` method. Import this file once, before creating the game.

// @ts-expect-error Phaser source files have no type declarations; the types come from 'phaser'.
import 'phaser-src/gameobjects/container/ContainerFactory.js';
