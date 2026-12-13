// End-to-end tests for dsa_engine.exe over the same stdin/stdout JSON protocol
// the Electron app uses. Run with:  npm run test:cpp
const { spawn } = require('child_process');
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const enginePath = path.join(__dirname, 'dsa_engine.exe');
const proc = spawn(enginePath, [], { stdio: ['pipe', 'pipe', 'pipe'] });

let buffer = '';
const waiters = [];

proc.stdout.on('data', (chunk) => {
  buffer += chunk.toString('utf8');
  let idx;
  while ((idx = buffer.indexOf('\n')) !== -1) {
    const line = buffer.slice(0, idx).trim();
    buffer = buffer.slice(idx + 1);
    if (line && waiters.length > 0) waiters.shift()(JSON.parse(line));
  }
});

function send(cmd) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout on command: ${cmd}`)), 5000);
    waiters.push((v) => {
      clearTimeout(timer);
      resolve(v);
    });
    proc.stdin.write(cmd + '\n');
  });
}

const ids = (rows) => rows.map((s) => s.id).join(',');
let sections = 0;
function section(name) {
  sections++;
  console.log(`  ✓ ${name}`);
}

async function runTests() {
  let res;

  // Baseline allocation counters (default playlist header + hash bucket array)
  const base = (await send('MEM_STATS')).mem;
  assert.strictEqual(base.liveNodes, 1, 'only the default playlist node should exist at start');
  assert.strictEqual(base.liveArrays, 1, 'only the hash bucket array should exist at start');

  // 1. Empty-structure guards
  for (const cmd of ['DEL_LIB|S1', 'NEXT_PL', 'PREV_PL', 'NEXT_CLL', 'DEQUEUE', 'POP_HIST', 'UNDO', 'REDO', 'REM_PL|S1', 'REM_CLL|S1', 'REM_QUEUE|0']) {
    res = await send(cmd);
    assert.strictEqual(res.ok, false, `${cmd} on empty structure must fail`);
  }
  res = await send('TOP_PLAYED|5');
  assert.deepStrictEqual(res.topPlayed, [], 'empty heap');
  res = await send('GROUP_BY|artist');
  assert.strictEqual(res.groups.nodes, 0, 'empty BST');
  res = await send('SORT_LIB|title|asc');
  assert.strictEqual(res.ok, true, 'sorting an empty list is fine');
  section('empty-structure guards');

  // 2. SLL + hash index: add, duplicates, validation, search, update
  res = await send('ADD_LIB||Missing ID|Artist|Album|3:00|');
  assert.strictEqual(res.ok, false, 'empty ID rejected');
  res = await send('ADD_LIB|S9||Artist|Album|3:00|');
  assert.strictEqual(res.ok, false, 'empty title rejected');
  res = await send('ADD_LIB|S1|Midnight Synth|Neon Pulse|Cyber|3:24|');
  assert.strictEqual(res.ok, true);
  res = await send('ADD_LIB|S1|Duplicate|Neon Pulse|Cyber|3:24|');
  assert.strictEqual(res.ok, false, 'duplicate ID rejected via hash index');
  await send('ADD_LIB|S2|Solar Drift|Aether|Horizon|4:10|');
  res = await send('ADD_LIB|S3|Binary Rain|Kairo|Matrix|2:55|');
  assert.strictEqual(ids(res.library), 'S1,S2,S3', 'append keeps insertion order (tail pointer)');

  res = await send('SEARCH_LIB|solar');
  assert.strictEqual(res.searchResults.length, 1);
  assert.strictEqual(res.searchResults[0].id, 'S2');
  res = await send('SEARCH_LIB|zzz');
  assert.strictEqual(res.searchResults.length, 0);

  res = await send('UPD_LIB|S2|Solar Drift (Remastered)|Aether|Horizon II|4:15');
  assert.strictEqual(res.ok, true);
  assert.strictEqual(res.library[1].title, 'Solar Drift (Remastered)');
  res = await send('UPD_LIB|NOPE|x|y|z|1:00');
  assert.strictEqual(res.ok, false, 'update of unknown id fails');

  res = await send('FIND_ID|S3');
  assert.strictEqual(res.ok, true);
  assert.strictEqual(res.hashLookup.found.title, 'Binary Rain');
  assert.ok(res.hashLookup.probes >= 1);
  res = await send('FIND_ID|missing');
  assert.strictEqual(res.ok, false);
  section('singly linked list + hash index');

  // 3. DLL: next/prev boundaries, remove current
  await send('ADD_PL|S1');
  await send('ADD_PL|S2');
  res = await send('ADD_PL|S3');
  assert.strictEqual(res.playlist.length, 3);
  assert.strictEqual(res.currentPlaylistId, 'S1');
  res = await send('ADD_PL|S3');
  assert.strictEqual(res.ok, false, 'same song twice rejected');
  res = await send('PREV_PL');
  assert.strictEqual(res.ok, false, 'cannot go before head');
  res = await send('NEXT_PL');
  assert.strictEqual(res.currentPlaylistId, 'S2');
  res = await send('NEXT_PL');
  assert.strictEqual(res.currentPlaylistId, 'S3');
  res = await send('NEXT_PL');
  assert.strictEqual(res.ok, false, 'cannot go past tail');
  res = await send('PREV_PL');
  assert.strictEqual(res.currentPlaylistId, 'S2');
  res = await send('REM_PL|S2');
  assert.strictEqual(res.ok, true);
  assert.strictEqual(res.currentPlaylistId, 'S3', 'current moves to next when current is removed');
  section('doubly linked list');

  // 4. CLL wrap
  await send('ADD_CLL|S1');
  await send('ADD_CLL|S2');
  res = await send('NEXT_CLL');
  assert.strictEqual(res.currentLoopId, 'S2');
  assert.strictEqual(res.loopWrapped, false);
  res = await send('NEXT_CLL');
  assert.strictEqual(res.currentLoopId, 'S1');
  assert.strictEqual(res.loopWrapped, true, 'tail->next == head');
  section('circular linked list');

  // 5. Queue FIFO + remove by position
  await send('ENQUEUE|S1');
  await send('ENQUEUE|S2');
  res = await send('ENQUEUE|S3');
  res = await send('REM_QUEUE|1');
  assert.strictEqual(ids(res.queue), 'S1,S3', 'middle of queue removed');
  res = await send('REM_QUEUE|9');
  assert.strictEqual(res.ok, false, 'out-of-range position');
  res = await send('DEQUEUE');
  assert.strictEqual(res.activeTrack.id, 'S1', 'FIFO');
  res = await send('DEQUEUE');
  assert.strictEqual(res.activeTrack.id, 'S3');
  assert.strictEqual(res.queue.length, 0);
  section('linked queue');

  // 6. History stack + undo restores playlist entry at original position
  res = await send('POP_HIST');
  assert.strictEqual(res.activeTrack.id, 'S3', 'LIFO');
  res = await send('UNDO');
  assert.strictEqual(res.ok, true);
  assert.strictEqual(ids(res.playlist), 'S1,S2,S3', 'S2 restored to its original middle position');
  section('history stack + undo');

  // 7. Delete from library cascades; undo restores position AND memberships; redo
  res = await send('DEL_LIB|S1');
  assert.strictEqual(res.ok, true);
  assert.strictEqual(ids(res.library), 'S2,S3');
  assert.ok(!ids(res.playlist).includes('S1') && !ids(res.loopList).includes('S1'), 'removed everywhere');
  res = await send('UNDO');
  assert.strictEqual(ids(res.library), 'S1,S2,S3', 'restored at head (original index 0)');
  assert.ok(ids(res.playlist).startsWith('S1'), 'playlist membership restored at its position');
  assert.ok(ids(res.loopList).includes('S1'), 'loop membership restored');
  assert.strictEqual(res.counts.redo, 1);
  res = await send('REDO');
  assert.strictEqual(ids(res.library), 'S2,S3', 'redo deletes again');
  assert.strictEqual(res.counts.redo, 0);
  res = await send('UNDO');
  assert.strictEqual(res.library.length, 3);
  await send('DEL_LIB|S3');
  res = await send('UNDO');
  res = await send('DEL_LIB|S2');
  assert.strictEqual(res.counts.redo, 0, 'a new action clears the redo stack');
  await send('UNDO');
  section('delete cascade, undo, redo');

  // 8. Play counts + max-heap
  await send('PUSH_HIST|S2');
  await send('PUSH_HIST|S2');
  await send('PUSH_HIST|S2');
  await send('PUSH_HIST|S3');
  res = await send('TOP_PLAYED|2');
  assert.strictEqual(res.topPlayed[0].id, 'S2');
  assert.ok(res.topPlayed[0].plays >= 3);
  assert.strictEqual(res.topPlayed.length, 2);
  for (let i = 1; i < res.heap.length; i++) {
    assert.ok(res.heap[Math.floor((i - 1) / 2)].plays >= res.heap[i].plays, 'heap property parent >= child');
  }
  section('play counts + max-heap');

  // 9. Merge sort (stable, both directions, numeric fields)
  await send('ADD_LIB|S4|apple|Kairo|Matrix|1:00|');
  await send('ADD_LIB|S5|Zulu|Aether|Horizon|10:00|');
  res = await send('SORT_LIB|title|asc');
  assert.deepStrictEqual(res.library.map((s) => s.title.toLowerCase()), [...res.library.map((s) => s.title.toLowerCase())].sort());
  res = await send('SORT_LIB|duration|desc');
  assert.strictEqual(res.library[0].id, 'S5', '10:00 is longest (numeric, not string compare)');
  res = await send('SORT_LIB|artist|asc');
  assert.deepStrictEqual(ids(res.library).split(',').slice(0, 2).sort(), ['S2', 'S5'], 'Aether first');
  assert.ok(res.sortStats.comparisons > 0);
  res = await send('ADD_LIB|S6|After sort|X|Y|1:00|');
  assert.strictEqual(res.library[res.library.length - 1].id, 'S6', 'tail pointer fixed after sort');
  section('merge sort on SLL');

  // 10. BST grouping
  res = await send('GROUP_BY|artist');
  const keys = res.groups.items.map((g) => g.key);
  assert.deepStrictEqual(keys, [...keys].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase())), 'in-order = alphabetical');
  assert.strictEqual(res.groups.items.find((g) => g.key === 'Kairo').count, 2);
  assert.ok(res.groups.height >= 1 && res.groups.height <= res.groups.nodes);
  res = await send('GROUP_BY|album');
  assert.ok(res.groups.items.some((g) => g.key === 'Matrix'));
  section('binary search tree grouping');

  // 11. Playlist collection (list of lists), shuffle, move
  res = await send('PL_CREATE|Gym');
  assert.strictEqual(res.activePlaylist, 'Gym');
  assert.strictEqual(res.playlist.length, 0);
  res = await send('PL_CREATE|gym');
  assert.strictEqual(res.ok, false, 'names are unique, case-insensitive');
  for (const id of ['S1', 'S2', 'S3', 'S4', 'S5']) await send(`ADD_PL|${id}`);
  res = await send('MOVE_PL|S5|0');
  assert.strictEqual(ids(res.playlist), 'S5,S1,S2,S3,S4');
  res = await send('MOVE_PL|S5|4');
  assert.strictEqual(ids(res.playlist), 'S1,S2,S3,S4,S5');
  res = await send('SHUFFLE_PL');
  assert.deepStrictEqual(res.playlist.map((s) => s.id).sort(), ['S1', 'S2', 'S3', 'S4', 'S5'], 'shuffle keeps every node');
  res = await send('REM_PL|S3');
  res = await send('PL_SWITCH|My Playlist');
  assert.strictEqual(res.playlist.length, 3, 'playlists are independent');
  res = await send('UNDO');
  res = await send('PL_SWITCH|Gym');
  assert.ok(ids(res.playlist).includes('S3'), 'undo restored into the right playlist');
  res = await send('PL_RENAME|Gym|Workout');
  assert.strictEqual(res.activePlaylist, 'Workout');
  res = await send('DEL_LIB|S4');
  res = await send('PL_SWITCH|Workout');
  assert.ok(!ids(res.playlist).includes('S4'), 'library delete removes from every playlist');
  await send('UNDO');
  res = await send('PL_DELETE|Workout');
  assert.strictEqual(res.activePlaylist, 'My Playlist');
  res = await send('PL_DELETE|My Playlist');
  assert.strictEqual(res.ok, false, 'cannot delete the last playlist');
  section('playlist collection, move, shuffle');

  // 12. Save / Load round trip
  await send('PL_CREATE|Chill');
  await send('ADD_PL|S2');
  await send('ENQUEUE|S5');
  const file = path.join(os.tmpdir(), `hn-test-${process.pid}.hnl`);
  const before = await send('GET_STATE');
  res = await send(`SAVE|${file}`);
  assert.strictEqual(res.ok, true);
  await send('RESET_ALL');
  res = await send(`LOAD|${file}`);
  assert.strictEqual(res.ok, true);
  assert.strictEqual(ids(res.library), ids(before.library), 'library order restored');
  assert.deepStrictEqual(res.library.map((s) => s.plays), before.library.map((s) => s.plays), 'play counts restored');
  assert.deepStrictEqual(res.playlists.map((p) => [p.name, p.count]), before.playlists.map((p) => [p.name, p.count]));
  assert.strictEqual(res.activePlaylist, 'Chill');
  assert.strictEqual(ids(res.loopList), ids(before.loopList));
  assert.strictEqual(res.currentLoopId, before.currentLoopId);
  assert.strictEqual(ids(res.queue), ids(before.queue));
  assert.strictEqual(ids(res.history), ids(before.history), 'history stack order restored');
  fs.unlinkSync(file);
  res = await send(`LOAD|${file}`);
  assert.strictEqual(res.ok, false, 'missing file reported, not crash');
  section('save / load round trip');

  // 13. Field escaping survives tabs, backslashes and quotes
  await send('ADD_LIB|S7|Tab\there "quoted" \\back|Ar|Al|1:00|');
  const file2 = path.join(os.tmpdir(), `hn-test2-${process.pid}.hnl`);
  await send(`SAVE|${file2}`);
  res = await send(`LOAD|${file2}`);
  assert.strictEqual(res.library.find((s) => s.id === 'S7').title, 'Tab\there "quoted" \\back');
  fs.unlinkSync(file2);
  section('escaping in save file + JSON');

  // 14. Hash table rehashing with many songs
  for (let i = 0; i < 200; i++) await send(`ADD_LIB|BULK-${i}|Song ${i}|Artist ${i % 7}|Album ${i % 11}|${1 + (i % 5)}:0${i % 10}|`);
  res = await send('HASH_INFO');
  assert.ok(res.hashInfo.rehashes >= 1, 'table grew');
  assert.ok(res.hashInfo.loadFactor <= 0.75, 'load factor kept under 0.75');
  assert.strictEqual(res.hashBuckets.flat().length, res.library.length, 'every song indexed exactly once');
  res = await send('FIND_ID|BULK-123');
  assert.strictEqual(res.hashLookup.found.title, 'Song 123');
  res = await send('SORT_LIB|plays|desc');
  assert.strictEqual(res.library.length, res.hashInfo.size);
  section('hash rehashing at scale');

  // 15. No memory leaks: everything returns to baseline after RESET_ALL
  res = await send('RESET_ALL');
  assert.strictEqual(res.mem.liveNodes, base.liveNodes, `leaked nodes: ${res.mem.liveNodes - base.liveNodes}`);
  assert.strictEqual(res.mem.liveArrays, base.liveArrays, `leaked arrays: ${res.mem.liveArrays - base.liveArrays}`);
  assert.ok(res.mem.totalAllocs > 500, 'many allocations happened during the test');
  section(`no leaks (${res.mem.totalAllocs} allocations, all freed)`);

  res = await send('BOGUS');
  assert.strictEqual(res.ok, false);

  await send('EXIT');
  console.log(`ALL_DSA_ENGINE_TESTS_PASSED (${sections} sections)`);
}

runTests().catch((err) => {
  console.error('TEST_FAILED:', err);
  proc.kill();
  process.exit(1);
});
