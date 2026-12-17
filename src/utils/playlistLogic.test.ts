import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addItemToPlaylist,
  createCustomPlaylist,
  createPlaylistExport,
  createPlaylistItem,
  filterPlaylistItems,
  getNextPlaylistIndex,
  getPlaylistProgress,
  getPreviousPlaylistIndex,
  mergeYouTubePlaylistItems,
  parsePlaylistImport,
  removeItemFromPlaylist,
  reorderPlaylistItems,
  toggleItemWatched,
} from './playlistLogic';

test('playlist item add, remove, reorder, and watched progress work accurately', () => {
  let pl = createCustomPlaylist('UP SI Maths');
  const i1 = createPlaylistItem('aaaaaaaaaaa', 'Percentage Part 1');
  const i2 = createPlaylistItem('bbbbbbbbbbb', 'Percentage Part 2');
  const i3 = createPlaylistItem('ccccccccccc', 'Ratio & Proportion');

  pl = addItemToPlaylist(pl, i1);
  pl = addItemToPlaylist(pl, i2);
  pl = addItemToPlaylist(pl, i3);
  assert.equal(pl.items.length, 3);

  pl = { ...pl, currentIndex: 1 };
  pl = reorderPlaylistItems(pl, 0, 2);
  assert.deepEqual(
    pl.items.map((x) => x.videoId),
    ['bbbbbbbbbbb', 'ccccccccccc', 'aaaaaaaaaaa']
  );
  // Active item ('bbbbbbbbbbb') moved to index 0
  assert.equal(pl.currentIndex, 0);

  pl = toggleItemWatched(pl, i2.id);
  const progress = getPlaylistProgress(pl);
  assert.equal(progress.watched, 1);
  assert.equal(progress.total, 3);
  assert.equal(progress.percent, 33);

  pl = removeItemFromPlaylist(pl, i2.id);
  assert.equal(pl.items.length, 2);
  assert.equal(pl.currentIndex, 0);
});

test('next/previous/shuffle index calculations respect loop and bounds', () => {
  assert.equal(getNextPlaylistIndex(0, 3, { loop: false, shuffle: false }), 1);
  assert.equal(getNextPlaylistIndex(2, 3, { loop: false, shuffle: false }), null);
  assert.equal(getNextPlaylistIndex(2, 3, { loop: true, shuffle: false }), 0);
  assert.equal(getPreviousPlaylistIndex(0, 3, false), 0);
  assert.equal(getPreviousPlaylistIndex(0, 3, true), 2);

  const shuf = getNextPlaylistIndex(1, 3, { loop: false, shuffle: true, randomSeed: 0.4 });
  assert.notEqual(shuf, 1);
});

test('mergeYouTubePlaylistItems preserves watched status across refreshes', () => {
  let pl = mergeYouTubePlaylistItems(undefined, 'PL1234567890', ['vid11111111', 'vid22222222'], 0);
  pl = toggleItemWatched(pl, pl.items[0].id);
  const updated = mergeYouTubePlaylistItems(pl, 'PL1234567890', ['vid11111111', 'vid22222222', 'vid33333333'], 1);
  assert.equal(updated.items.length, 3);
  assert.equal(updated.items[0].watched, true);
  assert.equal(updated.currentIndex, 1);
});

test('filterPlaylistItems and export/import roundtrip work properly', () => {
  let pl = createCustomPlaylist('Polity');
  pl = addItemToPlaylist(pl, createPlaylistItem('dQw4w9WgXcQ', 'Fundamental Rights'));
  pl = addItemToPlaylist(pl, createPlaylistItem('M7lc1UVf-VE', 'Parliament Lecture'));

  assert.equal(filterPlaylistItems(pl.items, 'parliament').length, 1);

  const json = JSON.stringify(createPlaylistExport([pl], pl.id));
  const imported = parsePlaylistImport(json);
  assert.equal(imported.playlists.length, 1);
  assert.equal(imported.playlists[0].items.length, 2);
});
