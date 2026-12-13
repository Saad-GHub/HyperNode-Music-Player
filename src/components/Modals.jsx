import React, { useState } from 'react';
import { FolderOpen, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Artwork } from '@/components/artwork';

function Sheet({ onClose, children, width = 'max-w-[440px]' }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/55 p-4 backdrop-blur-sm" onMouseDown={onClose}>
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className={`w-full ${width} animate-pop overflow-hidden rounded-xl border border-white/10 bg-elevated shadow-2xl shadow-black/40`}
      >
        {children}
      </div>
    </div>
  );
}

function CloseX({ onClick }) {
  return (
    <button
      onClick={onClick}
      className="grid h-7 w-7 cursor-pointer place-items-center rounded-full bg-white/[0.08] text-white/60 hover:bg-white/15 hover:text-white"
    >
      <X className="h-3.5 w-3.5" />
    </button>
  );
}

export function TrackModal({ isEditing, initial, onClose, onSubmit }) {
  const [form, setForm] = useState(initial);
  const field = (key) => ({ value: form[key], onChange: (e) => setForm({ ...form, [key]: e.target.value }) });

  return (
    <Sheet onClose={onClose}>
      <div className="flex items-center gap-4 border-b border-white/[0.06] p-5">
        <Artwork song={form.id || form.title ? { id: form.id || form.title, filePath: form.filePath } : null} className="h-16 w-16" rounded="rounded-lg" glyphClass="h-6 w-6" />
        <div className="min-w-0 flex-1">
          <h3 className="text-[17px] font-semibold">{isEditing ? 'Edit Song Info' : 'Add Song'}</h3>
          <p className="truncate text-[12px] text-white/45">
            {form.title || 'Untitled'}
            {form.artist ? ` — ${form.artist}` : ''}
          </p>
        </div>
        <CloseX onClick={onClose} />
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit(form);
        }}
        className="space-y-3 p-5"
      >
        <label className="grid grid-cols-[72px_1fr] items-center gap-3">
          <span className="text-right text-[12px] text-white/50">Track ID</span>
          <Input placeholder="TRK-010" required disabled={isEditing} {...field('id')} />
        </label>
        <label className="grid grid-cols-[72px_1fr] items-center gap-3">
          <span className="text-right text-[12px] text-white/50">Title</span>
          <Input placeholder="Song title" required autoFocus={!isEditing} {...field('title')} />
        </label>
        <label className="grid grid-cols-[72px_1fr] items-center gap-3">
          <span className="text-right text-[12px] text-white/50">Artist</span>
          <Input placeholder="Artist name" {...field('artist')} />
        </label>
        <div className="grid grid-cols-[72px_1fr_88px] items-center gap-3">
          <span className="text-right text-[12px] text-white/50">Album</span>
          <Input placeholder="Album" {...field('album')} />
          <Input placeholder="3:25" title="Duration (m:ss)" {...field('duration')} />
        </div>
        {!isEditing && (
          <label className="grid grid-cols-[72px_1fr] items-center gap-3">
            <span className="text-right text-[12px] text-white/50">File</span>
            <Input placeholder="file:///C:/Music/song.mp3 (optional)" {...field('filePath')} />
          </label>
        )}
        <div className="flex justify-end gap-2 pt-3">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit">{isEditing ? 'Save' : 'Add Song'}</Button>
        </div>
      </form>
    </Sheet>
  );
}

export function PromptModal({ title, label, initial = '', confirmLabel = 'OK', onClose, onSubmit }) {
  const [value, setValue] = useState(initial);
  return (
    <Sheet onClose={onClose} width="max-w-[380px]">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (value.trim()) onSubmit(value.trim());
        }}
        className="p-5"
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-[16px] font-semibold">{title}</h3>
          <CloseX onClick={onClose} />
        </div>
        <label className="mb-1.5 block text-[12px] text-white/50">{label}</label>
        <Input autoFocus value={value} onChange={(e) => setValue(e.target.value)} onFocus={(e) => e.target.select()} />
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={!value.trim()}>
            {confirmLabel}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

export function ConfirmModal({ title, text, confirmLabel = 'Delete', onClose, onConfirm }) {
  return (
    <Sheet onClose={onClose} width="max-w-[380px]">
      <div className="p-5">
        <h3 className="text-[16px] font-semibold">{title}</h3>
        <p className="mt-2 text-[13px] text-white/60">{text}</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            autoFocus
            onClick={() => {
              onClose();
              onConfirm();
            }}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}

export function FoldersModal({ folders, withoutFile, onClose, onRemove, onAddFolder }) {
  return (
    <Sheet onClose={onClose} width="max-w-[520px]">
      <div className="flex items-center justify-between border-b border-white/[0.06] p-5">
        <div>
          <h3 className="text-[16px] font-semibold">Music Folders</h3>
          <p className="mt-0.5 text-[12px] text-white/45">Removing a folder only takes its songs out of the library. Files on disk stay.</p>
        </div>
        <CloseX onClick={onClose} />
      </div>
      <div className="max-h-[52vh] overflow-y-auto p-2">
        {folders === null && <p className="p-4 text-center text-[13px] text-white/45">Loading…</p>}
        {folders?.length === 0 && <p className="p-4 text-center text-[13px] text-white/45">No folders in your library yet.</p>}
        {folders?.map((f) => (
          <div key={f.path} className="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-white/[0.04]">
            <FolderOpen className="h-5 w-5 shrink-0 text-white/45" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="truncate text-[13px] font-medium">{f.name}</span>
                {!f.exists && <span className="shrink-0 rounded bg-[#ff9f0a]/15 px-1.5 text-[10px] font-semibold text-[#ff9f0a]">Missing on disk</span>}
              </div>
              <div className="truncate text-[11px] text-white/40" title={f.path}>
                {f.path}
              </div>
            </div>
            <span className="shrink-0 text-[12px] tabular-nums text-white/45">
              {f.count} {f.count === 1 ? 'song' : 'songs'}
            </span>
            <Button variant="secondary" size="sm" className="shrink-0" onClick={() => onRemove(f)}>
              <Trash2 className="h-3.5 w-3.5" /> Remove
            </Button>
          </div>
        ))}
        {withoutFile > 0 && (
          <p className="px-3 pb-1 pt-2 text-[11px] text-white/35">
            {withoutFile} {withoutFile === 1 ? 'song was' : 'songs were'} added manually without a file and {withoutFile === 1 ? 'is' : 'are'} not listed here.
          </p>
        )}
      </div>
      <div className="flex justify-between gap-2 border-t border-white/[0.06] p-4">
        <Button variant="secondary" onClick={onAddFolder}>
          <FolderOpen className="h-3.5 w-3.5" /> Add Folder…
        </Button>
        <Button onClick={onClose}>Done</Button>
      </div>
    </Sheet>
  );
}
