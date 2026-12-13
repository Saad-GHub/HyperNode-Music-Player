import React from 'react';
import { cn } from '@/lib/utils';

// Small presentational building blocks used across views.

export function SidebarItem({ icon: Icon, label, active, count, onClick, onContextMenu, tint = 'text-accent-red', children }) {
  return (
    <button
      onClick={onClick}
      onContextMenu={onContextMenu}
      className={cn(
        'group flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-[7px] text-left text-[13px] transition-colors',
        active ? 'bg-white/[0.1] text-white' : 'text-white/80 hover:bg-white/[0.05]'
      )}
    >
      {children || <Icon className={cn('h-[17px] w-[17px] shrink-0', tint)} strokeWidth={2} />}
      <span className="flex-1 truncate">{label}</span>
      {count > 0 && <span className="text-[11px] tabular-nums text-white/35">{count}</span>}
    </button>
  );
}

export function SectionLabel({ children, action }) {
  return (
    <div className="mb-1 mt-5 flex items-center justify-between px-2.5 text-[11px] font-semibold text-white/40">
      <span>{children}</span>
      {action}
    </div>
  );
}

export function IconButton({ className, active, children, ...props }) {
  return (
    <button
      className={cn(
        'grid h-8 w-8 cursor-pointer place-items-center rounded-md text-white/70 transition-all hover:bg-white/[0.08] hover:text-white active:scale-90 disabled:pointer-events-none disabled:opacity-30',
        active && 'text-accent-red hover:text-accent-red-hover',
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function DsTag({ children, className }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border border-white/10 bg-white/[0.05] px-2 py-0.5 text-[10px] font-medium tracking-wide text-white/55',
        className
      )}
    >
      {children}
    </span>
  );
}

export function EmptyState({ icon: Icon, title, text, children }) {
  return (
    <div className="flex animate-fade-up flex-col items-center justify-center px-6 py-20 text-center">
      <div className="mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-white/[0.05]">
        <Icon className="h-8 w-8 text-white/40" strokeWidth={1.5} />
      </div>
      <div className="text-[17px] font-semibold">{title}</div>
      <p className="mt-1 max-w-sm text-[13px] text-white/50">{text}</p>
      {children && <div className="mt-5 flex gap-2">{children}</div>}
    </div>
  );
}

export function PrimaryPill({ children, className, ...props }) {
  return (
    <button
      className={cn(
        'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md bg-accent-red px-4 text-[13px] font-semibold text-snow transition-all hover:bg-accent-red-hover active:scale-[0.97] disabled:cursor-default disabled:opacity-40',
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function SecondaryPill({ children, className, ...props }) {
  return (
    <button
      className={cn(
        'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md bg-white/[0.08] px-4 text-[13px] font-semibold text-accent-red transition-all hover:bg-white/[0.12] active:scale-[0.97] disabled:cursor-default disabled:opacity-40',
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function PageTitle({ children, sub }) {
  return (
    <div className="mb-5 animate-fade-up">
      <h1 className="text-[28px] font-bold tracking-tight">{children}</h1>
      {sub && <div className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-white/50">{sub}</div>}
    </div>
  );
}

export function Segmented({ options, value, onChange, className }) {
  return (
    <div className={cn('inline-grid rounded-md bg-white/[0.06] p-0.5 text-[12px] font-medium', className)} style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map(([id, label]) => (
        <button
          key={id}
          onClick={() => onChange(id)}
          className={cn(
            'cursor-pointer whitespace-nowrap rounded-[5px] px-3 py-1 transition-all',
            value === id ? 'bg-white/[0.16] text-white shadow' : 'text-white/55 hover:text-white'
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function Stat({ label, value, hint }) {
  return (
    <div className="rounded-lg border border-white/[0.06] bg-white/[0.03] px-3 py-2.5">
      <div className="text-[11px] text-white/45">{label}</div>
      <div className="mt-0.5 text-[20px] font-semibold tabular-nums tracking-tight">{value}</div>
      {hint && <div className="text-[11px] text-white/35">{hint}</div>}
    </div>
  );
}
