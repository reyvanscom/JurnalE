import { useMemo, useState } from 'react';
import {
  CheckSquare,
  Edit3,
  FolderPlus,
  Lock,
  Plus,
  Search,
  Square,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import type { Kelas, Siswa } from '../../types';
import { nowISO } from '../../utils/date';
import {
  canAddNewClass,
  canAddStudentsToClass,
  FREE_MAX_CLASSES,
  FREE_MAX_STUDENTS_PER_CLASS,
} from '../../utils/license';
import { cleanText, generateId } from '../../utils/security';
import { inputCls, labelCls, Modal } from '../ui/FeedbackOverlays';

const TINGKAT_OPTIONS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'];
const ROMBEL_OPTIONS = ['A', 'B', 'C', 'D', 'E', 'F'];

export function KelolaKelasModal({
  open,
  initialTab = 'kelas',
  onClose,
  onAfterDeleteKelas,
}: {
  open: boolean;
  initialTab?: 'kelas' | 'kelompok';
  onClose: () => void;
  onAfterDeleteKelas?: (deletedId: string) => void;
}) {
  const {
    db,
    settings,
    saveRecord,
    saveMany,
    deleteRecord,
    askConfirm,
    toast,
    isPro,
    openAktivasiPro,
  } = useStore();

  const [tab, setTab] = useState<'kelas' | 'kelompok'>(initialTab);
  const [prevOpen, setPrevOpen] = useState(false);

  // State tambah kelas
  const [manualKelasDraft, setManualKelasDraft] = useState('');
  const [manualKeteranganDraft, setManualKeteranganDraft] = useState('');
  const [tingkatDraft, setTingkatDraft] = useState('7');
  const [rombelDraft, setRombelDraft] = useState('A');
  const [editingKelasId, setEditingKelasId] = useState<string | null>(null);
  const [editingKelasName, setEditingKelasName] = useState('');

  // State kelompokkan siswa
  const [studentFilterMode, setStudentFilterMode] = useState<'unassigned' | 'all'>('unassigned');
  const [sourceKelasFilter, setSourceKelasFilter] = useState('');
  const [studentSearch, setStudentSearch] = useState('');
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());
  const [targetKelasId, setTargetKelasId] = useState<string>('');
  const [inlineNewKelasName, setInlineNewKelasName] = useState('');
  const [showInlineNewKelas, setShowInlineNewKelas] = useState(false);

  // Sync initial tab & default target class when opening
  if (open && !prevOpen) {
    setPrevOpen(true);
    setTab(initialTab);
    setEditingKelasId(null);
    setCheckedIds(new Set());
    if (!targetKelasId && db.Kelas[0]?.id) {
      setTargetKelasId(db.Kelas[0].id);
    }
    const validIds = new Set(db.Kelas.map((k) => k.id));
    const hasUnassigned = db.Siswa.some((s) => !s.kelas_id || !validIds.has(s.kelas_id));
    setStudentFilterMode(hasUnassigned ? 'unassigned' : 'all');
  } else if (!open && prevOpen) {
    setPrevOpen(false);
  }

  const sortedKelas = useMemo(
    () => [...db.Kelas].sort((a, b) => a.nama_kelas.localeCompare(b.nama_kelas, 'id')),
    [db.Kelas]
  );

  const validKelasIds = useMemo(() => new Set(db.Kelas.map((k) => k.id)), [db.Kelas]);

  const countByKelas = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of db.Siswa) {
      if (s.kelas_id && validKelasIds.has(s.kelas_id)) {
        map.set(s.kelas_id, (map.get(s.kelas_id) || 0) + 1);
      }
    }
    return map;
  }, [db.Siswa, validKelasIds]);

  const unassignedStudents = useMemo(
    () =>
      db.Siswa.filter((s) => !s.kelas_id || !validKelasIds.has(s.kelas_id)).sort((a, b) =>
        a.nama.localeCompare(b.nama, 'id')
      ),
    [db.Siswa, validKelasIds]
  );

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    const base =
      studentFilterMode === 'unassigned'
        ? unassignedStudents
        : [...db.Siswa]
            .filter((s) => (!sourceKelasFilter ? true : s.kelas_id === sourceKelasFilter))
            .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));

    if (!q) return base;
    return base.filter(
      (s) =>
        s.nama.toLowerCase().includes(q) ||
        (s.nis || '').toLowerCase().includes(q) ||
        (s.nisn || '').toLowerCase().includes(q)
    );
  }, [db.Siswa, sourceKelasFilter, studentFilterMode, studentSearch, unassignedStudents]);

  const canCreateClass = canAddNewClass(db.Kelas, isPro);

  const createKelasRecord = (namaInput: string, ketInput = ''): Kelas | null => {
    const nama = cleanText(namaInput, 60);
    if (!nama) {
      toast('Isi nama kelas terlebih dahulu.', 'error');
      return null;
    }
    const existing = db.Kelas.find(
      (k) => k.nama_kelas.trim().toLowerCase() === nama.toLowerCase()
    );
    if (existing) {
      toast(`Kelas ${nama} sudah ada.`, 'info');
      return existing;
    }
    if (!canCreateClass) {
      toast(
        `Paket Gratis maksimal ${FREE_MAX_CLASSES} kelas. Aktifkan Pro untuk menambah kelas.`,
        'info'
      );
      onClose();
      openAktivasiPro();
      return null;
    }
    const ts = nowISO();
    const parts = nama.split(/\s+/);
    const created: Kelas = {
      id: generateId(),
      nama_kelas: nama,
      tingkat: parts[0] || '',
      rombel: parts.slice(1).join(' ') || '',
      tahun_ajaran: settings.tahun_ajaran_aktif,
      keterangan: cleanText(ketInput, 200),
      created_at: ts,
      updated_at: ts,
    };
    saveRecord('Kelas', created, true);
    toast(`Kelas "${nama}" berhasil ditambahkan.`);
    return created;
  };

  const handleAddManualKelas = (e: React.FormEvent) => {
    e.preventDefault();
    const created = createKelasRecord(manualKelasDraft, manualKeteranganDraft);
    if (created) {
      setManualKelasDraft('');
      setManualKeteranganDraft('');
      setTargetKelasId(created.id);
    }
  };

  const handleAddQuickKelas = () => {
    const created = createKelasRecord(`${tingkatDraft} ${rombelDraft}`);
    if (created) {
      setTargetKelasId(created.id);
    }
  };

  const handleCreateInlineKelas = () => {
    const created = createKelasRecord(inlineNewKelasName);
    if (created) {
      setTargetKelasId(created.id);
      setInlineNewKelasName('');
      setShowInlineNewKelas(false);
    }
  };

  const saveEditKelas = (k: Kelas) => {
    const nama = cleanText(editingKelasName, 60);
    if (!nama) {
      toast('Nama kelas tidak boleh kosong.', 'error');
      return;
    }
    const duplicate = db.Kelas.some(
      (item) => item.id !== k.id && item.nama_kelas.trim().toLowerCase() === nama.toLowerCase()
    );
    if (duplicate) {
      toast(`Nama kelas "${nama}" sudah digunakan.`, 'error');
      return;
    }
    saveRecord('Kelas', { ...k, nama_kelas: nama, updated_at: nowISO() }, true);
    setEditingKelasId(null);
    setEditingKelasName('');
    toast('Nama kelas diperbarui.');
  };

  const handleDeleteKelas = (k: Kelas) => {
    const jumlahSiswa = countByKelas.get(k.id) || 0;
    askConfirm({
      title: `Hapus kelas ${k.nama_kelas}?`,
      message:
        jumlahSiswa > 0
          ? `Terdapat ${jumlahSiswa} siswa di kelas ini. Kelas akan dihapus dari daftar dan siswa terkait akan masuk daftar "Belum Punya Kelas" agar mudah dikelompokkan ulang.`
          : `Kelas "${k.nama_kelas}" akan dihapus dari daftar kelas.`,
      confirmLabel: 'Hapus Kelas',
      destructive: true,
      onConfirm: () => {
        deleteRecord('Kelas', k.id, true);
        if (targetKelasId === k.id) setTargetKelasId('');
        onAfterDeleteKelas?.(k.id);
        toast(`Kelas ${k.nama_kelas} dihapus.`);
      },
    });
  };

  const toggleCheck = (id: string) => {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allVisibleChecked =
    filteredStudents.length > 0 && filteredStudents.every((s) => checkedIds.has(s.id));

  const toggleCheckAllVisible = () => {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleChecked) {
        for (const s of filteredStudents) next.delete(s.id);
      } else {
        for (const s of filteredStudents) next.add(s.id);
      }
      return next;
    });
  };

  const assignSingleStudent = (student: Siswa, nextKelasId: string) => {
    if (
      nextKelasId &&
      student.kelas_id !== nextKelasId &&
      !canAddStudentsToClass(db.Siswa, nextKelasId, 1, isPro)
    ) {
      toast(
        `Paket Gratis maksimal ${FREE_MAX_STUDENTS_PER_CLASS} siswa per kelas. Aktifkan Pro untuk menambah siswa.`,
        'info'
      );
      onClose();
      openAktivasiPro();
      return;
    }
    const ts = nowISO();
    saveRecord('Siswa', { ...student, kelas_id: nextKelasId, updated_at: ts }, true);
    setCheckedIds((prev) => {
      const next = new Set(prev);
      next.delete(student.id);
      return next;
    });
    const kName = db.Kelas.find((k) => k.id === nextKelasId)?.nama_kelas;
    toast(
      nextKelasId && kName
        ? `${student.nama} dimasukkan ke kelas ${kName}.`
        : `${student.nama} dikeluarkan dari kelas.`
    );
  };

  const handleBulkAssign = () => {
    if (checkedIds.size === 0) {
      toast('Ceklis minimal satu siswa terlebih dahulu.', 'error');
      return;
    }
    const targetKelas = db.Kelas.find((k) => k.id === targetKelasId);
    if (!targetKelas) {
      toast('Pilih kelas tujuan terlebih dahulu (atau buat kelas baru manual).', 'error');
      return;
    }
    const incomingCount = db.Siswa.filter(
      (s) => checkedIds.has(s.id) && s.kelas_id !== targetKelas.id
    ).length;
    if (
      incomingCount > 0 &&
      !canAddStudentsToClass(db.Siswa, targetKelas.id, incomingCount, isPro)
    ) {
      toast(
        `Paket Gratis maksimal ${FREE_MAX_STUDENTS_PER_CLASS} siswa per kelas. Aktifkan Pro untuk menambah siswa.`,
        'info'
      );
      onClose();
      openAktivasiPro();
      return;
    }
    const ts = nowISO();
    const toUpdate = db.Siswa.filter((s) => checkedIds.has(s.id)).map((s) => ({
      ...s,
      kelas_id: targetKelas.id,
      updated_at: ts,
    }));
    if (toUpdate.length === 0) return;

    saveMany('Siswa', toUpdate, true);
    setCheckedIds(new Set());
    toast(`${toUpdate.length} siswa berhasil dimasukkan ke kelas ${targetKelas.nama_kelas}.`);
  };

  const handleBulkUnassign = () => {
    if (checkedIds.size === 0) return;
    const ts = nowISO();
    const toUpdate = db.Siswa.filter((s) => checkedIds.has(s.id) && Boolean(s.kelas_id)).map(
      (s) => ({
        ...s,
        kelas_id: '',
        updated_at: ts,
      })
    );
    if (toUpdate.length === 0) {
      setCheckedIds(new Set());
      return;
    }
    saveMany('Siswa', toUpdate, true);
    setCheckedIds(new Set());
    toast(`${toUpdate.length} siswa dipindahkan ke daftar Belum Punya Kelas.`);
  };

  const selectedTargetName =
    db.Kelas.find((k) => k.id === targetKelasId)?.nama_kelas || 'Kelas Tujuan';

  return (
    <Modal
      open={open}
      title="Kelola Kelas Ajar & Kelompokkan Siswa"
      subtitle="Tambah kelas secara manual dan kelompokkan siswa ke kelas satu per satu atau ceklis serempak."
      onClose={() => {
        setEditingKelasId(null);
        onClose();
      }}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4">
        {/* Tabs Modal */}
        <div
          role="tablist"
          aria-label="Menu Kelas Ajar"
          className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'kelas'}
            onClick={() => setTab('kelas')}
            className={`flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold min-h-[40px] cursor-pointer transition-colors ${
              tab === 'kelas'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <FolderPlus className="w-4 h-4 shrink-0" />
            <span>Tambah & Daftar Kelas ({sortedKelas.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'kelompok'}
            onClick={() => setTab('kelompok')}
            className={`flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold min-h-[40px] cursor-pointer transition-colors ${
              tab === 'kelompok'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Users className="w-4 h-4 shrink-0" />
            <span>
              Kelompokkan Siswa
              {unassignedStudents.length > 0 ? ` (${unassignedStudents.length})` : ''}
            </span>
          </button>
        </div>

        {tab === 'kelas' ? (
          <div className="space-y-5">
            {/* Tambah Kelas Manual */}
            <form
              onSubmit={handleAddManualKelas}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-3"
            >
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                Tambah Kelas Secara Manual
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className={labelCls}>Nama Kelas *</label>
                  <input
                    type="text"
                    value={manualKelasDraft}
                    onChange={(e) => setManualKelasDraft(e.target.value)}
                    placeholder="Mis. VII Unggulan / X IPA 1 / 8 C"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Keterangan (opsional)</label>
                  <input
                    type="text"
                    value={manualKeteranganDraft}
                    onChange={(e) => setManualKeteranganDraft(e.target.value)}
                    placeholder="Mis. Kelas reguler / Peminatan"
                    className={inputCls}
                  />
                </div>
              </div>
              <button
                type={canCreateClass ? 'submit' : 'button'}
                onClick={
                  canCreateClass
                    ? undefined
                    : () => {
                        onClose();
                        openAktivasiPro();
                      }
                }
                className="accent-btn inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold min-h-[42px] cursor-pointer whitespace-nowrap"
              >
                {canCreateClass ? <Plus className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                <span>Tambah Kelas Manual</span>
              </button>
            </form>

            {/* Tambah cepat Tingkat + Rombel */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Tambah Cepat (Tingkat + Rombel)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 items-end">
                <div>
                  <label className={labelCls}>Tingkat</label>
                  <select
                    value={tingkatDraft}
                    onChange={(e) => setTingkatDraft(e.target.value)}
                    className={inputCls}
                  >
                    {TINGKAT_OPTIONS.map((t) => (
                      <option key={t} value={t}>
                        Kelas {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Rombel</label>
                  <select
                    value={rombelDraft}
                    onChange={(e) => setRombelDraft(e.target.value)}
                    className={inputCls}
                  >
                    {ROMBEL_OPTIONS.map((r) => (
                      <option key={r} value={r}>
                        Rombel {r}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={
                    canCreateClass
                      ? handleAddQuickKelas
                      : () => {
                          onClose();
                          openAktivasiPro();
                        }
                  }
                  className="col-span-2 sm:col-span-1 px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 min-h-[44px] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {canCreateClass ? (
                    <Plus className="w-4 h-4" />
                  ) : (
                    <Lock className="w-4 h-4 text-amber-500" />
                  )}
                  <span>Tambah Cepat</span>
                </button>
              </div>
            </div>

            {/* Daftar kelas terdaftar */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Daftar Kelas Ajar ({sortedKelas.length})
              </div>
              {sortedKelas.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-4 text-center text-xs text-slate-500">
                  Belum ada kelas terdaftar. Tambahkan kelas di atas.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden max-h-64 overflow-y-auto">
                  {sortedKelas.map((k) => {
                    const isEditing = editingKelasId === k.id;
                    const count = countByKelas.get(k.id) || 0;
                    return (
                      <div
                        key={k.id}
                        className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-white dark:bg-slate-900"
                      >
                        {isEditing ? (
                          <div className="flex items-center gap-2 flex-1">
                            <input
                              type="text"
                              value={editingKelasName}
                              onChange={(e) => setEditingKelasName(e.target.value)}
                              className={`${inputCls} min-h-[38px] py-1.5`}
                            />
                            <button
                              type="button"
                              onClick={() => saveEditKelas(k)}
                              className="accent-btn px-3 py-1.5 rounded-lg text-xs font-semibold min-h-[38px] cursor-pointer"
                            >
                              Simpan
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingKelasId(null)}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs min-h-[38px] cursor-pointer"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                                {k.nama_kelas}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums truncate">
                                {count} siswa · TA {k.tahun_ajaran}
                                {k.keterangan ? ` · ${k.keterangan}` : ''}
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setTargetKelasId(k.id);
                                  setTab('kelompok');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                                title={`Masukkan siswa ke ${k.nama_kelas}`}
                              >
                                <UserPlus className="w-3.5 h-3.5" />
                                <span>Isi Siswa</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingKelasId(k.id);
                                  setEditingKelasName(k.nama_kelas);
                                }}
                                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                aria-label={`Edit kelas ${k.nama_kelas}`}
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteKelas(k)}
                                className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                                aria-label={`Hapus kelas ${k.nama_kelas}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Kelas Tujuan & Buat Kelas Baru Manual */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                  Kelas Tujuan Pengelompokan
                </label>
                <button
                  type="button"
                  onClick={() =>
                    canCreateClass
                      ? setShowInlineNewKelas((v) => !v)
                      : (onClose(), openAktivasiPro())
                  }
                  className="inline-flex items-center gap-1 text-xs font-semibold accent-text hover:underline cursor-pointer"
                >
                  {canCreateClass ? (
                    <Plus className="w-3.5 h-3.5" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 text-amber-500" />
                  )}
                  <span>{showInlineNewKelas ? 'Tutup Form Kelas' : 'Buat Kelas Baru Manual'}</span>
                </button>
              </div>

              {showInlineNewKelas && (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={inlineNewKelasName}
                    onChange={(e) => setInlineNewKelasName(e.target.value)}
                    placeholder="Nama kelas baru (mis. VII D / XI IPS 2)"
                    className={inputCls}
                  />
                  <button
                    type="button"
                    onClick={handleCreateInlineKelas}
                    className="accent-btn px-3.5 rounded-xl text-xs font-semibold min-h-[42px] shrink-0 cursor-pointer whitespace-nowrap"
                  >
                    Buat & Pilih
                  </button>
                </div>
              )}

              <select
                value={targetKelasId}
                onChange={(e) => setTargetKelasId(e.target.value)}
                className={inputCls}
              >
                <option value="">— Pilih kelas tujuan —</option>
                {sortedKelas.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.nama_kelas} ({countByKelas.get(k.id) || 0} siswa)
                  </option>
                ))}
              </select>
            </div>

            {/* Filter & Pencarian Siswa */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="flex rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-white dark:bg-slate-900 p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setStudentFilterMode('unassigned');
                    setCheckedIds(new Set());
                  }}
                  className={`flex-1 px-2.5 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    studentFilterMode === 'unassigned'
                      ? 'accent-btn'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Belum Punya Kelas ({unassignedStudents.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStudentFilterMode('all');
                    setCheckedIds(new Set());
                  }}
                  className={`flex-1 px-2.5 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    studentFilterMode === 'all'
                      ? 'accent-btn'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Semua Siswa ({db.Siswa.length})
                </button>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="Cari nama atau NIS siswa..."
                  className={`${inputCls} pl-9`}
                />
              </div>
            </div>

            {studentFilterMode === 'all' && sortedKelas.length > 0 && (
              <div>
                <select
                  value={sourceKelasFilter}
                  onChange={(e) => setSourceKelasFilter(e.target.value)}
                  className={inputCls}
                >
                  <option value="">Tampilkan dari semua kelas asal</option>
                  {sortedKelas.map((k) => (
                    <option key={k.id} value={k.id}>
                      Asal: {k.nama_kelas} ({countByKelas.get(k.id) || 0})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Bar Ceklis Serempak */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <button
                type="button"
                disabled={filteredStudents.length === 0}
                onClick={toggleCheckAllVisible}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:underline disabled:opacity-40 cursor-pointer"
              >
                {allVisibleChecked ? (
                  <CheckSquare className="w-4 h-4 accent-text" />
                ) : (
                  <Square className="w-4 h-4 text-slate-400" />
                )}
                <span>
                  {allVisibleChecked
                    ? `Batal Ceklis (${filteredStudents.length})`
                    : `Ceklis Serempak Semua (${filteredStudents.length})`}
                </span>
              </button>

              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {checkedIds.size} siswa terceklis
              </span>
            </div>

            {/* Daftar Siswa */}
            {filteredStudents.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                {studentFilterMode === 'unassigned'
                  ? 'Semua siswa sudah memiliki kelas. Pindah ke tab "Semua Siswa" jika ingin memindahkan siswa antar kelas.'
                  : 'Tidak ada siswa yang sesuai pencarian.'}
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden max-h-64 overflow-y-auto">
                {filteredStudents.map((s) => {
                  const checked = checkedIds.has(s.id);
                  const currentKelas =
                    s.kelas_id && validKelasIds.has(s.kelas_id)
                      ? db.Kelas.find((k) => k.id === s.kelas_id)?.nama_kelas || 'Tanpa kelas'
                      : 'Belum punya kelas';
                  const isUnassigned = !s.kelas_id || !validKelasIds.has(s.kelas_id);

                  return (
                    <div
                      key={s.id}
                      className={`px-3 py-2.5 flex items-center justify-between gap-2.5 transition-colors ${
                        checked
                          ? 'bg-sky-50/70 dark:bg-sky-950/30'
                          : 'bg-white dark:bg-slate-900'
                      }`}
                    >
                      <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCheck(s.id)}
                          className="w-4 h-4 rounded accent-[var(--accent)] shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {s.nama}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5 tabular-nums">
                            <span>{s.jenis_kelamin === 'L' ? 'L' : 'P'}</span>
                            {s.nis && <span>· NIS {s.nis}</span>}
                            <span>·</span>
                            <span
                              className={
                                isUnassigned
                                  ? 'text-amber-700 dark:text-amber-400 font-medium'
                                  : 'text-slate-600 dark:text-slate-300'
                              }
                            >
                              {currentKelas}
                            </span>
                          </div>
                        </div>
                      </label>

                      {/* Pilih manual per siswa */}
                      <select
                        aria-label={`Pilih kelas manual untuk ${s.nama}`}
                        value={validKelasIds.has(s.kelas_id) ? s.kelas_id : ''}
                        onChange={(e) => assignSingleStudent(s, e.target.value)}
                        className="max-w-[140px] px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] text-slate-700 dark:text-slate-200 shrink-0"
                      >
                        <option value="">Belum punya kelas</option>
                        {sortedKelas.map((k) => (
                          <option key={k.id} value={k.id}>
                            {k.nama_kelas}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Tombol Aksi Serempak */}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              {studentFilterMode === 'all' && checkedIds.size > 0 && (
                <button
                  type="button"
                  onClick={handleBulkUnassign}
                  className="px-3.5 py-2.5 rounded-xl border border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-300 text-xs font-medium min-h-[42px] cursor-pointer whitespace-nowrap"
                >
                  Keluarkan dari Kelas
                </button>
              )}
              <div className="flex flex-wrap gap-2 ml-auto">
                <button
                  type="button"
                  disabled={checkedIds.size === 0 || !targetKelasId}
                  onClick={handleBulkAssign}
                  className="accent-btn inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold min-h-[44px] cursor-pointer disabled:opacity-45 whitespace-nowrap"
                >
                  <CheckSquare className="w-4 h-4" />
                  <span>
                    Masukkan {checkedIds.size} Siswa ke {selectedTargetName}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
