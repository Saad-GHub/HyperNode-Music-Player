import React from 'react';
import { DsTag } from '@/components/bits';
import { songsLabel, totalLength } from '@/lib/format';

export default function CollectionHeader({ cover, kind, title, tag, rows, children, titleAction }) {
  return (
    <div className="mb-7 flex animate-fade-up items-end gap-6">
      {cover}
      <div className="min-w-0 pb-1">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-white/45">{kind}</div>
        <div className="mt-1 flex items-center gap-2">
          <h1 className="truncate text-[30px] font-bold leading-tight tracking-tight">{title}</h1>
          {titleAction}
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[13px] text-white/50">
          <span>
            {songsLabel(rows.length)}
            {rows.length > 0 && ` · ${totalLength(rows)}`}
          </span>
          {tag && <DsTag>{tag}</DsTag>}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">{children}</div>
      </div>
    </div>
  );
}
