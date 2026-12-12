// Owner: Agent A. Scene colours come from the design tokens in src/styles/tokens.css (read at runtime).
// FALLBACK mirrors tokens.css only for the case where the stylesheet hasn't loaded (e.g. an isolated test page).
import * as THREE from 'three';
import { CanvasTexture, SRGBColorSpace } from 'three';

const NAMES = ['paper', 'paper-2', 'plaster', 'kraft', 'wood', 'wood-2', 'wood-3', 'wood-4', 'ink', 'ink-2', 'red', 'holly', 'steel', 'brass', 'grey', 'skin', 'snow', 'sky', 'sky-2', 'rubber'] as const;
export type Tone = typeof NAMES[number];

const FALLBACK: Record<Tone, string> = {
  paper: '#efe6d4', 'paper-2': '#e4d7bd', plaster: '#e9dfcb', kraft: '#c79f6a', wood: '#8a5a36', 'wood-2': '#94633d',
  'wood-3': '#7d5130', 'wood-4': '#9d6e45', ink: '#24180f', 'ink-2': '#4a3a2c', red: '#b8322a', holly: '#2e5a3a',
  steel: '#3d5a4c', brass: '#b3893f', grey: '#9a9286', skin: '#e9c7a1', snow: '#fbfaf6', sky: '#dfe6e6', 'sky-2': '#c9d5d6', rubber: '#3a2e25',
};

export function readPalette(): Record<Tone, string> {
  const cs = typeof document !== 'undefined' ? getComputedStyle(document.documentElement) : null;
  const out = {} as Record<Tone, string>;
  for (const n of NAMES) out[n] = (cs?.getPropertyValue(`--${n}`).trim()) || FALLBACK[n];
  return out;
}

export function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!, w, h);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t;
}

export function makeTextures(C: Record<Tone, string>) {
  function labelTex(lines: string[], o: { w?: number; h?: number; size?: number; bg?: string; fg?: string; border?: boolean } = {}) {
    const w = o.w || 512, h = o.h || 192, fs = o.size || 66;
    return canvasTex(w, h, (g) => {
      g.fillStyle = o.bg || C.paper; g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, 18); g.fill();
      if (o.border !== false) { g.strokeStyle = o.fg || C.ink; g.lineWidth = 5; g.stroke(); }
      g.fillStyle = o.fg || C.ink; g.textAlign = 'center'; g.textBaseline = 'middle';
      lines.forEach((ln, i) => {
        let size = i === 0 ? fs : Math.round(fs * 0.6);
        g.font = i === 0 ? `760 ${size}px "Bricolage Grotesque", sans-serif` : `500 ${size}px "Public Sans", sans-serif`;
        while (g.measureText(ln).width > w - 36 && size > 18) { size -= 2; g.font = i === 0 ? `760 ${size}px "Bricolage Grotesque", sans-serif` : `500 ${size}px "Public Sans", sans-serif`; }
        g.fillText(ln, w / 2, h / 2 + (i - (lines.length - 1) / 2) * fs * 1.1);
      });
    });
  }
  function stampTex(l1: string, l2: string, col: string) {
    return canvasTex(256, 256, (g) => {
      g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 12;
      g.beginPath(); g.arc(128, 128, 110, 0, Math.PI * 2); g.stroke();
      g.lineWidth = 4; g.beginPath(); g.arc(128, 128, 90, 0, Math.PI * 2); g.stroke();
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '800 44px "Bricolage Grotesque", sans-serif'; g.fillText(l1, 128, 112);
      g.font = '600 28px "Public Sans", sans-serif'; g.fillText(l2, 128, 158);
    });
  }
  function flakeTex() {
    return canvasTex(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 30); gr.addColorStop(0, C.snow); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); });
  }
  return { labelTex, stampTex, flakeTex };
}

export const V3 = THREE.Vector3;
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const ease = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
export const smooth = (a: number, b: number, v: number) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
export const damp = (a: number, b: number, l: number, dt: number) => lerp(a, b, 1 - Math.exp(-l * dt));
