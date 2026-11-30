// The build uses Phaser's slim "phaser-core" entry. Modules it lacks are added here: importing a
// factory registers its `scene.add.*` method, and classes are attached to the Phaser namespace
// so `extends Phaser.GameObjects.Container` works. Files that need them import this module first.

import Phaser from 'phaser';
// @ts-expect-error Phaser source files have no type declarations; the types come from 'phaser'.
import Container from 'phaser-src/gameobjects/container/Container.js';
// @ts-expect-error see above
import 'phaser-src/gameobjects/container/ContainerFactory.js';

const objects = Phaser.GameObjects as unknown as Record<string, unknown>;
if (!objects.Container) objects.Container = Container;
