import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, ArrowLeftRight, CornerLeftUp, FolderOpen, RotateCcw, Search, Trash2 } from 'lucide-react';
import { DsTag, PageTitle, PrimaryPill, SecondaryPill, Segmented, Stat } from '@/components/bits';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { usePlayer } from '@/state/player-context';

const MAX_NODES = 12;

const POINTER_COLORS = {
  head: 'bg-[#30d158] text-black',
  tail: 'bg-[#ff9f0a] text-black',
  current: 'bg-accent-red text-snow',
  front: 'bg-[#30d158] text-black',
  rear: 'bg-[#ff9f0a] text-black',
  top: 'bg-[#64d2ff] text-black'
};

function PointerTag({ name }) {
  return <span className={cn('rounded px-1.5 py-[1px] font-mono text-[10px] font-semibold', POINTER_COLORS[name])}>{name}</span>;
}

function NodeBox({ song, highlight, small }) {
  return (
    <div
      className={cn(
        'shrink-0 rounded-lg border bg-white/[0.04] px-2.5 py-1.5 transition-colors',
        small ? 'w-[118px]' : 'w-[132px]',
        highlight ? 'border-accent-red bg-accent-red/10' : 'border-white/12'
      )}
    >
      <div className="truncate font-mono text-[10px] text-white/40">{song.id}</div>
      <div className="truncate text-[12px] font-medium">{song.title}</div>
    </div>
  );
}

/** Horizontal pointer chain for SLL / DLL / CLL / Queue */
function NodeChain({ title, tag, nodes, kind, pointers = {}, empty }) {
  const shown = nodes.slice(0, MAX_NODES);
  const hidden = nodes.length - shown.length;
  const labelsAt = (i) => Object.entries(pointers).filter(([, idx]) => idx === i).map(([name]) => name);
  const Arrow = kind === 'dll' ? ArrowLeftRight : ArrowRight;

  return (
    <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="text-[13px] font-semibold">{title}</div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] tabular-nums text-white/40">{nodes.length} nodes</span>
          <DsTag>{tag}</DsTag>
        </div>
      </div>
      {nodes.length === 0 ? (
        <div className="flex items-center gap-2 py-3 font-mono text-[12px] text-white/35">
          {kind === 'queue' ? 'front = rear = NULL' : 'head = NULL'} <span className="font-sans">· {empty}</span>
        </div>
      ) : (
        <div className="flex items-end gap-1.5 overflow-x-auto pb-1 pt-1">
          {kind === 'dll' && <span className="mb-3 shrink-0 font-mono text-[11px] text-white/30">NULL ←</span>}
          {shown.map((s, i) => (
            <React.Fragment key={`${s.id}-${i}`}>
              <div className="flex shrink-0 flex-col items-center gap-1">
                <div className="flex h-4 gap-1">
                  {labelsAt(i).map((n) => (
                    <PointerTag key={n} name={n} />
                  ))}
                </div>
                <NodeBox song={s} highlight={labelsAt(i).includes('current')} />
              </div>
              {i < shown.length - 1 && <Arrow className="mb-3 h-4 w-4 shrink-0 text-white/35" />}
            </React.Fragment>
          ))}
          {hidden > 0 && <span className="mb-3 shrink-0 px-1 text-[11px] text-white/40">→ … +{hidden} more</span>}
          {kind === 'cll' ? (
            <span className="mb-2 flex shrink-0 items-center gap-1 rounded-md border border-dashed border-accent-red/50 px-2 py-1 font-mono text-[10px] text-accent-red">
              <CornerLeftUp className="h-3.5 w-3.5" /> tail→next = head
            </span>
          ) : (
            <span className="mb-3 shrink-0 font-mono text-[11px] text-white/30">→ NULL</span>
          )}
        </div>
      )}
    </div>
  );
}

function StackColumn({ title, items, render, empty }) {
  const shown = items.slice(0, 8);
  return (
    <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="text-[13px] font-semibold">{title}</div>
        <DsTag>Linked Stack · LIFO</DsTag>
      </div>
      {items.length === 0 ? (
        <div className="py-3 font-mono text-[12px] text-white/35">top = NULL · {empty}</div>
      ) : (
        <div className="space-y-1">
          {shown.map((it, i) => (
            <div key={i} className="flex items-center gap-2">
              <span className="w-9 shrink-0 text-right">{i === 0 && <PointerTag name="top" />}</span>
              <div className={cn('min-w-0 flex-1 rounded-md border px-2.5 py-1 text-[12px]', i === 0 ? 'border-[#64d2ff]/60 bg-[#64d2ff]/10' : 'border-white/10 bg-white/[0.03]')}>
                {render(it)}
              </div>
            </div>
          ))}
          {items.length > shown.length && <div className="pl-11 text-[11px] text-white/35">… +{items.length - shown.length} more</div>}
          <div className="pl-11 font-mono text-[10px] text-white/30">↓ NULL</div>
        </div>
      )}
    </div>
  );
}

/* ───────────── Live structures ───────────── */

function LiveTab() {
  const p = usePlayer();
  const s = p.appState || {};
  const idx = (rows, id) => (id ? rows.findIndex((r) => r.id === id) : -1);
  const lib = s.library || [];
  const pl = s.playlist || [];
  const loop = s.loopList || [];
  const q = s.queue || [];

  return (
    <div className="space-y-4">
      <NodeChain
        title="Master Library"
        tag="Singly Linked List"
        kind="sll"
        nodes={lib}
        pointers={{ head: lib.length ? 0 : -1, tail: lib.length - 1 }}
        empty="add songs to see nodes"
      />
      <NodeChain
        title={`Playlist: ${p.activePlaylist}`}
        tag="Doubly Linked List"
        kind="dll"
        nodes={pl}
        pointers={{ head: pl.length ? 0 : -1, tail: pl.length - 1, current: idx(pl, s.currentPlaylistId) }}
        empty="add songs to this playlist"
      />
      <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="text-[13px] font-semibold">Playlist Collection</div>
          <DsTag>List of Lists · SLL of DLLs</DsTag>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {(s.playlists || []).map((pp, i, arr) => (
            <React.Fragment key={pp.name}>
              <div className={cn('rounded-lg border px-2.5 py-1.5 text-[12px]', pp.active ? 'border-accent-red bg-accent-red/10' : 'border-white/12 bg-white/[0.04]')}>
                <div className="font-medium">{pp.name}</div>
                <div className="font-mono text-[10px] text-white/40">DLL · {pp.count} nodes</div>
              </div>
              {i < arr.length - 1 && <ArrowRight className="h-4 w-4 text-white/35" />}
            </React.Fragment>
          ))}
          <span className="font-mono text-[11px] text-white/30">→ NULL</span>
        </div>
      </div>
      <NodeChain
        title="Repeat Loop"
        tag="Circular Linked List"
        kind="cll"
        nodes={loop}
        pointers={{ head: loop.length ? 0 : -1, tail: loop.length - 1, current: idx(loop, s.currentLoopId) }}
        empty="add songs to the Repeat Loop"
      />
      <NodeChain title="Up Next" tag="Linked Queue · FIFO" kind="queue" nodes={q} pointers={{ front: q.length ? 0 : -1, rear: q.length - 1 }} empty="queue songs with Play Next" />
      <div className="grid gap-4 xl:grid-cols-3">
        <StackColumn title="Recently Played" items={s.history || []} empty="play a song" render={(x) => <span className="truncate">{x.title}</span>} />
        <StackColumn
          title="Undo Stack"
          items={s.undoStack || []}
          empty="delete or remove a song"
          render={(x) => (
            <span className="flex min-w-0 gap-2">
              <span className="shrink-0 font-mono text-[10px] text-accent-red">{x.actionType}</span>
              <span className="truncate">{x.song.title}</span>
            </span>
          )}
        />
        <StackColumn
          title="Redo Stack"
          items={s.redoStack || []}
          empty="undo something"
          render={(x) => (
            <span className="flex min-w-0 gap-2">
              <span className="shrink-0 font-mono text-[10px] text-[#64d2ff]">{x.actionType}</span>
              <span className="truncate">{x.song.title}</span>
            </span>
          )}
        />
      </div>
    </div>
  );
}

/* ───────────── Hash table ───────────── */

function HashTab() {
  const p = usePlayer();
  const [buckets, setBuckets] = useState([]);
  const [lookupId, setLookupId] = useState('');
  const [lookup, setLookup] = useState(null);
  const info = p.appState?.hashInfo;

  useEffect(() => {
    p.query('HASH_INFO').then((res) => res?.hashBuckets && setBuckets(res.hashBuckets));
  }, [p.libraryVersion]);

  const doLookup = async (e) => {
    e.preventDefault();
    if (!lookupId.trim()) return;
    const res = await p.query(`FIND_ID|${lookupId.trim()}`);
    if (res?.hashLookup) setLookup(res.hashLookup);
  };

  return (
    <div className="space-y-4">
      {info && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
          <Stat label="Capacity" value={info.capacity} hint="buckets" />
          <Stat label="Entries" value={info.size} />
          <Stat label="Load factor" value={info.loadFactor.toFixed(2)} hint="rehash at > 0.75" />
          <Stat label="Used buckets" value={info.usedBuckets} />
          <Stat label="Longest chain" value={info.longestChain} />
          <Stat label="Rehashes" value={info.rehashes} hint="capacity × 2 each" />
        </div>
      )}

      <form onSubmit={doLookup} className="flex items-center gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
        <Search className="h-4 w-4 text-white/40" />
        <Input value={lookupId} onChange={(e) => setLookupId(e.target.value)} placeholder="Look up a song ID, e.g. TRK-001" className="max-w-xs" />
        <PrimaryPill type="submit">Find (O(1))</PrimaryPill>
        {lookup && (
          <span className="ml-2 text-[12px] text-white/60">
            djb2(<span className="font-mono">{lookup.id}</span>) % {info?.capacity} = bucket <b className="text-accent-red">{lookup.bucket}</b> · {lookup.probes} probe
            {lookup.probes === 1 ? '' : 's'} · {lookup.found ? <span className="text-[#30d158]">found “{lookup.found.title}”</span> : <span className="text-[#ff6961]">not found</span>}
          </span>
        )}
      </form>

      <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="text-[13px] font-semibold">Buckets</div>
          <DsTag>Separate chaining · insert at chain head</DsTag>
        </div>
        <div className="grid gap-1 font-mono text-[11px] lg:grid-cols-2">
          {buckets.map((chain, i) => (
            <div key={i} className={cn('flex min-w-0 items-center gap-1.5 rounded px-1.5 py-1', lookup?.bucket === i ? 'bg-accent-red/12' : chain.length ? 'bg-white/[0.03]' : '')}>
              <span className="w-7 shrink-0 text-right text-white/35">[{i}]</span>
              {chain.length === 0 ? (
                <span className="text-white/20">NULL</span>
              ) : (
                <div className="flex min-w-0 items-center gap-1 overflow-hidden">
                  {chain.map((e, k) => (
                    <React.Fragment key={e.id}>
                      <span
                        className={cn('shrink-0 rounded border px-1.5 py-0.5', lookup?.id === e.id ? 'border-accent-red text-accent-red' : 'border-white/12 text-white/75')}
                        title={e.title}
                      >
                        {e.id}
                      </span>
                      {k < chain.length - 1 && <ArrowRight className="h-3 w-3 shrink-0 text-white/30" />}
                    </React.Fragment>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ───────────── BST ───────────── */

function layoutTree(root) {
  const nodes = [];
  const edges = [];
  let x = 0;
  const walk = (n, depth, parent) => {
    if (!n) return;
    walk(n.left, depth + 1, null);
    const me = { key: n.key, count: n.count, x: x++, depth };
    nodes.push(me);
    walk(n.right, depth + 1, null);
    n._pos = me;
  };
  walk(root, 0, null);
  const link = (n) => {
    if (!n) return;
    if (n.left) edges.push([n._pos, n.left._pos]);
    if (n.right) edges.push([n._pos, n.right._pos]);
    link(n.left);
    link(n.right);
  };
  link(root);
  return { nodes, edges };
}

function TreeSvg({ nodes, edges, labelOf, sub }) {
  const COL = 92;
  const ROW = 64;
  const width = Math.max(1, nodes.length) * COL;
  const depth = nodes.reduce((m, n) => Math.max(m, n.depth), 0);
  const height = (depth + 1) * ROW + 20;
  const cx = (n) => n.x * COL + COL / 2;
  const cy = (n) => n.depth * ROW + 26;
  return (
    <div className="overflow-x-auto rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
      <svg width={width} height={height} className="block">
        {edges.map(([a, b], i) => (
          <line key={i} x1={cx(a)} y1={cy(a)} x2={cx(b)} y2={cy(b)} stroke="currentColor" className="text-white/20" strokeWidth="1.5" />
        ))}
        {nodes.map((n, i) => (
          <g key={i} transform={`translate(${cx(n)},${cy(n)})`}>
            <rect x={-40} y={-17} width={80} height={34} rx={9} className="fill-elevated stroke-accent-red" strokeWidth="1.2" />
            <text textAnchor="middle" y={-2} className="fill-white text-[11px] font-semibold">
              {labelOf(n).length > 11 ? labelOf(n).slice(0, 10) + '…' : labelOf(n)}
            </text>
            <text textAnchor="middle" y={11} className="fill-white/45 font-mono text-[9px]">
              {sub(n)}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

function BstTab() {
  const p = usePlayer();
  const [field, setField] = useState('artist');
  const [data, setData] = useState(null);

  useEffect(() => {
    p.query(`GROUP_BY|${field}`).then((res) => res?.groups && setData(res.groups));
  }, [field, p.libraryVersion]);

  const layout = useMemo(() => (data?.tree ? layoutTree(JSON.parse(JSON.stringify(data.tree))) : { nodes: [], edges: [] }), [data]);
  const n = data?.nodes || 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented value={field} onChange={setField} options={[['artist', 'Key: Artist'], ['album', 'Key: Album']]} />
        <DsTag>insert O(h) · in-order traversal = sorted groups</DsTag>
      </div>
      {data && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="BST nodes" value={n} hint={`unique ${field}s`} />
          <Stat label="Height" value={data.height} hint={n > 0 ? `best possible ${Math.ceil(Math.log2(n + 1))}` : ''} />
          <Stat label="Key comparisons" value={data.comparisons} />
          <Stat label="In-order" value={data.items.length ? `${data.items[0].key.slice(0, 8)} → …` : '—'} hint="alphabetical" />
        </div>
      )}
      {layout.nodes.length === 0 ? (
        <div className="rounded-xl border border-white/[0.06] p-8 text-center text-[13px] text-white/40">Add songs to build the tree.</div>
      ) : (
        <TreeSvg nodes={layout.nodes} edges={layout.edges} labelOf={(x) => x.key} sub={(x) => `${x.count} song${x.count === 1 ? '' : 's'}`} />
      )}
    </div>
  );
}

/* ───────────── Heap ───────────── */

function HeapTab() {
  const p = usePlayer();
  const [heap, setHeap] = useState([]);

  useEffect(() => {
    p.query('TOP_PLAYED|10').then((res) => res && setHeap(res.heap || []));
  }, [p.libraryVersion, p.counts.history]);

  const layout = useMemo(() => {
    const nodes = heap.map((h, i) => {
      const level = Math.floor(Math.log2(i + 1));
      const posInLevel = i - (2 ** level - 1);
      return { ...h, i, level, posInLevel };
    });
    const maxLevel = nodes.reduce((m, n) => Math.max(m, n.level), 0);
    const slots = 2 ** maxLevel;
    const placed = nodes.map((n) => ({ ...n, x: ((n.posInLevel + 0.5) * slots) / 2 ** n.level - 0.5, depth: n.level }));
    const edges = placed.filter((n) => n.i > 0).map((n) => [placed[Math.floor((n.i - 1) / 2)], n]);
    return { nodes: placed, edges };
  }, [heap]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-[12px] text-white/50">
        <DsTag>Array-backed binary max-heap</DsTag>
        <span>parent(i) = (i−1)/2 · left = 2i+1 · right = 2i+2 · key = play count</span>
      </div>
      {heap.length === 0 ? (
        <div className="rounded-xl border border-white/[0.06] p-8 text-center text-[13px] text-white/40">Play some songs — only songs with plays &gt; 0 go into the heap.</div>
      ) : (
        <>
          <TreeSvg nodes={layout.nodes} edges={layout.edges} labelOf={(x) => x.title} sub={(x) => `[${x.i}] plays ${x.plays}`} />
          <div className="overflow-x-auto rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
            <div className="mb-2 text-[12px] font-semibold">Underlying array (after heapify)</div>
            <div className="flex gap-1 font-mono text-[11px]">
              {heap.map((h, i) => (
                <div key={i} className="w-[86px] shrink-0 rounded border border-white/12 bg-white/[0.03] p-1.5 text-center">
                  <div className="text-white/35">[{i}]</div>
                  <div className="truncate text-white/80">{h.title}</div>
                  <div className="text-accent-red">{h.plays}</div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/* ───────────── Merge sort ───────────── */

function SortTab() {
  const p = usePlayer();
  const [runs, setRuns] = useState([]);
  const n = p.allLibrary.length;

  const run = async (field, dir) => {
    const res = await p.sortLibrary(field, dir);
    if (res?.sortStats) setRuns((r) => [res.sortStats, ...r].slice(0, 8));
  };

  const nlogn = n > 1 ? Math.round(n * Math.log2(n)) : 0;

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
        <div className="mb-1 text-[13px] font-semibold">Merge Sort on the library SLL</div>
        <p className="mb-3 text-[12px] text-white/50">
          Split with slow/fast pointers, sort both halves recursively, merge by relinking <span className="font-mono">next</span> pointers. No array copy, stable, O(N log N).
        </p>
        <div className="flex flex-wrap gap-2">
          {['title', 'artist', 'album', 'duration', 'plays'].map((f) => (
            <React.Fragment key={f}>
              <SecondaryPill onClick={() => run(f, 'asc')}>{f} ↑</SecondaryPill>
              <SecondaryPill onClick={() => run(f, 'desc')}>{f} ↓</SecondaryPill>
            </React.Fragment>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <Stat label="N (songs)" value={n} />
        <Stat label="N·log₂N" value={nlogn} hint="merge sort bound" />
        <Stat label="N²" value={n * n} hint="bubble / insertion worst case" />
      </div>
      {runs.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-white/[0.06]">
          <table className="w-full text-[12px]">
            <thead className="bg-white/[0.04] text-left text-white/45">
              <tr>
                <th className="px-3 py-2 font-medium">Field</th>
                <th className="px-3 py-2 font-medium">Order</th>
                <th className="px-3 py-2 font-medium">N</th>
                <th className="px-3 py-2 font-medium">Comparisons</th>
                <th className="px-3 py-2 font-medium">vs N·log₂N</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((r, i) => {
                const bound = r.n > 1 ? r.n * Math.log2(r.n) : 1;
                return (
                  <tr key={i} className="border-t border-white/[0.05]">
                    <td className="px-3 py-1.5">{r.field}</td>
                    <td className="px-3 py-1.5">{r.ascending ? 'A → Z' : 'Z → A'}</td>
                    <td className="px-3 py-1.5 tabular-nums">{r.n}</td>
                    <td className="px-3 py-1.5 tabular-nums">{r.comparisons}</td>
                    <td className="px-3 py-1.5 tabular-nums text-white/55">{((r.comparisons / bound) * 100).toFixed(0)}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ───────────── Complexity table ───────────── */

const COMPLEXITY = [
  ['Library', 'Singly Linked List + Hash', 'Add song', 'O(1) avg', 'tail pointer + hash duplicate check'],
  ['Library', 'Hash Table', 'Find by ID / update', 'O(1) avg', 'djb2 % capacity, walk chain'],
  ['Library', 'Singly Linked List', 'Delete song', 'O(N)', 'needs predecessor to unlink'],
  ['Library', 'Singly Linked List', 'Search text', 'O(N)', 'linear traversal'],
  ['Library', 'Merge Sort', 'Sort by field', 'O(N log N)', 'stable, relinks nodes'],
  ['Artists / Albums', 'Binary Search Tree', 'Group', 'O(N log N) avg', 'O(N²) if keys arrive sorted'],
  ['Top Songs', 'Max-Heap', 'Top k played', 'O(N + k log N)', 'heapify + extract-max'],
  ['Playlist', 'Doubly Linked List', 'Append', 'O(1)', 'tail->next = node'],
  ['Playlist', 'Doubly Linked List', 'Next / Previous', 'O(1)', 'current->next / ->prev'],
  ['Playlist', 'Doubly Linked List', 'Remove / move', 'O(N)', 'find node, relink'],
  ['Playlist', 'Fisher–Yates', 'Shuffle', 'O(N)', 'pointer array + relink'],
  ['Playlists', 'List of Lists', 'Create / switch', 'O(P)', 'P = number of playlists'],
  ['Repeat Loop', 'Circular Linked List', 'Next (wrap)', 'O(1)', 'tail->next == head'],
  ['Up Next', 'Linked Queue', 'Enqueue / dequeue', 'O(1)', 'rear / front pointers'],
  ['History', 'Linked Stack', 'Push / pop', 'O(1)', 'top pointer'],
  ['Undo / Redo', 'Two Linked Stacks', 'Undo / redo', 'O(1) pop + O(N) restore', 'restore position & memberships'],
  ['Save / Load', 'File I/O', 'Serialize all', 'O(N)', 'tab-separated text, atomic rename']
];

function ComplexityTab() {
  return (
    <div className="overflow-hidden rounded-xl border border-white/[0.06]">
      <table className="w-full text-[12px]">
        <thead className="bg-white/[0.04] text-left text-white/45">
          <tr>
            <th className="px-3 py-2 font-medium">Feature</th>
            <th className="px-3 py-2 font-medium">Data structure / algorithm</th>
            <th className="px-3 py-2 font-medium">Operation</th>
            <th className="px-3 py-2 font-medium">Time</th>
            <th className="px-3 py-2 font-medium">How</th>
          </tr>
        </thead>
        <tbody>
          {COMPLEXITY.map((r, i) => (
            <tr key={i} className="border-t border-white/[0.05] odd:bg-white/[0.015]">
              <td className="px-3 py-1.5 text-white/70">{r[0]}</td>
              <td className="px-3 py-1.5 font-medium">{r[1]}</td>
              <td className="px-3 py-1.5">{r[2]}</td>
              <td className="px-3 py-1.5 font-mono text-accent-red">{r[3]}</td>
              <td className="px-3 py-1.5 text-white/50">{r[4]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ───────────── Memory & trace ───────────── */

function MemoryTab() {
  const p = usePlayer();
  const mem = p.appState?.mem;
  return (
    <div className="space-y-4">
      {mem && (
        <div className="grid grid-cols-3 gap-3">
          <Stat label="Live nodes" value={mem.liveNodes} hint="every new Node(...) minus delete" />
          <Stat label="Total allocations" value={mem.totalAllocs} hint="since engine start" />
          <Stat label="Live arrays" value={mem.liveArrays} hint="hash buckets (+ temp arrays)" />
        </div>
      )}
      <p className="text-[12px] text-white/50">
        Each node struct embeds a counter that goes up in its constructor and down in its destructor. After <span className="font-mono">RESET_ALL</span> live nodes return to
        1 (the default playlist header) and live arrays to 1 (the hash bucket array) — proof that nothing leaks. The automated test checks exactly this.
      </p>
      <div className="flex flex-wrap gap-2">
        <SecondaryPill onClick={() => window.hypernode.openDataDir()}>
          <FolderOpen className="h-4 w-4" /> Open data folder
        </SecondaryPill>
        <SecondaryPill onClick={p.resetEverything} className="text-[#ff6961]">
          <Trash2 className="h-4 w-4" /> Reset all structures
        </SecondaryPill>
      </div>

      <div className="overflow-hidden rounded-xl border border-white/[0.06]">
        <div className="flex items-center justify-between bg-white/[0.04] px-3 py-2 text-[12px]">
          <span className="font-semibold">Engine trace (latest first)</span>
          <button onClick={p.clearTrace} className="flex cursor-pointer items-center gap-1 text-white/45 hover:text-white">
            <RotateCcw className="h-3 w-3" /> Clear
          </button>
        </div>
        <div className="max-h-[360px] overflow-y-auto">
          {p.traceLog.length === 0 ? (
            <div className="p-4 text-center text-[12px] text-white/35">No operations yet.</div>
          ) : (
            p.traceLog.map((t, i) => (
              <div key={i} className="grid grid-cols-[70px_150px_1fr_110px] items-center gap-3 border-t border-white/[0.04] px-3 py-1.5 text-[11px]">
                <span className="font-mono text-white/35">{t.time}</span>
                <span className="truncate font-mono text-white/70">{t.cmd}</span>
                <span className="min-w-0">
                  <span className="block truncate font-mono text-white/80">{t.operation}</span>
                  <span className={cn('block truncate', t.ok ? 'text-white/40' : 'text-[#ff6961]')}>{t.message}</span>
                </span>
                <span className="truncate text-right font-mono text-accent-red">{t.complexity}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

const TABS = [
  ['live', 'Live Structures'],
  ['hash', 'Hash Table'],
  ['bst', 'BST'],
  ['heap', 'Max-Heap'],
  ['sort', 'Merge Sort'],
  ['complexity', 'Complexity'],
  ['memory', 'Memory & Trace']
];

export default function DsaLab() {
  const [tab, setTab] = useState('live');
  return (
    <div>
      <PageTitle sub={<span>Every action in the app runs on hand-written C++ data structures. This page shows them live.</span>}>Under the Hood</PageTitle>
      <Segmented className="mb-5" value={tab} onChange={setTab} options={TABS} />
      <div key={tab} className="animate-fade-up">
        {tab === 'live' && <LiveTab />}
        {tab === 'hash' && <HashTab />}
        {tab === 'bst' && <BstTab />}
        {tab === 'heap' && <HeapTab />}
        {tab === 'sort' && <SortTab />}
        {tab === 'complexity' && <ComplexityTab />}
        {tab === 'memory' && <MemoryTab />}
      </div>
    </div>
  );
}
