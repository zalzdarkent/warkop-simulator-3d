interface StartOverlayProps {
  hasSave: boolean;
  onStart: (continueSave: boolean) => void;
}

export function StartOverlay({ hasSave, onStart }: StartOverlayProps) {
  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-between bg-asphalt/35 p-8 sm:p-12">
      <div className="max-w-md pt-6">
        <p className="font-mono text-xs tracking-[0.26em] text-amber-lamp uppercase">
          Malam • Gerobak Pinggir Jalan
        </p>
        <h1 className="mt-2 text-5xl font-bold tracking-tight text-enamel sm:text-6xl">
          WARKOP
        </h1>
        <p className="mt-2 text-sm text-enamel-muted">
          Seduh, rebus, jaga api, dan layani tongkrongan malam.
        </p>

        <div className="mt-7 flex items-center gap-3">
          <button
            type="button"
            onClick={() => onStart(false)}
            className="cursor-pointer rounded-sm border border-amber-lamp bg-amber-lamp px-6 py-2.5 text-sm font-semibold text-chalkboard transition-colors hover:bg-[#f0be63] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-lamp"
          >
            {hasSave ? 'Mulai Baru' : 'Buka Warkop'}
          </button>
          {hasSave && (
            <button
              type="button"
              onClick={() => onStart(true)}
              className="cursor-pointer rounded-sm border border-rule bg-chalkboard/85 px-5 py-2.5 text-sm font-medium text-enamel transition-colors hover:border-amber-lamp/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-lamp"
            >
              Lanjut
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-enamel-muted">
        <span className="inline-flex items-center gap-1.5">
          <kbd className="keycap">WASD</kbd> Gerak
        </span>
        <span className="inline-flex items-center gap-1.5">
          <kbd className="keycap">LMB</kbd> Ambil / Tahan Aksi
        </span>
        <span className="inline-flex items-center gap-1.5">
          <kbd className="keycap">RMB</kbd> Taruh
        </span>
        <span className="inline-flex items-center gap-1.5">
          <kbd className="keycap">E</kbd> Saji / Uang / Gas
        </span>
        <span className="inline-flex items-center gap-1.5">
          <kbd className="keycap">Scroll</kbd> Api Kompor
        </span>
        <span className="inline-flex items-center gap-1.5">
          <kbd className="keycap">Tab</kbd> Catatan
        </span>
      </div>
    </div>
  );
}

