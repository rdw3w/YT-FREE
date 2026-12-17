import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseYouTubeInput,
  parseYouTubeTimeParam,
  formatTimestamp,
  formatScreenshotFilename,
  computeEffectiveAudioState,
  resolvePlaybackSpeed,
  getYouTubeThumbnailUrl,
} from './youtube';

test('parseYouTubeInput supports single videos, playlist URLs, video-in-playlist URLs, and raw playlist IDs', () => {
  const single = parseYouTubeInput('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(single?.kind, 'video');
  assert.equal(single?.videoId, 'dQw4w9WgXcQ');
  assert.equal(single?.playlistId, null);

  const pl = parseYouTubeInput('https://www.youtube.com/playlist?list=PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf');
  assert.equal(pl?.kind, 'playlist');
  assert.equal(pl?.videoId, null);
  assert.equal(pl?.playlistId, 'PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf');

  const both = parseYouTubeInput('https://www.youtube.com/watch?v=abcDEF12345&list=PLxyz987654321&index=4&t=1m20s');
  assert.equal(both?.kind, 'video_in_playlist');
  assert.equal(both?.videoId, 'abcDEF12345');
  assert.equal(both?.playlistId, 'PLxyz987654321');
  assert.equal(both?.playlistIndex, 3);
  assert.equal(both?.startSeconds, 80);

  const rawPl = parseYouTubeInput('PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf');
  assert.equal(rawPl?.kind, 'playlist');
  assert.equal(rawPl?.playlistId, 'PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf');

  assert.equal(parseYouTubeInput('https://example.com/not-youtube'), null);
});

test('getYouTubeThumbnailUrl generates mqdefault image URL', () => {
  assert.equal(
    getYouTubeThumbnailUrl('M7lc1UVf-VE'),
    'https://i.ytimg.com/vi/M7lc1UVf-VE/mqdefault.jpg'
  );
});

test('parseYouTubeTimeParam and formatTimestamp work cleanly', () => {
  assert.equal(parseYouTubeTimeParam('1h2m10s'), 3730);
  assert.equal(formatTimestamp(3661), '01:01:01');
  assert.equal(formatScreenshotFilename(7), 'Lecture_Screenshot_007.png');
});

test('computeEffectiveAudioState and resolvePlaybackSpeed stay truthful', () => {
  const unboosted = computeEffectiveAudioState(175, false);
  assert.equal(unboosted.effectivePercent, 100);
  assert.equal(unboosted.isCappedByYouTube, true);

  const boosted = computeEffectiveAudioState(175, true);
  assert.equal(boosted.effectivePercent, 175);
  assert.equal(boosted.isBoosted, true);

  const high = resolvePlaybackSpeed(3);
  assert.equal(high.applied, 2);
  assert.equal(high.isClamped, true);
});
