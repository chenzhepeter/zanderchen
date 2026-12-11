import assert from 'node:assert/strict';
import test from 'node:test';
import { CHECKPOINTS, DELAY_SECONDS, GATES, NORTH_ENTRY, floorAt, inNorthApproach } from '../factory.js';
import { createGame, interact, restore, snapshot, update, updateCheckpoint, useItem } from '../simulation.js';

const step = 1 / 60;
const zombies = game => game.actors.filter(actor => actor.kind === 'zombie');
const tick = (game, seconds, input) => {
  for (let i = 0; i < Math.ceil(seconds / step); i++) update(game, step, input);
};

function isolateZombie() {
  const game = createGame();
  const actor = zombies(game)[0];
  const { player } = game;
  game.nextWave = Infinity;
  game.actors = [player, actor];
  Object.assign(actor, { x: player.x, z: player.z - 6 });
  return { game, actor, player };
}

test('all initial attackers and every new wave use the same northern entrance', () => {
  const game = createGame();
  const initial = zombies(game);
  assert.equal(game.actors.length, 32);
  assert.equal(initial.length, 8);
  assert.ok(initial.every(a => inNorthApproach(a.x, a.z)));
  const seen = new Set(initial.map(a => a.id));
  const previousZ = new Map(initial.map(a => [a.id, a.z]));
  let crossings = 0;
  let shots = 0;
  for (let frame = 0; frame < 900; frame++) {
    update(game, step);
    for (const actor of zombies(game)) {
      if (!seen.has(actor.id)) {
        assert.ok(inNorthApproach(actor.x, actor.z));
        seen.add(actor.id);
      }
      if (actor.z < 0 && previousZ.get(actor.id) >= 0) {
        assert.ok(actor.x >= NORTH_ENTRY.left && actor.x <= NORTH_ENTRY.right);
        crossings++;
      }
      previousZ.set(actor.id, actor.z);
    }
    shots += game.events.filter(event => event.type === 'allyShot').length;
    game.events.length = 0;
  }
  assert.ok(seen.size > 8);
  assert.ok(crossings > 0);
  assert.ok(shots > 0);
  assert.ok(game.actors.filter(a => a.kind === 'ally' && a.speed > 0).length > 4);
});

test('reinforcements still spawn at the northern entrance while the player defends the last checkpoint', () => {
  const game = createGame();
  for (const cp of CHECKPOINTS.slice(0, -1)) {
    Object.assign(game.player, { x: cp.x, y: floorAt(cp.x, cp.z), z: cp.z });
    updateCheckpoint(game, 10);
  }
  const dock = CHECKPOINTS.at(-1);
  Object.assign(game.player, { x: dock.x, y: floorAt(dock.x, dock.z), z: dock.z });
  game.nextWave = game.time;
  update(game, step);
  const arrivals = zombies(game).filter(actor => actor.id >= 32);
  assert.ok(arrivals.length > 0);
  assert.ok(arrivals.every(a => inNorthApproach(a.x, a.z)));
});

test('gunfire knocks zombies back and leaves them able to attack again', () => {
  const { game, actor, player } = isolateZombie();
  player.pitch = player.nextAttack = 0;
  update(game, step, { fire: true });
  assert.equal(game.repels, 1);
  assert.ok(actor.stunUntil > game.time);
  const start = actor.z;
  tick(game, 0.2);
  assert.ok(actor.z < start - 0.5);
  tick(game, 1.5, { fire: true });
  assert.equal(actor.hp, actor.maxHp);
  tick(game, 3);
  assert.equal(actor.hp, actor.maxHp);
  assert.ok(actor.speed > 0 || actor.shotUntil > game.time - 1.2);
});

for (const item of ['grenade', 'tnt']) {
  test(item + ' stuns the same zombie without removing it', () => {
    const { game, actor, player } = isolateZombie();
    player[item] = 1;
    actor.z = player.z - (item === 'grenade' ? 9 : 4);
    actor.stunUntil = 8;
    useItem(game, item);
    tick(game, item === 'grenade' ? 1.5 : 3.1);
    assert.equal(player[item], 0);
    assert.equal(actor.hp, actor.maxHp);
    assert.ok(actor.downUntil - game.time >= (item === 'grenade' ? 5.8 : 8.8));
    assert.ok(Math.abs(actor.impulseZ) > 0.1);
    assert.ok(game.events.some(event => event.type === 'explosion'));
  });
}

test('delay wall lasts nine seconds and locks a pursuing zombie in place for nine more from contact', () => {
  const { game, actor, player } = isolateZombie();
  actor.z = player.z - 8;
  useItem(game, 'delay');
  assert.equal(game.walls[0].expires, DELAY_SECONDS);
  while (!actor.stunUntil && game.time < 4) update(game, step);
  assert.ok(actor.stunUntil - game.time >= DELAY_SECONDS - 0.01);
  const position = actor.z;
  tick(game, DELAY_SECONDS - 0.1);
  assert.equal(actor.z, position);
  assert.equal(game.walls.length, 0);
  assert.equal(actor.hp, actor.maxHp);
});

test('a manually armed trap lures and permanently contains a live zombie, including after a retry', () => {
  const { game, actor, player } = isolateZombie();
  const trap = game.traps[0];
  Object.assign(player, trap.control);
  Object.assign(actor, { x: -52, z: -5.5 });
  interact(game);
  assert.ok(trap.armed);
  tick(game, 6);
  assert.equal(actor.trappedIn, trap.index);
  assert.equal(trap.count, 1);
  assert.equal(actor.hp, actor.maxHp);
  const retry = restore(snapshot(game));
  const position = [actor.x, actor.z];
  Object.assign(retry.player, { x: -40, z: -23 });
  tick(retry, 20);
  assert.deepEqual([retry.actors[1].x, retry.actors[1].z], position);
  assert.equal(retry.traps[0].count, 1);
  assert.equal(retry.actors[1].trappedIn, trap.index);
});

test('a survivor killed by a zombie reanimates once, including after a checkpoint retry', () => {
  const game = createGame();
  game.nextWave = Infinity;
  const victim = game.actors[1], attacker = zombies(game)[0];
  game.actors = [game.player, victim, attacker];
  Object.assign(victim, { hp: 2, x: -52, z: -11, nextAttack: Infinity, positionAt: Infinity });
  Object.assign(attacker, { x: -52, z: -12, target: victim, nextAttack: 0, thinkAt: 100 });
  tick(game, 0.33);
  assert.equal(victim.hp, 0);
  assert.equal(game.actors[1].kind, 'ally');
  const retry = restore(snapshot(game));
  tick(retry, 2.3);
  assert.equal(retry.actors[1].id, victim.id);
  assert.equal(retry.actors[1].kind, 'zombie');
  assert.equal(retry.converted, 1);
  assert.equal(zombies(retry).length, 2);
  assert.equal(retry.events.filter(event => event.type === 'infected').length, 1);
});

test('leaving a checkpoint resets its ten-second hold and only its own gate opens', () => {
  const game = createGame();
  Object.assign(game.player, CHECKPOINTS[0]);
  updateCheckpoint(game, 9.99);
  assert.equal(game.stage, 0);
  game.player.x += 9;
  updateCheckpoint(game, 0.1);
  assert.equal(game.hold, 0);
  game.player.x -= 9;
  updateCheckpoint(game, 10);
  assert.equal(game.stage, 1);
  assert.ok(!game.blocks.includes(GATES[0]) && game.blocks.includes(GATES[1]));
});
