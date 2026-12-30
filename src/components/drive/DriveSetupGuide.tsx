import { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Copy,
  Download,
  ExternalLink,
  X,
} from 'lucide-react';
import codeGsRaw from '../../../apps-script/Code.gs?raw';
import appsScriptJsonRaw from '../../../apps-script/appsscript.json?raw';
import { useStore } from '../../context/StoreContext';

type CodeTab = 'code' | 'manifest';

function copyTextFallback(text: string): boolean {
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function DriveSetupGuideModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { toast } = useStore();
  const [activeTab, setActiveTab] = useState<CodeTab>('code');
  const [copiedTab, setCopiedTab] = useState<CodeTab | null>(null);

  if (!open) return null;

  const activeContent = activeTab === 'code' ? codeGsRaw : appsScriptJsonRaw;
  const activeFilename = activeTab === 'code' ? 'Code.gs' : 'appsscript.json';

  const handleCopy = async (tab: CodeTab) => {
    const content = tab === 'code' ? codeGsRaw : appsScriptJsonRaw;
    let success = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(content);
        success = true;
      }
    } catch {
      success = false;
    }
    if (!success) {
      success = copyTextFallback(content);
    }

    if (success) {
      setCopiedTab(tab);
      toast(`Isi ${tab === 'code' ? 'Code.gs' : 'appsscript.json'} berhasil disalin.`);
      window.setTimeout(() => {
        setCopiedTab((prev) => (prev === tab ? null : prev));
      }, 2500);
    } else {
      toast('Gagal menyalin otomatis. Silakan blok teks kode lalu tekan Salin.', 'error');
    }
  };

  const handleDownload = (tab: CodeTab) => {
    const content = tab === 'code' ? codeGsRaw : appsScriptJsonRaw;
    const filename = tab === 'code' ? 'Code.gs' : 'appsscript.json';
    const mime = tab === 'code' ? 'text/plain;charset=utf-8' : 'application/json;charset=utf-8';
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    toast(`File ${filename} berhasil diunduh.`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drive-guide-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl accent-soft-bg flex items-center justify-center shrink-0 mt-0.5">
              <BookOpen className="w-4 h-4 accent-text" />
            </div>
            <div className="min-w-0">
              <h2
                id="drive-guide-title"
                className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 leading-tight"
              >
                Panduan Menghubungkan Google Drive
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Salin kode Google Apps Script di bawah ini agar seluruh data tersimpan di Drive
                pribadi Anda sendiri.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0 min-h-[40px] min-w-[40px] flex items-center justify-center"
            aria-label="Tutup panduan"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6 text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
          {/* Quick link */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 px-4 py-3">
            <div className="text-xs text-slate-600 dark:text-slate-300">
              Belum membuka editor Google Apps Script? Buka terlebih dahulu di tab baru.
            </div>
            <a
              href="https://script.google.com"
              target="_blank"
              rel="noopener noreferrer"
              className="accent-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold min-h-[40px] whitespace-nowrap"
            >
              <span>Buka script.google.com</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          {/* 4 Steps */}
          <div className="space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Langkah Pemasangan (Hanya Sekali)
            </h3>

            <ol className="space-y-4">
              <li className="flex gap-3">
                <span className="w-6 h-6 rounded-lg accent-soft-bg text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                  1
                </span>
                <div className="space-y-1 text-xs sm:text-sm min-w-0">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    Buat proyek Apps Script & tempel dua file kode
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">
                    Login ke <strong>script.google.com</strong> → klik{' '}
                    <strong>Proyek Baru</strong> → beri nama <strong>JurnalE Backend</strong>.
                    Hapus isi bawaan <code>Code.gs</code>, lalu salin kode dari tab{' '}
                    <strong>Code.gs</strong> di bagian bawah panduan ini dan tempelkan.
                  </p>
                  <p className="text-slate-600 dark:text-slate-300">
                    Selanjutnya klik ikon roda gigi <strong>Setelan Proyek</strong> (panel kiri) →
                    centang <strong>Tampilkan file manifes “appsscript.json” di editor</strong>.
                    Kembali ke Editor, buka <code>appsscript.json</code>, lalu ganti isinya dengan
                    kode dari tab <strong>appsscript.json</strong> di bawah. Tekan{' '}
                    <strong>Ctrl + S</strong> untuk menyimpan.
                  </p>
                </div>
              </li>

              <li className="flex gap-3">
                <span className="w-6 h-6 rounded-lg accent-soft-bg text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                  2
                </span>
                <div className="space-y-2 text-xs sm:text-sm min-w-0">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    Deploy sebagai Web App (Perhatikan 2 aturan wajib)
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">
                    Klik <strong>Terapkan (Deploy)</strong> →{' '}
                    <strong>Penerapan baru (New deployment)</strong> → klik ikon roda gigi di
                    sebelah <em>Pilih jenis</em> → pilih <strong>Aplikasi web (Web app)</strong>.
                  </p>
                  <div className="rounded-xl border border-amber-200 dark:border-amber-900/70 bg-amber-50 dark:bg-amber-950/40 p-3 space-y-1 text-xs text-amber-900 dark:text-amber-200">
                    <div className="flex items-center gap-1.5 font-semibold">
                      <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                      <span>Pengaturan Deployment Wajib (Agar Tidak Terblokir CORS):</span>
                    </div>
                    <ul className="list-disc list-inside space-y-0.5">
                      <li>
                        <strong>Jalankan sebagai (Execute as):</strong> pilih{' '}
                        <strong>Saya (Me)</strong>.
                      </li>
                      <li>
                        <strong>Siapa yang memiliki akses (Who has access):</strong> pilih{' '}
                        <strong>Siapa saja (Anyone)</strong> — <em>bukan</em> “Siapa saja yang
                        memiliki Akun Google”.
                      </li>
                    </ul>
                    <p className="pt-1 text-[11px] opacity-90">
                      Setiap guru men-deploy skrip ini di akun Google masing-masing.{' '}
                      <strong>Jangan bagikan URL /exec pribadi Anda ke orang lain</strong> agar data
                      di Drive Anda tetap aman dan privat.
                    </p>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">
                    Klik <strong>Terapkan</strong>, lalu salin URL Aplikasi web yang berakhiran{' '}
                    <code>/exec</code> (bukan <code>/dev</code>).
                  </p>
                </div>
              </li>

              <li className="flex gap-3">
                <span className="w-6 h-6 rounded-lg accent-soft-bg text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                  3
                </span>
                <div className="space-y-1 text-xs sm:text-sm min-w-0">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    Setujui izin Google & cek status aktif
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">
                    Saat Google meminta izin akses pada proses Deploy, klik{' '}
                    <strong>Lanjutan</strong> → <strong>Buka JurnalE Backend (tidak aman)</strong>{' '}
                    → centang izin yang diminta → <strong>Lanjutkan</strong>. Untuk memastikan sudah
                    benar, buka URL <code>/exec</code> di jendela <strong>Samaran / Incognito</strong>
                    — harus langsung tampil teks JSON <em>“Backend JurnalE aktif...”</em> tanpa
                    diminta login Google.
                  </p>
                </div>
              </li>

              <li className="flex gap-3">
                <span className="w-6 h-6 rounded-lg accent-soft-bg text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                  4
                </span>
                <div className="space-y-1 text-xs sm:text-sm min-w-0">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    Tempel URL /exec ke JurnalE
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">
                    Tutup panduan ini, tempelkan URL <code>/exec</code> ke kolom{' '}
                    <strong>URL Web App Google Apps Script</strong>, lalu klik{' '}
                    <strong>Simpan & Uji Koneksi</strong>. JurnalE otomatis membuat folder{' '}
                    <strong>JurnalE</strong> dan file <strong>Database JurnalE</strong> (15 sheet)
                    di Google Drive pribadi Anda.
                  </p>
                </div>
              </li>
            </ol>
          </div>

          {/* Copyable Source Code */}
          <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Kode Google Apps Script Siap Salin
              </h3>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleCopy(activeTab)}
                  className="accent-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold min-h-[38px] cursor-pointer whitespace-nowrap"
                >
                  {copiedTab === activeTab ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Tersalin!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Salin {activeFilename}</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleDownload(activeTab)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 min-h-[38px] cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh</span>
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1 border-b border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setActiveTab('code')}
                className={`px-3.5 py-2 text-xs font-semibold border-b-2 -mb-px cursor-pointer transition-colors ${
                  activeTab === 'code'
                    ? 'border-[var(--accent)] accent-text'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                1. Code.gs
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('manifest')}
                className={`px-3.5 py-2 text-xs font-semibold border-b-2 -mb-px cursor-pointer transition-colors ${
                  activeTab === 'manifest'
                    ? 'border-[var(--accent)] accent-text'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                2. appsscript.json
              </button>
            </div>

            <pre className="max-h-72 overflow-auto rounded-xl bg-slate-950 text-slate-100 p-4 text-[11px] leading-relaxed font-mono border border-slate-800">
              <code>{activeContent}</code>
            </pre>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Pastikan kedua file (<strong>Code.gs</strong> dan <strong>appsscript.json</strong>)
              keduanya disalin ke proyek Google Apps Script Anda sebelum menekan Deploy.
            </p>
          </div>

          {/* Troubleshooting */}
          <details className="rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-3 text-xs text-slate-600 dark:text-slate-300 space-y-2">
            <summary className="font-semibold text-slate-800 dark:text-slate-100 cursor-pointer">
              Pembaruan Kode & Mengatasi Kendala Umum
            </summary>
            <ul className="list-disc list-inside space-y-1.5 pt-2">
              <li>
                <strong>URL harus berakhiran /exec:</strong> jika muncul pesan error ini, pastikan
                Anda menyalin URL dari <em>Deploy → Manage deployments</em>, bukan link editor atau{' '}
                <code>/dev</code>.
              </li>
              <li>
                <strong>Respon tidak dapat dibaca:</strong> ulangi <strong>Langkah 3</strong> (buka
                URL <code>/exec</code> langsung di tab browser baru untuk menyetujui izin Google).
              </li>
              <li>
                <strong>Update Code.gs tanpa ganti URL:</strong> simpan perubahan →{' '}
                <em>Deploy → Manage deployments → Edit (ikon pensil) → Versi baru → Deploy</em>.
              </li>
              <li>
                <strong>Izin OAuth yang diminta:</strong> <code>spreadsheets</code> (membaca &
                menulis file <em>Database JurnalE</em>) dan <code>drive</code> (membuat folder{' '}
                <em>JurnalE</em> dan merapikan file spreadsheet ke dalamnya). Izin dapat dicabut
                kapan saja di{' '}
                <a
                  href="https://myaccount.google.com/permissions"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="accent-text underline underline-offset-2"
                >
                  myaccount.google.com/permissions
                </a>
                .
              </li>
            </ul>
          </details>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="accent-btn px-5 py-2.5 rounded-xl text-xs font-semibold min-h-[42px] cursor-pointer"
          >
            Selesai & Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
