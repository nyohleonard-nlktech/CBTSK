"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Tabs } from "@/components/ui/tabs";
import { admissionPrograms } from "@/content/admissions";

const storageKey = "cbts-requirements-checklist";
const isProgramme = (id: string) => admissionPrograms.some((programme) => programme.id === id);

// The programme lives in the address (/admissions#ba), so links and the back button work.
function subscribeToHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}
const readHash = () => window.location.hash.slice(1);

/** Storage can be blocked or hold anything, so every read is checked. */
function readSavedChecklist(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
    return Array.isArray(saved) ? saved.filter((item) => typeof item === "string") : [];
  } catch {
    return [];
  }
}

/** Requirements per programme, with a personal checklist remembered on this device. */
export function Requirements() {
  const hash = useSyncExternalStore(subscribeToHash, readHash, () => "");
  const [lastChosen, setLastChosen] = useState("diploma");
  const activeId = isProgramme(hash) ? hash : lastChosen;
  const programme = admissionPrograms.find((item) => item.id === activeId) ?? admissionPrograms[0];

  const [ready, setReady] = useState<string[] | null>(null);
  useEffect(() => {
    const restore = window.setTimeout(() => setReady(readSavedChecklist()));
    return () => window.clearTimeout(restore);
  }, []);

  // A link such as /admissions#ba names a tab, not an element, so scroll to the tabs ourselves.
  useEffect(() => {
    if (isProgramme(readHash())) document.getElementById("requirements")?.scrollIntoView();
  }, []);

  function choose(id: string) {
    setLastChosen(id);
    window.history.replaceState(null, "", `#${id}`);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  }

  function toggle(key: string) {
    const next = ready?.includes(key) ? ready.filter((item) => item !== key) : [...(ready ?? []), key];
    setReady(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // The checklist still works for this visit.
    }
  }

  const keys = programme.requirements.map((_, index) => `${programme.id}-${index}`);
  const readyCount = keys.filter((key) => ready?.includes(key)).length;

  return (
    <Tabs label="Programme" tabs={[...admissionPrograms].reverse()} activeId={programme.id} onChange={choose}>
      {programme.intro && <p className="mb-6 max-w-[70ch]">{programme.intro}</p>}
      <p className="max-w-[70ch] font-semibold">{programme.leadIn}</p>
      <p className="mb-4 mt-1 text-muted" aria-live="polite">
        Tick what you have ready: {readyCount} of {keys.length}. This list stays on your device and is not sent to us.
      </p>
      <ul className="card divide-y divide-line">
        {programme.requirements.map((text, index) => (
          <li key={keys[index]}>
            <label className="flex min-h-12 items-start gap-4 px-4 py-3 hover:bg-crest-tint">
              <input
                type="checkbox"
                checked={ready?.includes(keys[index]) ?? false}
                onChange={() => toggle(keys[index])}
                className="mt-1 size-5 shrink-0 accent-crest"
              />
              {text}
            </label>
          </li>
        ))}
      </ul>
    </Tabs>
  );
}
