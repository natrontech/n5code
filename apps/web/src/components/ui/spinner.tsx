import { useGT } from "gt-react";
import { cva, type VariantProps } from "class-variance-authority";
import { useId } from "react";
import { observeVisibleAnimation } from "~/lib/visibleAnimation";
import { cn } from "~/lib/utils";

// No default size: inside a Button the parent's svg rule sizes the glyph.
const spinnerVariants = cva("motion-safe:visible-animate-spin", {
  variants: {
    size: {
      xs: "size-3",
      sm: "size-3.5",
      md: "size-4",
      lg: "size-5",
    },
    tone: {
      current: "",
      muted: "text-muted-foreground",
    },
  },
  defaultVariants: { tone: "current" },
});

/** Natron: a ring that fades out behind its head, instead of upstream's open circle. */
function Spinner({
  className,
  size,
  tone,
  ...props
}: React.ComponentPropsWithoutRef<"svg"> & VariantProps<typeof spinnerVariants>) {
  const gt = useGT();
  const id = useId();
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      strokeWidth="2.5"
      strokeLinecap="round"
      aria-label={gt`Loading`}
      ref={observeVisibleAnimation}
      className={cn(spinnerVariants({ size, tone }), className)}
      role="status"
      {...props}
    >
      <linearGradient id={`${id}-tail`} x1="0" y1="3" x2="0" y2="21" gradientUnits="userSpaceOnUse">
        <stop stopColor="currentColor" stopOpacity="0" />
        <stop offset="1" stopColor="currentColor" stopOpacity="0.4" />
      </linearGradient>
      <linearGradient id={`${id}-head`} x1="0" y1="21" x2="0" y2="3" gradientUnits="userSpaceOnUse">
        <stop stopColor="currentColor" stopOpacity="0.4" />
        <stop offset="1" stopColor="currentColor" />
      </linearGradient>
      <path d="M12 3a9 9 0 0 1 0 18" stroke={`url(#${id}-tail)`} strokeLinecap="butt" />
      <path d="M12 21a9 9 0 0 1 0-18" stroke={`url(#${id}-head)`} strokeLinecap="butt" />
      <path d="M12 3h.01" stroke="currentColor" />
    </svg>
  );
}

export { Spinner };
