import type { LedgerSummary } from '../game/types';

interface ClosingLedgerProps {
  ledger: LedgerSummary;
  onNextNight: () => void;
  onRestart: () => void;
}

function Row({ label, value, tone = 'normal' }: { label: string; value: string; tone?: 'normal' | 'ok' | 'bad' }) {
  const color = tone === 'ok' ? 'text-ok' : tone === 'bad' ? 'text-bad' : 'text-enamel';
  return (
    <div className="flex items-center justify-between border-b border-rule/60 py-1.5 text-sm">
      <span className="text-enamel-muted">{label}</span>
      <span className={`font-mono font-medium tabular-nums ${color}`}>{value}</span>
    </div>
  );
}

export function ClosingLedger({ ledger, onNextNight, onRestart }: ClosingLedgerProps) {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-asphalt/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Tutup Buku"
    >
      <div className="w-full max-w-sm rounded-sm border border-rule bg-chalkboard p-6">
        <p className="font-mono text-[11px] tracking-[0.2em] text-amber-lamp uppercase">
          Tutup Buku • Malam {ledger.day}
        </p>
        <h2 className="mt-1 text-2xl font-bold text-enamel">
          {ledger.gameOver ? ledger.gameOverReason ?? 'Warkop Tutup' : 'Rekap Malam'}
        </h2>

        <div className="mt-4">
          <Row label="Modal Awal" value={`Rp ${ledger.openingCash.toLocaleString('id-ID')}`} />
          <Row label="Pemasukan" value={`+Rp ${ledger.revenue.toLocaleString('id-ID')}`} tone="ok" />
          <Row label="Tip" value={`+Rp ${ledger.tips.toLocaleString('id-ID')}`} tone="ok" />
          <Row label="Gas / Biaya" value={`-Rp ${ledger.expenses.toLocaleString('id-ID')}`} tone="bad" />
          <Row label="Terbuang / Ditolak" value={`${ledger.wastedCount} / ${ledger.rejectedCount}`} />
          <Row label="Reputasi" value={`${ledger.reputation.toFixed(1)} ★`} />
          <div className="flex items-center justify-between pt-3 text-base font-semibold">
            <span className="text-enamel">Kas Akhir</span>
            <span className="font-mono text-amber-lamp tabular-nums">
              Rp {ledger.closingCash.toLocaleString('id-ID')}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={ledger.gameOver ? onRestart : onNextNight}
          className="mt-5 w-full cursor-pointer rounded-sm border border-amber-lamp bg-amber-lamp px-4 py-2.5 text-sm font-semibold text-chalkboard hover:bg-[#f0be63] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-lamp"
        >
          {ledger.gameOver ? 'Ulangi' : `Buka Malam ${ledger.day + 1}`}
        </button>
      </div>
    </div>
  );
}

