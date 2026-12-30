import * as DialogPrimitive from '@radix-ui/react-dialog';
import * as SliderPrimitive from '@radix-ui/react-slider';
import * as SwitchPrimitive from '@radix-ui/react-switch';
import { cva, type VariantProps } from 'class-variance-authority';
import { type ClassValue, clsx } from 'clsx';
import { type ComponentProps, type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { twMerge } from 'tailwind-merge';

/** shadcn/ui components restyled for Dead Noon. Colours come from the theme tokens in the app. */
export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

const focus =
  'outline-none focus-visible:ring-2 focus-visible:ring-brass focus-visible:ring-offset-2 focus-visible:ring-offset-ink';

const buttonVariants = cva(
  `inline-flex items-center justify-center whitespace-nowrap transition-colors duration-150 disabled:pointer-events-none disabled:opacity-45 ${focus}`,
  {
    variants: {
      variant: {
        primary: 'bg-blood px-7 py-2.5 font-display text-xl text-bone hover:bg-ember',
        outline:
          'border border-bone/40 bg-ink/40 px-5 py-2 text-lg font-semibold text-bone hover:border-bone hover:bg-ink/70',
        ghost: 'px-2 py-1 text-lg font-medium text-bone/75 hover:text-bone',
      },
    },
    defaultVariants: { variant: 'outline' },
  },
);

export function Button({
  className,
  variant,
  ...props
}: ComponentProps<'button'> & VariantProps<typeof buttonVariants>) {
  return <button type="button" className={cn(buttonVariants({ variant }), className)} {...props} />;
}

export function Slider({ className, ...props }: ComponentProps<typeof SliderPrimitive.Root>) {
  return (
    <SliderPrimitive.Root
      className={cn('relative flex h-6 w-full touch-none items-center select-none', className)}
      {...props}
    >
      <SliderPrimitive.Track className="relative h-0.5 w-full grow bg-bone/25">
        <SliderPrimitive.Range className="absolute h-full bg-brass" />
      </SliderPrimitive.Track>
      <SliderPrimitive.Thumb
        aria-label={props['aria-label']}
        className={cn('block h-5 w-2.5 bg-bone transition-colors hover:bg-brass', focus)}
      />
    </SliderPrimitive.Root>
  );
}

export function Switch({ className, ...props }: ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      className={cn(
        'inline-flex h-6 w-11 shrink-0 items-center border border-bone/40 p-0.5 transition-colors data-[state=checked]:border-brass data-[state=checked]:bg-brass/30',
        focus,
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb className="block size-4.5 bg-bone/60 transition-transform data-[state=checked]:translate-x-5 data-[state=checked]:bg-brass" />
    </SwitchPrimitive.Root>
  );
}

/** Below this size nobody can read, so small screens scroll instead. */
const SMALLEST = 0.5;

/**
 * Draws its content smaller when the window is too low for it, so that no page has to scroll.
 * Content that grows with the width, like pictures, needs `keepWidth`.
 */
export function Fit({
  className,
  inner,
  keepWidth = false,
  children,
  ...props
}: ComponentProps<'div'> & { inner?: string; keepWidth?: boolean }) {
  const outside = useRef<HTMLDivElement>(null);
  const inside = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const [out, el] = [outside.current!, inside.current!];
    const fit = () => {
      const { clientWidth: width, clientHeight: height } = out;
      if (!width || !height) return;
      let k = 1;
      for (; ; k -= 0.04) {
        el.style.width = `${keepWidth ? width : width / k}px`;
        el.style.minHeight = `${height / k}px`;
        if (el.offsetHeight * k <= height + 1 || k <= SMALLEST) break;
      }
      el.style.transform = k < 1 ? `scale(${k})` : '';
      out.style.overflowY = el.offsetHeight * k > height + 1 ? 'auto' : 'hidden';
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(out);
    observer.observe(el);
    return () => observer.disconnect();
  }, [keepWidth]);
  return (
    <div ref={outside} className={cn('absolute inset-0 overflow-hidden', className)} {...props}>
      <div ref={inside} className={cn('origin-top-left', inner)}>
        {children}
      </div>
    </div>
  );
}

/** As many rows as there is room for, and buttons for the rest. Goes in a flex column. */
export function Paged<T>({
  items,
  rowHeight,
  head = 0,
  children,
}: {
  items: readonly T[];
  /** Pixels of a row, and of whatever comes before the first one. */
  rowHeight: number;
  head?: number;
  children: (shown: readonly T[], first: number) => ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(1);
  const [page, setPage] = useState(0);
  useLayoutEffect(() => {
    const measure = () => setSize(Math.max(1, Math.floor((box.current!.clientHeight - head) / rowHeight)));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, [rowHeight, head]);
  const pages = Math.max(1, Math.ceil(items.length / size));
  // Things may have left the list since the page was turned.
  const now = Math.min(page, pages - 1);
  return (
    <>
      <div ref={box} className="relative min-h-40 flex-1">
        <div className="absolute inset-0 overflow-hidden">
          {children(items.slice(now * size, (now + 1) * size), now * size)}
        </div>
      </div>
      <div className={cn('mt-2 flex h-9 items-center gap-3', pages === 1 && 'invisible')}>
        <Button className="px-3 py-0.5" disabled={now === 0} onClick={() => setPage(now - 1)}>
          Anterior
        </Button>
        <span className="text-lg tabular-nums">
          {now + 1} de {pages}
        </span>
        <Button className="px-3 py-0.5" disabled={now === pages - 1} onClick={() => setPage(now + 1)}>
          Próxima
        </Button>
      </div>
    </>
  );
}

/** Same idea as `Fit`, for a window that is as tall as what it holds. */
function shrink(el: HTMLElement | null): (() => void) | undefined {
  if (!el) return;
  const fit = () => {
    const k = Math.max(SMALLEST, Math.min(1, (innerHeight * 0.95) / el.scrollHeight));
    el.style.scale = String(k);
    el.style.maxHeight = `${(innerHeight * 0.95) / k}px`;
  };
  fit();
  const observer = new ResizeObserver(fit);
  for (const child of el.children) observer.observe(child);
  window.addEventListener('resize', fit);
  return () => {
    observer.disconnect();
    window.removeEventListener('resize', fit);
  };
}

export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-ink/60" />
        <DialogPrimitive.Content
          ref={shrink}
          className="fixed top-1/2 left-1/2 z-50 w-[min(62rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto border border-bone/20 bg-ink/95 p-5 text-bone outline-none sm:px-8 sm:py-6"
          {...(description ? {} : { 'aria-describedby': undefined })}
        >
          <DialogPrimitive.Title className="font-display text-3xl">{title}</DialogPrimitive.Title>
          {description && (
            <DialogPrimitive.Description className="mt-1 text-bone/70">
              {description}
            </DialogPrimitive.Description>
          )}
          <div>{children}</div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
