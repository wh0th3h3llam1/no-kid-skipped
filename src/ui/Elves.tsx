import { ThinkingOrb } from 'thinking-orbs';
import { AnimatePresence, motion } from 'motion/react';
import { useWorld } from '../state/world';
import { ELVES, ELF_NAMES, type ElfId } from '../../shared/types';
import { elfOrb, elfStateLabel, elfIcon } from './format';
import { Icon } from './Icon';
import { useFeed } from './watch';

const MOVING = new Set(['searching', 'working', 'watching']);

export function ElfOrb({ id, size = 32 }: { id: ElfId; size?: 20 | 32 | 64 }) {
  const st = useWorld((s) => s.snap?.elves[id]?.state ?? 'idle');
  const reduced = useWorld((s) => s.reducedMotion);
  return <ThinkingOrb state={elfOrb[id]} size={size} theme="light" paused={reduced || !MOVING.has(st)} aria-hidden="true" />;
}

export function ElfRail() {
  const elves = useWorld((s) => s.snap?.elves);
  const setFocus = useWorld((s) => s.setFocus);
  return (
    <aside className="elf-rail" aria-label="The five elves" data-lenis-prevent>
      <p className="rail-title">Holiday Help Desk</p>
      <ul>
        {ELVES.map((id) => {
          const e = elves?.[id];
          return (
            <li key={id}>
              <button className="elf-row" onClick={() => setFocus({ kind: 'elf', id })}>
                <ElfOrb id={id} size={32} />
                <span className="elf-text">
                  <span className="elf-name">{ELF_NAMES[id]} <span className={`elf-state s-${e?.state ?? 'idle'}`}>{elfStateLabel[e?.state ?? 'idle']}</span></span>
                  <span className="elf-line">{e?.line || 'Waiting for its first job.'}</span>
                  {e?.simulated && <span className="tag tag-sim">Simulated</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}

export function ElfFeed({ limit = 6 }: { limit?: number }) {
  const items = useFeed((s) => s.items).slice(0, limit);
  return (
    <div className="feed" aria-live="polite">
      {items.length === 0 && <p className="muted">The group chat is quiet. Elf messages appear here as they work.</p>}
      <ul>
        <AnimatePresence initial={false}>
          {items.map((i) => (
            <motion.li key={i.id} layout initial={{ opacity: 0, y: -10, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }}
              transition={{ type: 'spring', duration: 0.4, bounce: 0.15 }} className="feed-item">
              <span className="feed-who">{i.elf === 'you' ? <Icon name="check" size={16} /> : i.elf === 'system' ? <Icon name="spark" size={16} /> : <Icon name={elfIcon[i.elf]} size={16} />}</span>
              <span><strong>{i.elf === 'you' ? 'You' : i.elf === 'system' ? 'Workshop' : ELF_NAMES[i.elf]}</strong> {i.text}{i.simulated && <span className="tag tag-sim">Simulated</span>}</span>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </div>
  );
}
