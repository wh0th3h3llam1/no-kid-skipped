// Lenis driven by the GSAP ticker (per the Lenis skill): one frame driver, ScrollTrigger synced.
import { useEffect } from 'react';
import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useWorld } from '../state/world';

gsap.registerPlugin(ScrollTrigger);
let lenis: Lenis | null = null;
export const getLenis = () => lenis;

export function useSmoothScroll() {
  const reduced = useWorld((s) => s.reducedMotion);
  useEffect(() => {
    if (reduced) return;
    const l = new Lenis({ autoRaf: false, lerp: 0.09, allowNestedScroll: true });
    lenis = l;
    l.on('scroll', ScrollTrigger.update);
    const tick = (t: number) => l.raf(t * 1000);
    gsap.ticker.add(tick); gsap.ticker.lagSmoothing(0);
    return () => { gsap.ticker.remove(tick); l.destroy(); lenis = null; };
  }, [reduced]);
}

export function scrollToEl(el: Element | null) {
  if (!el) return;
  if (lenis) lenis.scrollTo(el as HTMLElement, { offset: -80 });
  else el.scrollIntoView({ behavior: useWorld.getState().reducedMotion ? 'auto' : 'smooth', block: 'start' });
}

/** Each element with data-step sets the scene step when it crosses the viewport centre. */
export function useStepTriggers(deps: unknown[] = []) {
  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>('[data-step]'));
    const set = useWorld.getState().setStep;
    const triggers = els.map((el) => ScrollTrigger.create({
      trigger: el, start: 'top 55%', end: 'bottom 45%',
      onToggle: (self) => { if (self.isActive) set(el.dataset.step as never); },
    }));
    ScrollTrigger.refresh();
    return () => triggers.forEach((t) => t.kill());
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
}
