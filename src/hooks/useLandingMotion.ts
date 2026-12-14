import { useEffect, useRef, useState } from 'react';

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

export function useInViewOnce<T extends HTMLElement>(threshold = 0.14) {
  const [node, setNode] = useState<T | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  const [inView, setInView] = useState<boolean>(() => reducedMotion);

  useEffect(() => {
    if (reducedMotion) {
      setInView(true);
      return;
    }
    if (!node) return;
    if (typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setInView(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold, rootMargin: '0px 0px -40px 0px' }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [node, threshold, reducedMotion]);

  return { ref: setNode, inView };
}

export function useCountUp(
  target: number,
  options?: { durationMs?: number; active?: boolean; decimals?: number }
): number {
  const durationMs = options?.durationMs ?? 1100;
  const active = options?.active ?? true;
  const decimals = options?.decimals ?? 0;
  const reducedMotion = usePrefersReducedMotion();

  const [display, setDisplay] = useState<number>(() => (reducedMotion ? target : 0));
  const lastValueRef = useRef<number>(reducedMotion ? target : 0);

  useEffect(() => {
    if (reducedMotion) {
      lastValueRef.current = target;
      setDisplay(target);
      return;
    }
    if (!active) return;

    const from = lastValueRef.current;
    const delta = target - from;
    if (Math.abs(delta) < 1e-6) {
      setDisplay(target);
      return;
    }

    let rafId = 0;
    const start = performance.now();
    const factor = Math.pow(10, decimals);

    const tick = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / durationMs);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round((from + delta * eased) * factor) / factor;
      lastValueRef.current = next;
      setDisplay(next);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        lastValueRef.current = target;
        setDisplay(target);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, durationMs, active, decimals, reducedMotion]);

  return display;
}
