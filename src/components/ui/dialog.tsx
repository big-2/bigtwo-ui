import * as React from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { X } from "lucide-react"

import { cn } from "../../lib/utils"

const Dialog = DialogPrimitive.Root

const DialogClose = DialogPrimitive.Close

interface ContentProps extends React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> {
    title: string
    /** Leaves the page behind fully visible, for changes that show live. */
    isClear?: boolean
    hideCloseButton?: boolean
}

/** A titled panel. The caller positions it with `className`. */
const DialogContent = React.forwardRef<
    React.ElementRef<typeof DialogPrimitive.Content>,
    ContentProps
>(({ className, children, title, isClear, hideCloseButton, ...props }, ref) => (
    <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay
            className={cn(
                "fixed inset-0 z-50 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
                !isClear && "bg-black/50"
            )}
        />
        <DialogPrimitive.Content
            ref={ref}
            aria-describedby={undefined}
            className={cn(
                "fixed z-50 flex flex-col rounded-2xl bg-card p-4 text-card-foreground shadow-[0_0_0_1px_hsl(var(--border))] duration-200 focus:outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 sm:p-5",
                className
            )}
            {...props}
        >
            <div className="-mr-2.5 -mt-2 flex min-h-11 flex-shrink-0 items-center">
                <DialogPrimitive.Title className="flex-1 text-xl font-medium">{title}</DialogPrimitive.Title>
                {!hideCloseButton && (
                    <DialogPrimitive.Close
                        aria-label={`Close ${title.toLowerCase()}`}
                        className="press grid h-11 w-11 place-items-center rounded-full"
                    >
                        <X className="h-[22px] w-[22px]" />
                    </DialogPrimitive.Close>
                )}
            </div>
            {children}
        </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
))
DialogContent.displayName = DialogPrimitive.Content.displayName

/** Centred, for short questions. */
const CENTERED_DIALOG = "left-1/2 top-1/2 w-[calc(100%-32px)] max-w-sm -translate-x-1/2 -translate-y-1/2"

export { Dialog, DialogClose, DialogContent, CENTERED_DIALOG }
