// Small consistent icon set (inline SVG, currentColor) for the HUD.
const I = (body, vb = 24) => `<svg viewBox="0 0 ${vb} ${vb}" aria-hidden="true">${body}</svg>`;
export const SVG = {
  gear: I('<path fill="currentColor" d="M19.4 13a7.5 7.5 0 000-2l2.1-1.6-2-3.5-2.5 1a7.6 7.6 0 00-1.7-1L15 3.2h-4l-.4 2.7a7.6 7.6 0 00-1.7 1l-2.5-1-2 3.5L6.6 11a7.5 7.5 0 000 2l-2.1 1.6 2 3.5 2.5-1c.5.4 1.1.7 1.7 1l.4 2.7h4l.4-2.7c.6-.3 1.2-.6 1.7-1l2.5 1 2-3.5zM13 15.5a3.5 3.5 0 110-7 3.5 3.5 0 010 7z" transform="translate(-1 0)"/>'),
  gem: I('<path fill="#bfefff" d="M6 3h12l4 6-10 12L2 9z"/><path fill="#5fc8ff" d="M2 9h20L12 21z"/><path fill="#e8fbff" d="M8 3l-2 6h12l-2-6-4 6z" opacity=".8"/>'),
  map: I('<path fill="currentColor" d="M3 5.5l6-2.5 6 2.5 6-2.5v15.5l-6 2.5-6-2.5-6 2.5zM9 5v12.5l6 2.5V7.5z" opacity=".95"/>'),
  cam: I('<path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" d="M19 12a7 7 0 11-2.05-4.95M19 4v4h-4"/>'),
  expand: I('<path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M7 14l5-5 5 5"/>'),
  sword: I('<path fill="#e9edf5" d="M20.5 3.5l-1 4.6-8.4 8.4-3.6-3.6 8.4-8.4z"/><path fill="#9aa6b8" d="M11.1 16.5l-3.6-3.6 1.2-1.2 3.6 3.6z"/><path fill="#ffcf5a" d="M5.2 13.4l1.4-1.4 5.4 5.4-1.4 1.4zM4.3 17.6l2.1-2.1 2.1 2.1-2.1 2.1z"/><path fill="#8a5a32" d="M3 21l2.6-3.4 .8.8z"/>', 24),
  close: I('<path stroke="currentColor" stroke-width="2.6" stroke-linecap="round" d="M6 6l12 12M18 6L6 18"/>'),
  check: I('<path fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" d="M5 12.5l4.5 4.5L19 7.5"/>'),
  walk: I('<circle cx="13" cy="4.5" r="2.2" fill="currentColor"/><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M10 21l2.5-6 3 3v3M12.5 15l.8-5.5-3.3 1.5-1.5 3.5M13.3 9.5l2.5 3 2.7.5"/>'),
  portal: I('<ellipse cx="12" cy="12" rx="6.5" ry="9" fill="none" stroke="currentColor" stroke-width="2.2"/><ellipse cx="12" cy="12" rx="3" ry="5" fill="currentColor" opacity=".6"/>'),
  quest: I('<path fill="#f2e3c0" d="M6 3h10l3 3v15H6z"/><path fill="#c8963e" d="M4 3h3v18H4z"/><path stroke="#8a5a2a" stroke-width="1.8" stroke-linecap="round" d="M9.5 9h6M9.5 12.5h6M9.5 16h4"/><circle cx="18.5" cy="18.5" r="3.5" fill="#ffcf5a" stroke="#6a4416" stroke-width="1.2"/><path stroke="#6a4416" stroke-width="1.6" d="M18.5 16.8v2.2"/>'),
  plus: I('<path stroke="currentColor" stroke-width="2.6" stroke-linecap="round" d="M12 5v14M5 12h14"/>'),
};
