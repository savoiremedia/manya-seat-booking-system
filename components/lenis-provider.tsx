"use client";

import { useEffect } from "react";
import Lenis from "lenis";

/** Site-wide smooth scrolling (Lenis). Native wheel/touch fallback when the
 *  OS asks for reduced motion; in-page #anchors glide via `anchors`. */
export function LenisProvider() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const lenis = new Lenis({
      duration: 1.1,
      autoRaf: true,
      anchors: true,
    });
    // debug/test hook: lets scripts drive exact positions via Lenis itself
    (window as unknown as { __lenis?: Lenis }).__lenis = lenis;
    return () => {
      delete (window as unknown as { __lenis?: Lenis }).__lenis;
      lenis.destroy();
    };
  }, []);

  return null;
}
