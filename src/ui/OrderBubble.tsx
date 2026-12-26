import type { OrderItemSpec, ProjectedBubble } from '../game/types';

export function describeOrderItem(it: OrderItemSpec): { title: string; detail: string; short: string; steps: string } {
  if (it.kind === 'kopi_item') {
    const gulaLabel = it.sugarScoops === 0 ? 'Tanpa gula' : it.sugarScoops === 1 ? '½ gula (1x)' : 'Manis (2x)';
    const shortGula = it.sugarScoops === 0 ? '0g' : it.sugarScoops === 1 ? '1g' : '2g';
    return {
      title: 'Kopi Item',
      detail: gulaLabel,
      short: `Kopi ${shortGula}`,
      steps: `Sachet + gula ${it.sugarScoops}x + air panas + aduk`,
    };
  }
  const matang = it.doneness === 'al_dente' ? '½ Mateng' : 'Mateng Pas';
  return {
    title: 'Mie Rebus',
    detail: matang,
    short: it.doneness === 'al_dente' ? 'Mie ½' : 'Mie Pas',
    steps: 'Air panci + rebus mie + tuang mangkok',
  };
}

function CoffeeIcon() {
  return (
    <svg className="h-3.5 w-3.5 shrink-0 text-amber-lamp" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M5 6h12l-1.5 14h-9L5 6Z" />
      <path d="M8 2c0 1.5 1 1.5 1 3M13 2c0 1.5 1 1.5 1 3" strokeLinecap="round" />
    </svg>
  );
}

function NoodleIcon() {
  return (
    <svg className="h-3.5 w-3.5 shrink-0 text-enamel" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M3 12h18a9 9 0 0 1-18 0Z" />
      <path d="M7 9c1.5-2 3.5-2 5 0s3.5 2 5 0" strokeLinecap="round" />
    </svg>
  );
}

export function OrderIconRow({ items, fulfilledIndices }: { items: OrderItemSpec[]; fulfilledIndices: number[] }) {
  return (
    <div className="flex items-center gap-1.5">
      {items.map((it, idx) => {
        const done = fulfilledIndices.includes(idx);
        const desc = describeOrderItem(it);
        return (
          <div
            key={idx}
            className={`inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 text-[11px] font-medium ${
              done ? 'border-ok/60 bg-ok/15 text-enamel/60 line-through' : 'border-rule bg-chalkboard-elevated text-enamel'
            }`}
          >
            {it.kind === 'kopi_item' ? <CoffeeIcon /> : <NoodleIcon />}
            <span>{desc.short}</span>
          </div>
        );
      })}
    </div>
  );
}

export function OrderBubble({ bubble }: { bubble: ProjectedBubble }) {
  if (!bubble.visible) return null;

  const urgent = bubble.patience01 < 0.3;
  const barColor = urgent ? 'bg-bad' : bubble.patience01 < 0.6 ? 'bg-warn' : 'bg-ok';

  return (
    <div
      className="pointer-events-none fixed z-10 -translate-x-1/2 -translate-y-full"
      style={{ left: `${bubble.x}px`, top: `${bubble.y}px` }}
    >
      <div
        className={`flex flex-col items-center gap-1 rounded-sm border px-2 py-1.5 ${
          urgent ? 'border-bad/80 bg-chalkboard/95' : 'border-rule bg-chalkboard/90'
        }`}
      >
        {bubble.reaction ? (
          <span className="text-xs font-semibold text-enamel">{bubble.reaction}</span>
        ) : bubble.phase === 'paying' ? (
          <div className="flex items-center gap-1.5 font-mono text-xs text-amber-lamp tabular-nums">
            <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="2" y="6" width="20" height="12" rx="1" />
              <circle cx="12" cy="12" r="2.5" />
            </svg>
            <span>Bayar Rp {bubble.paidCash.toLocaleString('id-ID')}</span>
          </div>
        ) : (
          <div className="flex items-center gap-1.5">
            {bubble.phase === 'waiting_order' && (
              <kbd className="keycap">E</kbd>
            )}
            <OrderIconRow items={bubble.items} fulfilledIndices={bubble.fulfilledIndices} />
          </div>
        )}

        {(bubble.phase === 'waiting_order' || bubble.phase === 'observing_prep') && (
          <div className="flex w-full items-center gap-1">
            {urgent && <span className="text-[10px] font-bold text-bad" aria-label="Buru-buru">!</span>}
            <div className="h-1 flex-1 overflow-hidden bg-enamel/15">
              <div
                className={`h-full transition-all duration-150 ${barColor}`}
                style={{ width: `${Math.round(bubble.patience01 * 100)}%` }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
