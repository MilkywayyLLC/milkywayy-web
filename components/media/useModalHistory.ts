"use client";

import { useEffect, useRef } from "react";

/**
 * For full-screen modals (owner, 26 Nov 2026): the browser's Back closes the modal instead of
 * leaving the page (a history entry is pushed on open and taken back on close), and the page
 * behind can't scroll, then returns to where it was (iOS ignores overflow:hidden on its own, so
 * the body is pinned with position:fixed).
 */
export function useModalHistory(onClose: () => void) {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    const token = Math.random().toString(36).slice(2);
    let popped = false;
    history.pushState({ ...history.state, mvModal: token }, "", location.href);
    // An embed (e.g. a Panoee tour) can add entries of its own while the modal is open.
    const length = history.length;
    const onPop = () => {
      popped = true;
      close.current();
    };
    addEventListener("popstate", onPop);

    const y = scrollY;
    const body = document.body.style;
    const was = {
      position: body.position,
      top: body.top,
      width: body.width,
      overflow: body.overflow,
    };
    Object.assign(body, { position: "fixed", top: `-${y}px`, width: "100%", overflow: "hidden" });

    return () => {
      removeEventListener("popstate", onPop);
      Object.assign(body, was);
      scrollTo(0, y);
      // Closed by ×, Escape or a swipe: take our history entry back off (only if it's still ours).
      // Also steps over entries an embed added, so the next Back leaves the page as expected.
      if (!popped && history.state?.mvModal === token)
        history.go(-(1 + Math.max(0, history.length - length)));
    };
  }, []);
}
