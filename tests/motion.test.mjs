import assert from 'node:assert/strict';
import test from 'node:test';
import { createClip, spring } from '../src/motion.js';

test('clip eases each segment, holds outside keys and snapshots inputs', () => {
  const tracks = { yaw: [[1, -8], [3, 8], [4, 0]], smile: [[2, 0.7]] };
  const pose = createClip({ duration: 5, tracks, loop: false });
  tracks.yaw[1][1] = 999;
  assert.deepEqual(pose(-1), { yaw: -8, smile: 0.7 });
  assert.equal(pose(1.5).yaw, -5.5);
  assert.equal(pose(3).yaw, 8);
  assert.equal(pose(3.5).yaw, 4);
  assert.equal(pose(8).yaw, 0);
  assert.equal(pose(1.5).yaw, -5.5);
});

test('default loop wraps in both directions, including exact boundaries', () => {
  const pose = createClip({ duration: 2, tracks: { x: [[0, 0], [2, 1]] } });
  assert.equal(pose(2).x, 0);
  assert.equal(pose(-4).x, 0);
  assert.equal(pose(-1).x, 0.5);
  assert.deepEqual(pose(5.75), pose(-0.25));
  for (const t of [NaN, Infinity, -Infinity, '0']) assert.throws(() => pose(t));
});

test('invalid clips fail during setup', () => {
  const valid = { duration: 1, tracks: { x: [[0, 1]] } };
  for (const duration of [0, -1, NaN, Infinity]) assert.throws(() => createClip({ ...valid, duration }));
  for (const tracks of [null, {}, []]) assert.throws(() => createClip({ ...valid, tracks }));
  assert.throws(() => createClip({ ...valid, loop: 1 }));
  for (const x of [[], [[0]], [[-1, 2]], [[2, 2]], [[0, NaN]], [[NaN, 2]], [[0, 1], [0, 2]], [[1, 1], [0, 2]]]) {
    assert.throws(() => createClip({ ...valid, tracks: { x } }));
  }
});

test('spring holds at zero time, behaves consistently across frame rates and settles', () => {
  const samples = [24, 30, 60, 120].map(fps => {
    const move = spring(2.6, 0.65, -1);
    assert.equal(move(1, 0), -1);
    let x;
    for (let i = 0; i < fps / 6; i++) x = move(1, 1 / fps);
    assert.ok(Math.abs(move(1, 1) - 1) < 0.001);
    return x;
  });
  assert.ok(Math.max(...samples) - Math.min(...samples) < 0.01);
  const move = spring();
  assert.equal(move(3, 3600), 3);
  assert.equal(move(3, 1 / 30), 3);
});

test('invalid spring inputs leave the position unchanged', () => {
  for (const args of [[0], [Infinity], [2, -1], [2, 1, NaN]]) assert.throws(() => spring(...args));
  const move = spring();
  for (const args of [[1, -1], [1, NaN], [1, Infinity], [Infinity, 0.1]]) assert.throws(() => move(...args));
  assert.equal(move(0, 0), 0);
});
