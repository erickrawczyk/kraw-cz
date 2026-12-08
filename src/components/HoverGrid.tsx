import { useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "../lib/utils";

export interface HoverGridItem {
  key: string;
  link?: string;
  card: React.ReactNode;
  attributes?: Record<string, string>;
}

// Grid whose hover highlight slides between items; also reports per-item hover time.
// Each item wrapper is a `group`, which Card's hover styles rely on.
export function HoverGrid({
  items,
  className,
  onHoverEnd,
}: {
  items: HoverGridItem[];
  className?: string;
  onHoverEnd?: (key: string, ms: number) => void;
}) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const hoverStart = useRef(0);

  return (
    <div className={cn("grid grid-cols-1 gap-1 md:grid-cols-2 lg:grid-cols-3", className)}>
      {items.map((item, idx) => {
        const Wrapper = item.link ? "a" : "div";
        return (
          <Wrapper
            key={item.key}
            {...(item.link
              ? { href: item.link, target: "_blank", rel: "noopener noreferrer" }
              : {})}
            {...item.attributes}
            className="group relative block h-full w-full p-2"
            onMouseEnter={() => {
              hoverStart.current = performance.now();
              setHoveredIndex(idx);
            }}
            onMouseLeave={() => {
              onHoverEnd?.(item.key, performance.now() - hoverStart.current);
              setHoveredIndex(null);
            }}
          >
            <AnimatePresence>
              {hoveredIndex === idx && (
                <motion.span
                  className="absolute inset-0 block h-full w-full rounded-3xl bg-violet-500/[0.06] dark:bg-violet-400/[0.07]"
                  layoutId="hoverBackground"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1, transition: { duration: 0.15 } }}
                  exit={{ opacity: 0, transition: { duration: 0.15, delay: 0.2 } }}
                />
              )}
            </AnimatePresence>
            {item.card}
          </Wrapper>
        );
      })}
    </div>
  );
}
