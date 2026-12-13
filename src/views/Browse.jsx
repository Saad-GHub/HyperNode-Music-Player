import React, { useEffect, useState } from 'react';
import { ChevronLeft, Disc3, Mic2, Star } from 'lucide-react';
import { Artwork, Mosaic } from '@/components/artwork';
import { DsTag, EmptyState, PageTitle, PrimaryPill, SecondaryPill } from '@/components/bits';
import CollectionHeader from '@/components/CollectionHeader';
import { PlayFill } from '@/components/icons';
import TrackTable from '@/components/TrackTable';
import { plural, songsLabel } from '@/lib/format';
import { cn } from '@/lib/utils';
import { usePlayer } from '@/state/player-context';
import { AlbumCard } from '@/views/ListenNow';

// Artists / Albums: the C++ engine builds a Binary Search Tree keyed by the
// field and returns its in-order traversal (alphabetical groups).
export function BrowseView({ field }) {
  const p = usePlayer();
  const [data, setData] = useState(null);
  const [selected, setSelected] = useState(null);
  const libVersion = p.libraryVersion;

  useEffect(() => {
    let alive = true;
    p.query(`GROUP_BY|${field}`).then((res) => alive && res?.groups && setData(res.groups));
    return () => {
      alive = false;
    };
  }, [field, libVersion]);

  useEffect(() => setSelected(null), [field]);

  const isArtist = field === 'artist';
  const Icon = isArtist ? Mic2 : Disc3;
  const groups = data?.items || [];
  const group = selected ? groups.find((g) => g.key === selected) : null;

  if (group) {
    return (
      <div>
        <button onClick={() => setSelected(null)} className="mb-4 flex cursor-pointer items-center gap-1 text-[13px] text-accent-red hover:underline">
          <ChevronLeft className="h-4 w-4" /> {isArtist ? 'Artists' : 'Albums'}
        </button>
        <CollectionHeader
          cover={
            isArtist ? (
              <Artwork song={group.songs[0]} className="h-[180px] w-[180px] shadow-2xl shadow-black/30" rounded="rounded-full" glyphClass="h-14 w-14" />
            ) : (
              <Mosaic songs={group.songs} className="h-[180px] w-[180px] shadow-2xl shadow-black/30" />
            )
          }
          kind={isArtist ? 'Artist' : 'Album'}
          title={group.key}
          tag="BST node · linked list of songs"
          rows={group.songs}
        >
          <PrimaryPill onClick={() => p.playFromLibrary(group.songs[0])}>
            <PlayFill className="h-3.5 w-3.5" /> Play
          </PrimaryPill>
          <SecondaryPill onClick={() => group.songs.forEach((s) => p.playNext(s, true))}>Queue All</SecondaryPill>
        </CollectionHeader>
        <TrackTable
          rows={group.songs}
          currentId={p.activeTrack?.id}
          isPlaying={p.isPlaying}
          onPlay={p.playFromLibrary}
          showAlbum={isArtist}
          onMenu={(s, x, y) => p.openMenuAt(x, y, p.libraryMenu(s))}
        />
      </div>
    );
  }

  return (
    <div>
      <PageTitle
        sub={
          <>
            <span>{plural(groups.length, isArtist ? 'artist' : 'album')}</span>
            {data && (
              <DsTag>
                BST · {data.nodes} nodes · height {data.height} · {data.comparisons} comparisons
              </DsTag>
            )}
          </>
        }
      >
        {isArtist ? 'Artists' : 'Albums'}
      </PageTitle>

      {groups.length === 0 ? (
        <EmptyState icon={Icon} title={`No ${isArtist ? 'Artists' : 'Albums'}`} text="Add some music to your library first." />
      ) : (
        <div className="grid animate-fade-up grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-x-5 gap-y-6">
          {groups.map((g) => (
            <button key={g.key} onClick={() => setSelected(g.key)} className="group min-w-0 cursor-pointer text-left">
              {isArtist ? (
                <Artwork song={g.songs[0]} className="aspect-square w-full shadow-lg shadow-black/25 transition-transform duration-300 group-hover:scale-[1.03]" rounded="rounded-full" glyphClass="h-1/3 w-1/3" />
              ) : (
                <Mosaic songs={g.songs} className="aspect-square w-full shadow-lg shadow-black/25 transition-transform duration-300 group-hover:scale-[1.02]" rounded="rounded-lg" />
              )}
              <div className={cn('mt-2 truncate text-[13px] font-medium', isArtist && 'text-center')}>{g.key}</div>
              <div className={cn('truncate text-[12px] text-white/50', isArtist && 'text-center')}>{songsLabel(g.count)}</div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// Top Songs: max-heap of play counts built by the engine (heapify + extract-max).
export function TopSongsView() {
  const p = usePlayer();
  const [data, setData] = useState(null);

  useEffect(() => {
    let alive = true;
    p.query('TOP_PLAYED|25').then((res) => alive && res && setData({ top: res.topPlayed || [], heap: res.heap || [] }));
    return () => {
      alive = false;
    };
  }, [p.libraryVersion, p.counts.history]);

  const top = data?.top || [];

  return (
    <div>
      <PageTitle
        sub={
          <>
            <span>Your most played songs</span>
            <DsTag>Binary Max-Heap · heapify O(N) + extract-max O(log N)</DsTag>
          </>
        }
      >
        Top Songs
      </PageTitle>

      {top.length === 0 ? (
        <EmptyState icon={Star} title="No Plays Yet" text="Every time a song plays its counter goes up. Play a few songs and they’ll rank here." />
      ) : (
        <>
          <div className="mb-8 grid animate-fade-up grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-x-5 gap-y-6">
            {top.slice(0, 6).map((s, i) => (
              <div key={s.id} className="relative">
                <AlbumCard
                  song={s}
                  subtitle={`${s.artist} · ${plural(s.plays, 'play')}`}
                  isCurrent={p.activeTrack?.id === s.id}
                  isPlaying={p.isPlaying}
                  onPlay={() => p.playFromLibrary(s)}
                  onMenu={(x, y) => p.openMenuAt(x, y, p.libraryMenu(s))}
                />
                <span className="absolute left-2 top-2 grid h-7 min-w-7 place-items-center rounded-full bg-black/55 px-2 text-[13px] font-bold text-snow backdrop-blur-md">
                  {i + 1}
                </span>
              </div>
            ))}
          </div>
          <TrackTable
            rows={top}
            currentId={p.activeTrack?.id}
            isPlaying={p.isPlaying}
            onPlay={p.playFromLibrary}
            showPlays
            onMenu={(s, x, y) => p.openMenuAt(x, y, p.libraryMenu(s))}
          />
        </>
      )}
    </div>
  );
}
