import React from 'react';
import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md text-[13px] font-semibold transition-all cursor-pointer disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98]',
  {
    variants: {
      variant: {
        default: 'bg-accent-red text-snow hover:bg-accent-red-hover',
        secondary: 'bg-white/[0.08] text-white hover:bg-white/[0.13]',
        outline: 'border border-white/10 bg-transparent text-zinc-300 hover:bg-white/8 hover:text-white',
        ghost: 'bg-transparent text-zinc-400 hover:bg-white/8 hover:text-white',
        destructive: 'bg-[#ff453a]/15 text-[#ff6961] hover:bg-[#ff453a] hover:text-snow',
        purple: 'bg-purple-500/18 text-purple-300 border border-purple-500/35 hover:bg-purple-500/30'
      },
      size: {
        default: 'h-8 px-4',
        sm: 'h-7 px-2.5 text-[11px] rounded-md',
        icon: 'h-8 w-8 rounded-full p-0'
      }
    },
    defaultVariants: {
      variant: 'default',
      size: 'default'
    }
  }
);

export function Button({ className, variant, size, ...props }) {
  return <button className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
