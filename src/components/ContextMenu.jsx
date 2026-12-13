import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

// items: Array<'sep' | { header: string } | { icon, label, onClick, danger?, disabled? }>
export default function ContextMenu({ menu, onClose }) {
  const ref = useRef(null);
  const [pos, setPos] = useState({ x: menu.x, y: menu.y });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setPos({
      x: Math.max(8, Math.min(menu.x, window.innerWidth - r.width - 8)),
      y: menu.y + r.height > window.innerHeight - 8 ? Math.max(8, menu.y - r.height) : menu.y
    });
  }, [menu]);

  useEffect(() => {
    const close = () => onClose();
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('mousedown', close);
    window.addEventListener('blur', close);
    window.addEventListener('resize', close);
    window.addEventListener('keydown', onKey);
    document.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('blur', close);
      window.removeEventListener('resize', close);
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('scroll', close, true);
    };
  }, [onClose]);

  return (
    <div
      ref={ref}
      onMouseDown={(e) => e.stopPropagation()}
      className="fixed z-[60] max-h-[80vh] min-w-[220px] animate-pop overflow-y-auto rounded-lg border border-white/10 bg-elevated/95 p-1 shadow-2xl shadow-black/40 backdrop-blur-2xl"
      style={{ left: pos.x, top: pos.y }}
    >
      {menu.items.map((item, i) => {
        if (item === 'sep') return <div key={i} className="mx-2 my-1 h-px bg-white/10" />;
        if (item.header) {
          return (
            <div key={i} className="px-2.5 pb-0.5 pt-1.5 text-[11px] font-semibold text-white/40">
              {item.header}
            </div>
          );
        }
        const Icon = item.icon;
        return (
          <button
            key={i}
            disabled={item.disabled}
            onClick={() => {
              onClose();
              item.onClick();
            }}
            className={cn(
              'flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-[13px] transition-colors hover:bg-accent-red hover:text-snow disabled:cursor-default disabled:opacity-35 disabled:hover:bg-transparent',
              item.danger ? 'text-[#ff6961]' : 'text-white/90'
            )}
          >
            {Icon ? <Icon className="h-4 w-4 shrink-0 opacity-80" /> : <span className="w-4" />}
            <span className="truncate">{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}
