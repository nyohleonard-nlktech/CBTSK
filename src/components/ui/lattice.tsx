import { useId } from "react";

/**
 * The breeze-block screen on the wall of the Kumba academic complex, drawn as a repeating pattern.
 * It takes the current text colour and fills its container. Purely decorative.
 */
export function Lattice({ className = "" }: { className?: string }) {
  const id = useId();
  return (
    <svg aria-hidden="true" className={`block ${className}`} width="100%" height="100%">
      <defs>
        <pattern id={id} width="32" height="32" patternUnits="userSpaceOnUse">
          <path fill="currentColor" d="M16 3h5v4h4v4h4v5h-26v-5h4v-4h4v-4z" />
          <path fill="currentColor" d="M0 19h5v4h4v4h4v5h-13zM32 19h-5v4h-4v4h-4v5h13z" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}
