import React from 'react';
import { cn } from '@/lib/utils';

export function Input({ className, ...props }) {
  return (
    <input
      className={cn(
        'flex h-8 w-full rounded-md border border-white/10 bg-black/20 px-2.5 py-1 text-[13px] text-white placeholder:text-white/30 disabled:opacity-50 outline-none transition-colors focus:border-accent-red focus:ring-2 focus:ring-accent-red/25',
        className
      )}
      {...props}
    />
  );
}
