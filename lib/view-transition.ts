/**
 * Helper progresif untuk Same-Document View Transitions API.
 * Jika browser tidak mendukung atau user memilih prefers-reduced-motion,
 * update DOM tetap berjalan instan tanpa error.
 */
export function runViewTransition(update: () => void): void {
  if (
    typeof document === "undefined" ||
    typeof document.startViewTransition !== "function" ||
    (typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)
  ) {
    update();
    return;
  }

  try {
    document.startViewTransition(() => {
      update();
    });
  } catch {
    update();
  }
}
