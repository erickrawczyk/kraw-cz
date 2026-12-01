/**
 * `window.umami` is absent when a blocker eats the script; every call must tolerate that.
 *
 * Tag `target="_blank"` links with data-umami-event attributes. Everything else (mailto,
 * #anchors, buttons) uses onClick + track(): the tracker preventDefaults same-tab links
 * to await its beacon, which stalls smooth scroll.
 */

type EventData = Record<string, string | number | boolean>;
type Payload = Record<string, unknown>;

declare global {
  interface Window {
    umami?: {
      track: {
        (name: string, data?: EventData): void;
        // A payload without `name` is recorded as a pageview.
        (build: (payload: Payload) => Payload): void;
      };
    };
  }
}

export function track(name: string, data?: EventData) {
  window.umami?.track(name, data);
}

const SCROLL_MILESTONES = [25, 50, 75, 100];
const SECTION_DWELL_MS = 1_000;
const ABANDON_MS = 30_000;
const HOVER_FLOOR_MS = 500;
const HOVER_CEIL_MS = 30_000; // beyond this the cursor was parked, not reading

const hoverMs = new Map<string, number>();

export function recordHover(key: string, ms: number) {
  if (ms >= HOVER_FLOOR_MS && ms <= HOVER_CEIL_MS) {
    hoverMs.set(key, (hoverMs.get(key) ?? 0) + ms);
  }
}

let started = false;

// Umami computes bounce and visit duration from pageviews only, ignoring custom events, and a
// one-pager sends a single pageview. Section views double as virtual pageviews (/#section) so
// both metrics mean something; read-time.seconds is the true engaged time.
export function initEngagement() {
  if (started) return;
  started = true;

  // Captured up front so a mid-visit toggle can't overwrite the arrival state.
  const theme = document.documentElement.classList.contains("dark") ? "dark" : "light";
  const themeSource = localStorage.getItem("theme") ? "stored" : "system";

  let visibleSince: number | null = document.visibilityState === "visible" ? performance.now() : null;
  let engagedMs = 0;
  const engagedSeconds = () =>
    Math.round((engagedMs + (visibleSince === null ? 0 : performance.now() - visibleSince)) / 1000);

  // Hero excluded: it's on screen at 0s for every visit.
  const sections = [...document.querySelectorAll<HTMLElement>("main section[id]:not(#top)")];
  const lastSection = sections[sections.length - 1];
  const seen = new Set<string>();
  const dwellTimers = new Map<Element, number>();
  let lastUrl = location.pathname;

  const markSeen = (el: Element) => {
    if (seen.has(el.id)) return;
    seen.add(el.id);
    observer.unobserve(el);
    track("section-view", { section: el.id, at_seconds: engagedSeconds() });
    // Referrer chains like the tracker's own SPA navigation, so it stays a self-referral.
    const url = `/#${el.id}`;
    const referrer = lastUrl;
    lastUrl = url;
    window.umami?.track((payload) => ({ ...payload, url, referrer }));
  };

  // Collapsed root margin = a reading line at the viewport midline. The dwell timer
  // keeps a smooth-scroll nav jump from counting every section it passes through.
  const observer = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        clearTimeout(dwellTimers.get(target));
        if (isIntersecting) {
          dwellTimers.set(target, window.setTimeout(markSeen, SECTION_DWELL_MS, target));
        }
      }
    },
    { rootMargin: "-50% 0px -50% 0px" }
  );
  sections.forEach((el) => observer.observe(el));

  let maxScroll = 0;
  let nextMilestone = 0;
  let scrollQueued = false;
  const measureScroll = () => {
    scrollQueued = false;
    const { scrollHeight } = document.documentElement;
    const percent =
      scrollHeight <= window.innerHeight
        ? 100
        : Math.min(100, Math.round(((window.scrollY + window.innerHeight) / scrollHeight) * 100));
    if (percent <= maxScroll) return;
    maxScroll = percent;
    while (nextMilestone < SCROLL_MILESTONES.length && maxScroll >= SCROLL_MILESTONES[nextMilestone]) {
      track("scroll-depth", { percent: SCROLL_MILESTONES[nextMilestone++] });
    }
    // The midline can't reach a last section shorter than half the viewport.
    if (maxScroll === 100 && lastSection) markSeen(lastSection);
  };
  window.addEventListener(
    "scroll",
    () => {
      if (scrollQueued) return;
      scrollQueued = true;
      requestAnimationFrame(measureScroll);
    },
    { passive: true }
  );
  measureScroll();

  let flushed = false;
  const flush = () => {
    if (flushed) return;
    flushed = true;
    const data: EventData = {
      seconds: engagedSeconds(),
      max_scroll: maxScroll,
      sections: seen.size,
      theme,
      theme_source: themeSource,
    };
    const [topCard] = [...hoverMs].sort(([, a], [, b]) => b - a);
    if (topCard) {
      data.top_card = topCard[0];
      data.top_card_ms = Math.round(topCard[1]);
    }
    track("read-time", data);
  };

  // Hidden is provisional; pagehide is the backstop for throttled or frozen timers.
  let abandonTimer: number | undefined;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      if (visibleSince !== null) engagedMs += performance.now() - visibleSince;
      visibleSince = null;
      abandonTimer = window.setTimeout(flush, ABANDON_MS);
    } else {
      clearTimeout(abandonTimer);
      visibleSince = performance.now();
    }
  });
  window.addEventListener("pagehide", flush);
}
