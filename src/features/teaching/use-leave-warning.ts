"use client";

import { useEffect } from "react";

/** While there is unsaved work, asks before the page is closed, reloaded or left through a link. */
export function useLeaveWarning(unsaved: boolean) {
  useEffect(() => {
    if (!unsaved) return;

    function onClosePage(event: BeforeUnloadEvent) {
      event.preventDefault();
    }
    // Links inside the site do not close the page, so the browser does not ask by itself.
    function onClick(event: MouseEvent) {
      const opensNewTab = event.ctrlKey || event.metaKey || event.shiftKey;
      const isLink = event.target instanceof Element && event.target.closest("a[href]");
      if (!isLink || opensNewTab || window.confirm("You have changes that are not saved. Leave without saving?")) return;
      event.preventDefault();
      event.stopPropagation();
    }

    window.addEventListener("beforeunload", onClosePage);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onClosePage);
      document.removeEventListener("click", onClick, true);
    };
  }, [unsaved]);
}
