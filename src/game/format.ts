import { ResourceCost, ResourceId } from './types';

export const RESOURCE_META: Record<
  ResourceId,
  { name: string; short: string; color: string; symbol: string }
> = {
  light: { name: 'Sunlight', short: 'Light', color: '#C28F3E', symbol: '☀' },
  dew: { name: 'Dew', short: 'Dew', color: '#4E7D8C', symbol: '◈' },
  pollen: { name: 'Amber Pollen', short: 'Pollen', color: '#BC6C4D', symbol: '✦' },
  aether: { name: 'Aether', short: 'Aether', color: '#6E669A', symbol: '✧' },
  starlight: { name: 'Starlight', short: 'Stars', color: '#A38B59', symbol: '✶' },
};

export function formatNumber(n: number, decimals = 1): string {
  if (!Number.isFinite(n)) return '0';
  const abs = Math.abs(n);
  if (abs < 0.005) return '0';
  if (abs < 10) return n.toFixed(decimals === 0 ? 0 : 1).replace(/\.0$/, '');
  if (abs < 1000) return Math.floor(n).toLocaleString('en-US');
  const units = ['K', 'M', 'B', 'T', 'Qa', 'Qi'];
  let unitIdx = -1;
  let value = n;
  while (Math.abs(value) >= 1000 && unitIdx < units.length - 1) {
    value /= 1000;
    unitIdx++;
  }
  const precision = Math.abs(value) >= 100 ? 0 : Math.abs(value) >= 10 ? 1 : 2;
  return `${value.toFixed(precision).replace(/\.0+$/, '').replace(/(\.\d*[1-9])0+$/, '$1')}${units[unitIdx]}`;
}

export function formatRate(n: number): string {
  if (n <= 0.001) return '0/s';
  if (n < 10) return `${n.toFixed(1)}/s`;
  return `${formatNumber(n, 1)}/s`;
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const remS = s % 60;
  if (m < 60) return remS > 0 ? `${m}m ${remS}s` : `${m}m`;
  const h = Math.floor(m / 60);
  const remM = m % 60;
  return remM > 0 ? `${h}h ${remM}m` : `${h}h`;
}

export function formatCost(cost: ResourceCost): string {
  const parts: string[] = [];
  (Object.keys(cost) as ResourceId[]).forEach((key) => {
    const val = cost[key];
    if (val && val > 0) {
      parts.push(`${formatNumber(val, 0)} ${RESOURCE_META[key].short}`);
    }
  });
  return parts.join(' · ');
}
