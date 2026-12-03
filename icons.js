// A small set of stroke icons for navigation and controls.
const paths = {
  patient:
    '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  reception:
    '<path d="M4 20v-2a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v2m1-8a4 4 0 0 1 4 4v3"/><circle cx="10" cy="7" r="4"/>',
  board:
    '<rect x="2" y="3" width="20" height="14" rx="3"/><path d="M8 21h8m-4-4v4"/>',
  insights: '<path d="M4 3v17h17M8 15v-4m5 4V7m5 8v-6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  ticket:
    '<path d="M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4zM15 7v2m0 2v2m0 2v2"/>',
  arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
  search: '<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',
  pulse: '<path d="M2 12h5l3-8 4 16 3-8h5"/>',
  door: '<path d="M4 21h16M6 20V4h12v16m-4-8h1"/>',
};
export function icon(name) {
  return (
    '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
    paths[name] +
    "</svg>"
  );
}
