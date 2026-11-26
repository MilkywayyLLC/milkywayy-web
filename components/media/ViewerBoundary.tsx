"use client";

import { Component, type ReactNode } from "react";

/**
 * Catches a render error below it and shows `fallback` instead, so one broken item never takes
 * the page down with it (Next's error boundary would replace the whole page).
 */
export class ViewerBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.error("Gallery viewer:", error);
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
