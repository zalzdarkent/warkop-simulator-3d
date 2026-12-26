import { useEffect, useRef, useState } from 'react';
import { createWarkopEngine, type WarkopEngine } from './game/engine';
import type { HudSnapshot, SettingsState } from './game/types';
import { ClosingLedger } from './ui/ClosingLedger';
import { CrosshairPrompt } from './ui/CrosshairPrompt';
import { OrderBubble, describeOrderItem } from './ui/OrderBubble';
import { PauseOverlay } from './ui/PauseOverlay';
import { StartOverlay } from './ui/StartOverlay';

const INITIAL_SETTINGS: SettingsState = {
  muted: false,
  reducedMotion: false,
  graphicsLow: false,
  sensitivity: 1.0,
};

export function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<WarkopEngine | null>(null);
  const [snap, setSnap] = useState<HudSnapshot | null>(null);
  const [settings, setSettings] = useState<SettingsState>(INITIAL_SETTINGS);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const engine = createWarkopEngine(el, (next) => setSnap(next));
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleUpdateSettings = (partial: Partial<SettingsState>) => {
    setSettings((prev) => {
      const next = { ...prev, ...partial };
      engineRef.current?.updateSettings(partial);
      return next;
    });
  };

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-asphalt text-enamel">
      {/* Fullscreen 3D Canvas — zero web navbar/header */}
      <div ref={mountRef} className="h-full w-full cursor-crosshair" />

      {snap?.phase === 'title' && (
        <StartOverlay
          hasSave={snap.hasSave}
          onStart={(cont) => engineRef.current?.startNewOrContinue(cont)}
        />
      )}

      {snap?.phase === 'playing' && (
        <>
          {/* Ultra-minimal corner counters only */}
          <div className="pointer-events-none fixed top-4 left-4 z-20 flex items-center gap-3 font-mono text-xs tabular-nums">
            <span className="rounded-sm border border-rule bg-chalkboard/80 px-2 py-1 text-enamel">
              {snap.clockText}
            </span>
            <span className="rounded-sm border border-rule bg-chalkboard/80 px-2 py-1 text-amber-lamp">
              Rp {snap.cash.toLocaleString('id-ID')}
            </span>
            <span
              className={`rounded-sm border px-2 py-1 ${
                snap.lpg <= 15
                  ? 'border-bad/80 bg-bad/20 text-bad'
                  : 'border-rule bg-chalkboard/80 text-enamel-muted'
              }`}
            >
              LPG {snap.lpg}%
            </span>
          </div>

          <button
            type="button"
            aria-label={snap.muted ? 'Nyalakan Suara' : 'Bisukan Suara'}
            onClick={() => handleUpdateSettings({ muted: !settings.muted })}
            className="fixed top-4 right-4 z-20 cursor-pointer rounded-sm border border-rule bg-chalkboard/80 px-2 py-1 font-mono text-xs text-enamel-muted hover:border-amber-lamp/70 hover:text-enamel focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-lamp"
          >
            {snap.muted ? 'MUTE' : 'SFX'}
          </button>

          {/* World-projected icon order bubbles */}
          {snap.bubbles.map((b) => (
            <OrderBubble key={b.instanceId} bubble={b} />
          ))}

          {/* Transient micro-notice (<=4 words) */}
          {snap.activeNotice && (
            <div
              role="status"
              className="pointer-events-none fixed top-14 left-1/2 z-20 -translate-x-1/2 rounded-sm border border-amber-lamp/60 bg-chalkboard/90 px-3 py-1 text-xs font-medium text-enamel"
            >
              {snap.activeNotice}
            </div>
          )}

          {/* Crosshair + contextual micro prompt + hold arc */}
          {snap.pointerLocked ? (
            <CrosshairPrompt
              promptText={snap.promptText}
              holdProgress01={snap.holdProgress01}
            />
          ) : (
            <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center">
              <div className="rounded-sm border border-amber-lamp/70 bg-chalkboard/90 px-3 py-1.5 text-xs font-medium text-enamel">
                Klik layar untuk kontrol kamera
              </div>
            </div>
          )}

          {/* Held item indicator (bottom left corner) */}
          {snap.heldLabel && (
            <div className="pointer-events-none fixed bottom-4 left-4 z-20 rounded-sm border border-rule bg-chalkboard/85 px-2.5 py-1 text-xs font-medium text-enamel">
              {snap.heldLabel}
            </div>
          )}

          {/* Compact pinned order slip (auto-shows after taking order [E], or all orders while holding Tab) */}
          {snap.activeOrders.filter((o) => snap.orderClipOpen || o.orderTaken || o.phase === 'paying').length > 0 && (
            <div className="pointer-events-none fixed top-14 right-4 z-20 flex w-56 flex-col gap-2">
              {snap.activeOrders
                .filter((o) => snap.orderClipOpen || o.orderTaken || o.phase === 'paying')
                .map((o) => (
                  <div
                    key={o.instanceId}
                    className="rounded-sm border border-rule bg-chalkboard/90 px-2.5 py-2"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-rule/60 pb-1">
                      <span className="text-xs font-semibold text-enamel">{o.name}</span>
                      <span className="font-mono text-[10px] text-enamel-muted tabular-nums">
                        {o.phase === 'paying'
                          ? 'BAYAR'
                          : o.orderTaken
                            ? `${Math.round(o.patience01 * 100)}%`
                            : 'BARU [E]'}
                      </span>
                    </div>

                    {o.phase === 'paying' ? (
                      <div className="mt-1.5 space-y-0.5 font-mono text-[11px] tabular-nums">
                        <div className="flex justify-between text-enamel-muted">
                          <span>Uang</span>
                          <span className="text-enamel">Rp {o.paidCash.toLocaleString('id-ID')}</span>
                        </div>
                        <div className="flex justify-between text-amber-lamp">
                          <span>Kembali</span>
                          <span>Rp {o.expectedChange.toLocaleString('id-ID')}</span>
                        </div>
                      </div>
                    ) : (
                      <ul className="mt-1.5 space-y-1">
                        {o.items.map((it, idx) => {
                          const done = o.fulfilledIndices.includes(idx);
                          const desc = describeOrderItem(it);
                          return (
                            <li
                              key={idx}
                              className={`text-[11px] leading-snug ${done ? 'text-ok/70 line-through' : 'text-enamel'}`}
                            >
                              <div className="flex items-center justify-between gap-1 font-medium">
                                <span>
                                  {done ? '✓ ' : '• '}
                                  {desc.title}
                                </span>
                                <span className="font-mono text-[10px] text-amber-lamp">{desc.detail}</span>
                              </div>
                              {!done && (
                                <p className="pl-2.5 text-[10px] text-enamel-muted">{desc.steps}</p>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                ))}
            </div>
          )}

          {/* Live 3D cash drawer helper strip (keyboard 1-5, 0 reset, Enter — zero pause!) */}
          {snap.drawerOpen && (() => {
            const payingOrder = snap.activeOrders.find((o) => o.phase === 'paying');
            const target = payingOrder?.expectedChange ?? null;
            const exact = target !== null && snap.selectedChange === target;
            const over = target !== null && snap.selectedChange > target;
            return (
              <div className="pointer-events-none fixed bottom-14 left-1/2 z-20 flex -translate-x-1/2 flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-sm border border-amber-lamp/70 bg-chalkboard/92 px-3 py-2 text-xs">
                <span
                  className={`font-mono font-medium tabular-nums ${
                    exact ? 'text-ok' : over ? 'text-bad' : 'text-amber-lamp'
                  }`}
                >
                  Balik: Rp {snap.selectedChange.toLocaleString('id-ID')}
                  {target !== null && ` / Rp ${target.toLocaleString('id-ID')}`}
                </span>
                <span className="text-enamel-muted">
                  <kbd className="keycap">1</kbd> 1k <kbd className="keycap">2</kbd> 2k{' '}
                  <kbd className="keycap">3</kbd> 5k <kbd className="keycap">4</kbd> 10k{' '}
                  <kbd className="keycap">5</kbd> 20k <kbd className="keycap">0</kbd> Reset{' '}
                  <kbd className="keycap">Enter</kbd> Serah
                </span>
              </div>
            );
          })()}
        </>
      )}

      {snap?.phase === 'paused' && (
        <PauseOverlay
          settings={settings}
          onResume={() => engineRef.current?.resume()}
          onRestart={() => engineRef.current?.restartNight()}
          onUpdateSettings={handleUpdateSettings}
        />
      )}

      {(snap?.phase === 'ledger' || snap?.phase === 'gameover') && snap.ledger && (
        <ClosingLedger
          ledger={snap.ledger}
          onNextNight={() => engineRef.current?.nextNight()}
          onRestart={() => engineRef.current?.restartNight()}
        />
      )}
    </main>
  );
}
