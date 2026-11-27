import * as React from "react"
import { Slider as SliderPrimitive } from "radix-ui"

import { cn } from "@/lib/utils"

/** 슬라이더. bare: 트랙 없음 */
function Slider({
  className,
  label,
  valueText,
  bare,
  ...props
}: React.ComponentProps<typeof SliderPrimitive.Root> & { label: string; valueText?: string; bare?: boolean }) {
  return (
    <SliderPrimitive.Root
      data-slot="slider"
      className={cn("relative flex h-5 w-full touch-none items-center select-none data-disabled:opacity-40", className)}
      {...props}
    >
      <SliderPrimitive.Track data-slot="slider-track" className={cn("relative h-0.5 grow", !bare && "bg-divider")}>
        {!bare && <SliderPrimitive.Range data-slot="slider-range" className="absolute h-full bg-foreground" />}
      </SliderPrimitive.Track>
      <SliderPrimitive.Thumb
        data-slot="slider-thumb"
        aria-label={label}
        aria-valuetext={valueText}
        className="block size-3.5 rounded-full border-[1.5px] border-foreground bg-background outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring data-disabled:cursor-not-allowed"
      />
    </SliderPrimitive.Root>
  )
}

export { Slider }
