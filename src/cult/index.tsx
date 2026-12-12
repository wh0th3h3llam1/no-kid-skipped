// Adapted from Cult UI (https://www.cult-ui.com), MIT License, Copyright (c) 2023 Jordan-Gilliam.
// Text Animate and Border Beam Card live here. Direction Aware Tabs' sliding bubble is in ui/Chrome.tsx.
// Texture Button and Texture Card are the .btn and surface styles in styles/app.css.
// The originals use Tailwind; these use this app's own tokens and its reduced-motion switch.
import type { ReactNode } from 'react';
import { motion } from 'motion/react';
import { useWorld } from '../state/world';

/** Text Animate, "whipInUp": the line rises into place once. Split by word so it can wrap; read out as one sentence. */
export function TextAnimate({ lines, className }: { lines: string[]; className?: string }) {
  const text = lines.join(' ');
  const reduced = useWorld((s) => s.reducedMotion);
  if (reduced) return <h1 className={className}>{lines.map((l) => <span key={l} className="ta-line">{l} </span>)}</h1>;
  return (
    <h1 className={className} aria-label={text}>
      <motion.span aria-hidden="true" initial="hidden" animate="visible" variants={{ hidden: {}, visible: { transition: { staggerChildren: 0.07, delayChildren: 0.35 } } }}>
        {lines.map((line) => <span key={line} className="ta-line">{line.split(' ').map((word, i) => (
          <span key={i}><span className="ta-word"><motion.span className="ta-inner" variants={{ hidden: { y: '115%' }, visible: { y: 0, transition: { ease: [0.22, 1, 0.36, 1], duration: 0.8 } } }}>{word}</motion.span></span>{' '}</span>
        ))}</span>)}
      </motion.span>
    </h1>
  );
}

/** Border Beam Card: candlelight travels around the one card that is waiting for the parent. */
export function BorderBeamCard({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`beam-card ${className}`}>{children}</div>;
}
