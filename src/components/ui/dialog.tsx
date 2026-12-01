"use client"

import * as React from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { originFromTap } from "@/lib/tap-origin"
import { XIcon } from "lucide-react"

function Dialog({ ...props }: DialogPrimitive.Root.Props) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />
}

function DialogTrigger({ ...props }: DialogPrimitive.Trigger.Props) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogPortal({ ...props }: DialogPrimitive.Portal.Props) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />
}

function DialogClose({ ...props }: DialogPrimitive.Close.Props) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

/*
 * The backdrop and popup animations live in globals.css ("Motion system"):
 * the popup grows out of whatever was tapped, its contents follow in a
 * short stagger, and the page behind recedes. Exit animations hold their
 * final frame; without that the backdrop and popup flash back to full
 * opacity for a frame before they unmount. The backdrop has no blur, which
 * would pop off as it fades on iOS.
 */
function DialogOverlay({
  className,
  glass = false,
  ...props
}: DialogPrimitive.Backdrop.Props & { glass?: boolean }) {
  return (
    <DialogPrimitive.Backdrop
      data-slot="dialog-overlay"
      className={cn(
        // Lighter behind a glass sheet, so the page shows through its blur.
        glass ? "fixed inset-0 isolate z-50 bg-[#080302]/45" : "fixed inset-0 isolate z-50 bg-[#080302]/70",
        className
      )}
      {...props}
    />
  )
}

function DialogContent({
  className,
  children,
  showCloseButton = true,
  glass = false,
  ref,
  ...props
}: DialogPrimitive.Popup.Props & {
  showCloseButton?: boolean
  /**
   * Add/edit forms: a floating sheet of dark glass, inset from the screen
   * edges with every corner rounded; the page shows through, blurred.
   */
  glass?: boolean
}) {
  // Both variants sit above the on-screen keyboard via --keyboard-inset
  // (set by <KeyboardInset />), shrinking to fit the space that's left.
  // Grow from the tap that opened the dialog: a bottom sheet on phones,
  // centred from `sm` up (matching the classes below).
  const popupRef = React.useCallback(
    (node: HTMLDivElement | null) => {
      if (node) {
        const centred = window.matchMedia("(min-width: 640px)").matches
        originFromTap(node, centred ? "center" : "bottom")
      }
      if (typeof ref === "function") ref(node)
      else if (ref) ref.current = node
    },
    [ref]
  )

  return (
    <DialogPortal>
      <DialogOverlay glass={glass} />
      <DialogPrimitive.Popup
        ref={popupRef}
        data-slot="dialog-content"
        data-glass={glass || undefined}
        className={cn(
          glass
            ? "glass-sheet fixed inset-x-2 bottom-[calc(max(calc(0.5rem-var(--app-gap,0px)),calc(env(safe-area-inset-bottom)-var(--app-gap,0px)),calc(var(--keyboard-inset,0px)+0.5rem)))] z-50 grid max-h-[calc(100dvh-4.5rem-var(--keyboard-inset,0px))] transition-[bottom,max-height] duration-200 ease-out gap-4 overflow-y-auto rounded-[2rem] px-3 pt-6 pb-3 text-sm text-white outline-none before:absolute before:top-2.5 before:left-1/2 before:h-1 before:w-9 before:-translate-x-1/2 before:rounded-full before:bg-white/22 sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:w-full sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:before:hidden"
            : "fixed inset-x-0 bottom-[max(var(--keyboard-inset,0px),calc(0px-var(--app-gap,0px)))] z-50 grid max-h-[calc(90dvh-var(--keyboard-inset,0px))] transition-[bottom,max-height] duration-200 ease-out w-full gap-5 overflow-y-auto rounded-t-[2rem] bg-[radial-gradient(90%_55%_at_100%_0%,rgba(217,83,26,0.20),transparent_70%),linear-gradient(180deg,#1a110d_0%,#0e0907_55%,#090605_100%)] px-6 pt-8 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-sm text-white shadow-[inset_0_1px_0_0_rgba(255,200,170,0.16),0_-20px_60px_-20px_rgba(0,0,0,0.85)] outline-none before:absolute before:top-3 before:left-1/2 before:h-1 before:w-10 before:-translate-x-1/2 before:rounded-full before:bg-white/20 sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[2rem] sm:pt-7 sm:pb-6 sm:ring-1 sm:ring-[#ffc8aa]/12 sm:before:hidden",
          className
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            render={
              <button
                type="button"
                className="press press-icon absolute top-5 right-4 flex size-9 items-center justify-center rounded-full bg-white/8 text-white/65 ring-1 ring-[#ffc8aa]/12 hover:bg-white/14 hover:text-white [&_svg]:size-4"
              />
            }
          >
            <XIcon />
            <span className="sr-only">Close</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Popup>
    </DialogPortal>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("flex flex-col gap-1.5 pr-10", className)}
      {...props}
    />
  )
}

function DialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  showCloseButton?: boolean
}) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        // The main action comes first in markup: on top when stacked, on
        // the right when side by side.
        "flex flex-col gap-2 pt-1 sm:flex-row-reverse sm:[&>*]:flex-1",
        className
      )}
      {...props}
    >
      {children}
      {showCloseButton && (
        <DialogPrimitive.Close render={<Button variant="outline" />}>
          Close
        </DialogPrimitive.Close>
      )}
    </div>
  )
}

function DialogTitle({ className, ...props }: DialogPrimitive.Title.Props) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn(
        "font-heading text-xl leading-tight font-normal tracking-[-0.01em] text-white",
        className
      )}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: DialogPrimitive.Description.Props) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn(
        "text-sm leading-relaxed text-white/50 *:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-foreground",
        className
      )}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
}
