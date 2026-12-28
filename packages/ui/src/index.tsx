import * as DialogPrimitive from '@radix-ui/react-dialog';
import * as SliderPrimitive from '@radix-ui/react-slider';
import * as SwitchPrimitive from '@radix-ui/react-switch';
import { cva, type VariantProps } from 'class-variance-authority';
import { type ClassValue, clsx } from 'clsx';
import type { ComponentProps, ReactNode } from 'react';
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
          className="fixed top-1/2 left-1/2 z-50 max-h-[94dvh] w-[min(62rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto border border-bone/20 bg-ink/95 p-5 text-bone outline-none sm:px-8 sm:py-6"
          {...(description ? {} : { 'aria-describedby': undefined })}
        >
          <DialogPrimitive.Title className="font-display text-3xl">{title}</DialogPrimitive.Title>
          {description && (
            <DialogPrimitive.Description className="mt-1 text-bone/70">
              {description}
            </DialogPrimitive.Description>
          )}
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
