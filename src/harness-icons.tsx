import type { Harness } from "./model";

// Local monochrome marks; see assets/ICON-SOURCES.md. OMP and Antigravity
// CLI paths are copied verbatim from the official provider logos BB serves
// (/api/v1/system/providers/<id>/logo); viewBox differs per mark.
const marks: Record<Harness, { viewBox: string; paths: string[]; color: string }> = {
  OMP: {
    viewBox: "0 0 64 64",
    paths: ["M10 14h44v9H43v33h-9V23h-9v22h-9V23H10z"],
    color: "#9333ea",
  },
  OpenCode: {
    viewBox: "0 0 24 24",
    paths: ["M22 24H2V0h20zM17 4.8H7v14.4h10z"],
    color: "#8b7cf8",
  },
  "Antigravity CLI": {
    viewBox: "8 12 96 90",
    paths: [
      "M89.6992 93.695C94.3659 97.195 101.366 94.8617 94.9492 88.445C75.6992 69.7783 79.7825 18.445 55.8659 18.445C31.9492 18.445 36.0325 69.7783 16.7825 88.445C9.78251 95.445 17.3658 97.195 22.0325 93.695C40.1159 81.445 38.9492 59.8617 55.8659 59.8617C72.7825 59.8617 71.6159 81.445 89.6992 93.695Z",
    ],
    color: "#4285f4",
  },
};

export function HarnessIcon({ harness }: { harness: Harness }) {
  const mark = marks[harness];
  return (
    <svg
      aria-hidden="true"
      style={{ color: mark.color }}
      viewBox={mark.viewBox}
      width="24"
      height="24"
      fill="currentColor"
      fillRule="evenodd"
    >
      {mark.paths.map((d, index) => (
        <path key={index} d={d} />
      ))}
    </svg>
  );
}
