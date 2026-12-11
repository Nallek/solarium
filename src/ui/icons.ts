import { FloraId, TabId } from '../game/types';

export function tabIconSvg(tab: TabId): string {
  switch (tab) {
    case 'terrace':
      return `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M3 12h2M19 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>`;
    case 'garden':
      return `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20V10"/><path d="M12 14c-4.5 0-7-2.8-7-7 4.2 0 7 2.5 7 7z"/><path d="M12 11c4.5 0 7-2.5 7-6.5-4.2 0-7 2.3-7 6.5z"/></svg>`;
    case 'orrery':
      return `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="3" r="1.4" fill="currentColor"/><circle cx="16.5" cy="12" r="1.3" fill="currentColor"/></svg>`;
    case 'atelier':
      return `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 3 20 8.5 20 15.5 12 21 4 15.5 4 8.5 12 3"/><circle cx="12" cy="12" r="3"/></svg>`;
    case 'sky':
      return `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.3L19 10l-5.1 1.7L12 17l-1.9-5.3L5 10l5.1-1.7L12 3z"/><circle cx="18.5" cy="17.5" r="1.2" fill="currentColor"/></svg>`;
  }
}

export function floraSvgGlyph(flora: FloraId, cx: number, cy: number, color: string): string {
  switch (flora) {
    case 'sunmoss':
      return `
        <g transform="translate(${cx},${cy})" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round">
          <ellipse cx="0" cy="4" rx="10" ry="5.5" fill="${color}" fill-opacity="0.22"/>
          <circle cx="0" cy="-2" r="3.6" fill="${color}" fill-opacity="0.75"/>
          <path d="M0 -8.5v2M-6.5 -4.5l1.5 1M6.5 -4.5l-1.5 1"/>
        </g>`;
    case 'dewcup':
      return `
        <g transform="translate(${cx},${cy})" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
          <path d="M0 9V1"/>
          <path d="M-7 -2c0 5 3.2 7 7 7s7-2 7-7H-7z" fill="${color}" fill-opacity="0.24"/>
          <circle cx="0" cy="-6.5" r="2.2" fill="${color}"/>
        </g>`;
    case 'amberbell':
      return `
        <g transform="translate(${cx},${cy})" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
          <path d="M-4 9C-4 -1 -2 -8 4 -7"/>
          <path d="M4 -7c3.5 0 5.5 3.5 5.5 7.5H-1.5C-1.5 -3.5 0.5 -7 4 -7z" fill="${color}" fill-opacity="0.28"/>
          <circle cx="4" cy="2.5" r="1.6" fill="${color}"/>
        </g>`;
    case 'moonlily':
      return `
        <g transform="translate(${cx},${cy})" fill="none" stroke="${color}" stroke-width="1.5" stroke-linecap="round">
          <path d="M0 9V0"/>
          <path d="M0 1C-6 -1 -8 -6 -4 -9C-1 -6 0 -2 0 1z" fill="${color}" fill-opacity="0.28"/>
          <path d="M0 1C6 -1 8 -6 4 -9C1 -6 0 -2 0 1z" fill="${color}" fill-opacity="0.28"/>
          <circle cx="0" cy="-6" r="1.8" fill="${color}"/>
        </g>`;
    case 'glassreed':
      return `
        <g transform="translate(${cx},${cy})" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
          <polygon points="0,-10 4.5,0 0,9 -4.5,0" fill="${color}" fill-opacity="0.24"/>
          <path d="M0 -10V9M-6 4l2.5 -4M6 4l-2.5 -4"/>
        </g>`;
  }
}

export const UI_ICONS = {
  journal: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>`,
  sun: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>`,
  moon: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>`,
  settings: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
  close: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>`,
};
