import { cn } from "../lib/utils";

// The hover border uses `group-hover:`, so it only reacts inside a `group` parent (HoverGrid's items are one).
export function Card({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "relative z-20 h-full w-full overflow-hidden rounded-2xl border border-zinc-200 bg-white p-1 shadow-sm transition-colors duration-300 group-hover:border-violet-400/50 dark:border-white/[0.08] dark:bg-night-900 dark:shadow-none dark:group-hover:border-violet-400/30",
        className
      )}
    >
      <div className="relative z-50 flex h-full flex-col p-5">{children}</div>
    </div>
  );
}
