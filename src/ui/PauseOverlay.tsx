import type { SettingsState } from '../game/types';

interface PauseOverlayProps {
  settings: SettingsState;
  onResume: () => void;
  onRestart: () => void;
  onUpdateSettings: (partial: Partial<SettingsState>) => void;
}

export function PauseOverlay({
  settings,
  onResume,
  onRestart,
  onUpdateSettings,
}: PauseOverlayProps) {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-asphalt/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Menu Jeda"
    >
      <div className="w-full max-w-xs rounded-sm border border-rule bg-chalkboard p-5">
        <h2 className="text-lg font-semibold tracking-tight text-enamel">Jeda</h2>

        <div className="mt-4 space-y-3 border-y border-rule py-4 text-sm">
          <label className="flex items-center justify-between gap-2 text-enamel">
            <span>Suara</span>
            <input
              type="checkbox"
              checked={!settings.muted}
              onChange={(e) => onUpdateSettings({ muted: !e.target.checked })}
              className="h-4 w-4 accent-amber-lamp"
            />
          </label>

          <label className="flex items-center justify-between gap-2 text-enamel">
            <span>Minim Gerak</span>
            <input
              type="checkbox"
              checked={settings.reducedMotion}
              onChange={(e) => onUpdateSettings({ reducedMotion: e.target.checked })}
              className="h-4 w-4 accent-amber-lamp"
            />
          </label>

          <label className="flex items-center justify-between gap-2 text-enamel">
            <span>Grafis Ringan</span>
            <input
              type="checkbox"
              checked={settings.graphicsLow}
              onChange={(e) => onUpdateSettings({ graphicsLow: e.target.checked })}
              className="h-4 w-4 accent-amber-lamp"
            />
          </label>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs text-enamel-muted">
              <label htmlFor="sens-range">Sensitivitas Mouse</label>
              <span className="font-mono tabular-nums">{settings.sensitivity.toFixed(1)}×</span>
            </div>
            <input
              id="sens-range"
              type="range"
              min="0.4"
              max="2.0"
              step="0.1"
              value={settings.sensitivity}
              onChange={(e) => onUpdateSettings({ sensitivity: Number(e.target.value) })}
              className="w-full accent-amber-lamp"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            onClick={onResume}
            className="cursor-pointer rounded-sm border border-amber-lamp bg-amber-lamp px-4 py-2 text-sm font-semibold text-chalkboard hover:bg-[#f0be63] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-lamp"
          >
            Lanjut
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="cursor-pointer rounded-sm border border-rule bg-chalkboard-elevated px-4 py-2 text-sm font-medium text-enamel hover:border-amber-lamp/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-lamp"
          >
            Ulangi Malam
          </button>
        </div>
      </div>
    </div>
  );
}

