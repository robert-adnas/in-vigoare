import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSheet, crossingsOf, mergeRows, toPath, toOutline } from '../site/js/map/ruled.js';

const ring = (...points) => new Float32Array(points);

test('rows sit on half pixels, so a 1px line fills one pixel row', () => {
  const sheet = createSheet({ width: 10, height: 10, pitch: 2 });
  assert.equal(sheet.offset, 1.5);
  assert.equal(sheet.rowCount, 5); // 1.5, 3.5, 5.5, 7.5, 9.5
  assert.equal(createSheet({ width: 10, height: 10, pitch: 3 }).offset, 1.5);
  assert.equal(createSheet({ width: 10, height: 10, pitch: 4 }).offset, 2.5);
});

test('a square with a hole gives one run above the hole and two across it', () => {
  const sheet = createSheet({ width: 10, height: 10, pitch: 2 });
  const rows = crossingsOf([ring(0, 0, 10, 0, 10, 10, 0, 10), ring(3, 3, 7, 3, 7, 7, 3, 7)], sheet);
  assert.deepEqual(rows, [[0, 10], [0, 3, 7, 10], [0, 3, 7, 10], [0, 10], [0, 10]]);
});

test('a row through a vertex is counted once, so crossings always pair up', () => {
  const sheet = createSheet({ width: 10, height: 8, pitch: 2 });
  // A diamond whose top, sides and bottom all lie exactly on rows (1.5, 3.5, 5.5).
  const rows = crossingsOf([ring(5, 1.5, 9, 3.5, 5, 5.5, 1, 3.5)], sheet);
  for (const row of rows) if (row) assert.equal(row.length % 2, 0);
  assert.deepEqual(rows[1], [1, 9]);
  assert.equal(toPath(rows, sheet), 'M1 3.5H9'); // the zero-length run at the top is dropped
});

test('scale converts map units to pixels', () => {
  const sheet = createSheet({ width: 20, height: 20, pitch: 4 });
  assert.deepEqual(crossingsOf([ring(0, 0, 10, 0, 10, 10, 0, 10)], sheet, 2)[0], [0, 20]);
});

test('neighbours that share a border merge into one run; separate shapes stay separate', () => {
  const sheet = createSheet({ width: 30, height: 4, pitch: 2 });
  const left = crossingsOf([ring(0, 0, 5, 0, 5, 4, 0, 4)], sheet);
  const right = crossingsOf([ring(5, 0, 10, 0, 10, 4, 5, 4)], sheet);
  const island = crossingsOf([ring(20, 0, 25, 0, 25, 4, 20, 4)], sheet);
  assert.deepEqual(mergeRows([right, island, left], sheet)[0], [0, 10, 20, 25]);
});

test('runs are clipped to the sheet and the shortest ones dropped', () => {
  const sheet = createSheet({ width: 10, height: 2, pitch: 2 });
  assert.equal(toPath([[-5, 4, 6, 6.3, 8, 40]], sheet), 'M0 1.5H4M8 1.5H10');
});

test('an outline closes every ring', () => {
  assert.equal(toOutline([ring(0, 0, 4, 0, 4, 4)]), 'M0 0L4 0L4 4Z');
});
