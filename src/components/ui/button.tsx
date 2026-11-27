import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { Slot } from "radix-ui"

import { cn } from "@/lib/utils"

// 버튼 크기 · 종류
const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-1 whitespace-nowrap transition-[background-color,opacity,transform] outline-none hover:bg-muted active:scale-98 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-pressed:bg-muted aria-pressed:font-bold aria-disabled:cursor-not-allowed aria-disabled:text-disabled aria-disabled:hover:bg-transparent aria-disabled:active:scale-100 [&_svg]:shrink-0",
  {
    variants: {
      size: {
        none: "",
        l: "h-11 rounded-full px-[18px] text-strong",
        m: "h-8 rounded-full px-3 font-medium",
        s: "h-7 rounded-full px-2.5 text-sub-strong",
        icon: "size-8 rounded-full",
        "icon-s": "size-7 rounded-full",
      },
      variant: {
        ghost: "",
        primary: "bg-primary font-bold text-primary-foreground hover:bg-primary hover:opacity-85 aria-disabled:hover:bg-primary",
        secondary: "border border-border bg-secondary",
        text: "h-5 font-medium hover:bg-transparent hover:underline",
        circle: "size-11 rounded-full border border-foreground bg-background",
        // 캡슐 열림 테두리
        capsule: "relative h-11 animate-pop gap-2 rounded-full border border-foreground bg-background px-1.5 aria-pressed:font-normal aria-pressed:shadow-[inset_0_0_0_1px_var(--foreground)]",
        menu: "h-9 w-full justify-start gap-2 rounded-lg px-2.5 text-left",
      },
    },
    defaultVariants: { size: "none", variant: "ghost" },
  }
)

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  )
}

export { Button, buttonVariants }
