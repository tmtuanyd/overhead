/** Drawn for this app on a 20-unit grid. Decorative: the button around them has the name. */
const PATHS = {
  play: <path d="M6.5 4.2v11.6L16 10z" fill="currentColor" stroke="none" />,
  pause: <path d="M7 4.5v11M13 4.5v11" strokeWidth="2.6" />,
  slower: <path d="M9.5 5 4.5 10l5 5M15.5 5l-5 5 5 5" />,
  faster: <path d="m4.5 5 5 5-5 5M10.5 5l5 5-5 5" />,
  close: <path d="m5 5 10 10M15 5 5 15" />,
  search: (
    <>
      <circle cx="9" cy="9" r="5" />
      <path d="m13 13 3.5 3.5" />
    </>
  ),
  locate: <path d="M16.5 3.5 3.5 9l5.5 2 2 5.5z" />,
  link: <path d="M8.5 11.5a3 3 0 0 0 4.2 0l3-3a3 3 0 0 0-4.2-4.2l-1 1M11.5 8.5a3 3 0 0 0-4.2 0l-3 3a3 3 0 0 0 4.2 4.2l1-1" />,
  target: (
    <>
      <circle cx="10" cy="10" r="5.5" />
      <path d="M10 2v4M10 14v4M2 10h4M14 10h4" />
    </>
  ),
} as const;

export function Icon({ name }: { readonly name: keyof typeof PATHS }) {
  return (
    <svg
      viewBox="0 0 20 20"
      className="size-5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {PATHS[name]}
    </svg>
  );
}
