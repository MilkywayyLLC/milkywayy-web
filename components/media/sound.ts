"use client";

import { useSyncExternalStore } from "react";

/**
 * One sound state for every video on the site. Browsers keep videos muted until the visitor has
 * clicked or tapped somewhere on the page (`unlocked`); after that videos play with sound unless
 * the visitor turned it off with a speaker button (`on`, kept for the visit in sessionStorage;
 * default on). Every player (grid cards, the phone viewer, modals) reads and writes this one
 * state, so muting anywhere mutes everywhere until it's turned back on (owner, 26 Nov 2026).
 * A module store with useSyncExternalStore rather than a React context: the viewer and cards
 * live in separate trees and lazy chunks, and this needs no provider.
 */
type Sound = { unlocked: boolean; on: boolean };

const KEY = "mw-sound";
const SERVER: Sound = { unlocked: false, on: true };
let state: Sound = SERVER;
let ready = false;
const subs = new Set<() => void>();

const set = (next: Sound) => {
  state = next;
  subs.forEach((f) => f());
};

function setup() {
  if (ready) return;
  ready = true;
  let on = true;
  try {
    on = sessionStorage.getItem(KEY) !== "off";
  } catch {}
  state = { ...state, on };
  const unlock = () => {
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
    set({ ...state, unlocked: true });
  };
  window.addEventListener("pointerdown", unlock);
  window.addEventListener("keydown", unlock);
}

const subscribe = (f: () => void) => {
  setup();
  subs.add(f);
  return () => void subs.delete(f);
};

export const useSound = () =>
  useSyncExternalStore(
    subscribe,
    () => state,
    () => SERVER,
  );

export const setSoundOn = (on: boolean) => {
  try {
    sessionStorage.setItem(KEY, on ? "on" : "off");
  } catch {}
  set({ ...state, on });
};

/** Whether a speaker button's pointer-down happened before the first-click unlock. */
export const isLocked = () => !state.unlocked;

/** The current setting, outside React (e.g. inside a tap handler). */
export const soundOn = () => {
  setup();
  return state.on;
};

/**
 * Plays `v` following the setting. If the browser refuses audible playback it plays muted and
 * resolves "muted" (the caller shows "Tap for sound"; the setting stays on). Call it inside the
 * tap/click handler where possible, so iOS counts the gesture.
 */
export function playVideo(v: HTMLVideoElement): Promise<"sound" | "muted" | "failed"> {
  const on = soundOn();
  v.muted = !on;
  return v.play().then(
    () => (on ? "sound" : "muted"),
    () => {
      v.muted = true;
      return v.play().then(
        () => "muted" as const,
        () => "failed" as const,
      );
    },
  );
}
