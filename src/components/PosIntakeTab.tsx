import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  PackagePlus,
  Printer,
  Search,
  Trash2,
} from 'lucide-react';
import { trackEvent } from '../lib/analytics';
import type {
  DeviceKind as IntakeDeviceKind,
  IntakeRecord,
  RepairStatus,
} from '../types/pos';

export type { IntakeDeviceKind, IntakeRecord, RepairStatus };

interface PosIntakeTabProps {
  records: IntakeRecord[];
  onRecordsChange: (updater: (prev: IntakeRecord[]) => IntakeRecord[]) => void;
  onSendToCashier: (record: IntakeRecord) => void;
}

const ACCESSORY_OPTIONS = [
  'Unit Saja',
  'Charger / Adaptor',
  'Kabel Data',
  'Kartu SIM / MicroSD',
  'Tas / Sarung Laptop',
  'Dus / Kotak',
] as const;

const STATUS_OPTIONS: RepairStatus[] = [
  'Antri Cek',
  'Sedang Dikerjakan',
  'Menunggu Sparepart',
  'Selesai',
  'Sudah Diambil',
];

function generateTicketNo(): string {
  const now = new Date();
  const y = now.getFullYear().toString().slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const seq = String(Math.floor(100 + Math.random() * 900));
  return `DC-IN-${y}${m}${d}-${seq}`;
}

function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function PosIntakeTab({
  records,
  onRecordsChange,
  onSendToCashier,
}: PosIntakeTabProps) {
  const [statusFilter, setStatusFilter] = useState<'Semua' | RepairStatus>('Semua');
  const [searchQuery, setSearchQuery] = useState('');

  // Form state
  const [ticketNo, setTicketNo] = useState<string>(generateTicketNo);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deviceKind, setDeviceKind] = useState<IntakeDeviceKind>('HP');
  const [deviceModel, setDeviceModel] = useState('');
  const [serialOrImei, setSerialOrImei] = useState('');
  const [complaint, setComplaint] = useState('');
  const [physicalCondition, setPhysicalCondition] = useState('');
  const [accessories, setAccessories] = useState<string[]>(['Unit Saja']);
  const [estimatedCost, setEstimatedCost] = useState('');
  const [deposit, setDeposit] = useState('0');
  const [estimatedDone, setEstimatedDone] = useState('1–2 Hari Kerja');
  const [formError, setFormError] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const toggleAccessory = (label: string) => {
    setAccessories((prev) => {
      if (label === 'Unit Saja') {
        return prev.includes('Unit Saja') ? [] : ['Unit Saja'];
      }
      const withoutUnitOnly = prev.filter((item) => item !== 'Unit Saja');
      if (withoutUnitOnly.includes(label)) {
        return withoutUnitOnly.filter((item) => item !== label);
      }
      return [...withoutUnitOnly, label];
    });
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!customerName.trim() || !deviceModel.trim() || !complaint.trim()) {
      setFormError('Lengkapi nama pelanggan, tipe perangkat, dan keluhan kerusakan.');
      return;
    }

    setFormError(null);
    const parsedEst = Math.max(0, Number(estimatedCost.replace(/[^0-9]/g, '')) || 0);
    const parsedDp = Math.max(0, Number(deposit.replace(/[^0-9]/g, '')) || 0);

    const newRecord: IntakeRecord = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ticketNo,
      receivedAt: new Date().toISOString(),
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      deviceKind,
      deviceModel: deviceModel.trim(),
      serialOrImei: serialOrImei.trim() || '-',
      complaint: complaint.trim(),
      physicalCondition: physicalCondition.trim() || 'Normal / sesuai pengecekan awal',
      accessories: accessories.length > 0 ? accessories : ['Unit Saja'],
      estimatedCost: parsedEst,
      deposit: parsedDp,
      estimatedDone: estimatedDone.trim() || 'Menyesuaikan hasil cek',
      status: 'Antri Cek',
    };

    onRecordsChange((prev) => [newRecord, ...prev]);
    setSavedBanner(`Tanda terima ${newRecord.ticketNo} berhasil dicatat.`);
    trackEvent('outbound_click', `Penerimaan Barang ${newRecord.ticketNo}`);

    // Reset form for next customer
    setTicketNo(generateTicketNo());
    setCustomerName('');
    setCustomerPhone('');
    setDeviceModel('');
    setSerialOrImei('');
    setComplaint('');
    setPhysicalCondition('');
    setAccessories(['Unit Saja']);
    setEstimatedCost('');
    setDeposit('0');
    setTimeout(() => setSavedBanner(null), 4000);
  };

  const updateStatus = (id: string, nextStatus: RepairStatus) => {
    onRecordsChange((prev) =>
      prev.map((rec) => (rec.id === id ? { ...rec, status: nextStatus } : rec))
    );
  };

  const deleteRecord = (id: string) => {
    onRecordsChange((prev) => prev.filter((rec) => rec.id !== id));
  };

  const buildIntakeSlip = (rec: IntakeRecord) => {
    const dateStr = new Intl.DateTimeFormat('id-ID', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(rec.receivedAt));

    return [
      'DELTA CENTER — TANDA TERIMA BARANG SERVIS',
      `No. Servis : ${rec.ticketNo}`,
      `Tgl Masuk  : ${dateStr}`,
      `Pelanggan  : ${rec.customerName}${rec.customerPhone ? ` (${rec.customerPhone})` : ''}`,
      `Perangkat  : ${rec.deviceKind} — ${rec.deviceModel}`,
      `IMEI / SN  : ${rec.serialOrImei}`,
      `Keluhan    : ${rec.complaint}`,
      `Kondisi    : ${rec.physicalCondition}`,
      `Kelengkapan: ${rec.accessories.join(', ')}`,
      `Estimasi   : ${rec.estimatedCost > 0 ? formatRupiah(rec.estimatedCost) : 'Menunggu diagnosa'} (${rec.estimatedDone})`,
      ...(rec.deposit > 0 ? [`DP Masuk   : ${formatRupiah(rec.deposit)}`] : []),
      `Status     : ${rec.status}`,
      '------------------------------------',
      'Harap simpan tanda terima ini saat pengambilan unit di Delta Center.',
    ].join('\n');
  };

  const handleCopySlip = async (rec: IntakeRecord) => {
    try {
      await navigator.clipboard.writeText(buildIntakeSlip(rec));
      setCopiedId(rec.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Abaikan
    }
  };

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((rec) => {
      const matchesStatus = statusFilter === 'Semua' || rec.status === statusFilter;
      const matchesQuery =
        !q ||
        rec.ticketNo.toLowerCase().includes(q) ||
        rec.customerName.toLowerCase().includes(q) ||
        rec.deviceModel.toLowerCase().includes(q) ||
        rec.complaint.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [records, statusFilter, searchQuery]);

  const activeCount = records.filter(
    (r) => r.status !== 'Sudah Diambil'
  ).length;
  const readyCount = records.filter((r) => r.status === 'Selesai').length;

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
      {/* LEFT: Form Penerimaan Barang Baru */}
      <div className="no-print lg:col-span-5">
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-[#111114]"
        >
          <div className="flex items-center justify-between border-b border-zinc-200 pb-4 dark:border-zinc-800">
            <div>
              <h2 className="font-display text-lg font-semibold text-zinc-950 dark:text-zinc-50">
                Form Penerimaan Barang
              </h2>
              <p className="font-mono text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
                {ticketNo}
              </p>
            </div>
            <PackagePlus className="h-5 w-5 text-zinc-400" aria-hidden="true" />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="intake-customer"
                className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
              >
                Nama Pelanggan *
              </label>
              <input
                id="intake-customer"
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Nama pemilik unit"
                className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
              />
            </div>
            <div>
              <label
                htmlFor="intake-phone"
                className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
              >
                No. HP / WhatsApp
              </label>
              <input
                id="intake-phone"
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="08xxxxxxxxxx"
                className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 font-mono text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="intake-kind"
                className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
              >
                Jenis Perangkat
              </label>
              <select
                id="intake-kind"
                value={deviceKind}
                onChange={(e) => setDeviceKind(e.target.value as IntakeDeviceKind)}
                className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-2.5 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
              >
                <option value="HP">HP / Smartphone</option>
                <option value="Laptop">Laptop / Notebook</option>
                <option value="Elektronik Lainnya">Elektronik Lainnya</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="intake-model"
                className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
              >
                Merek & Tipe / Model *
              </label>
              <input
                id="intake-model"
                type="text"
                value={deviceModel}
                onChange={(e) => setDeviceModel(e.target.value)}
                placeholder="iPhone 13 / ThinkPad T14"
                className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="intake-sn"
                className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
              >
                IMEI / Serial Number
              </label>
              <input
                id="intake-sn"
                type="text"
                value={serialOrImei}
                onChange={(e) => setSerialOrImei(e.target.value)}
                placeholder="Opsional"
                className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 font-mono text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
              />
            </div>
            <div>
              <label
                htmlFor="intake-condition"
                className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
              >
                Kondisi Fisik Masuk
              </label>
              <input
                id="intake-condition"
                type="text"
                value={physicalCondition}
                onChange={(e) => setPhysicalCondition(e.target.value)}
                placeholder="Layar retak / mati total"
                className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="intake-complaint"
              className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
            >
              Keluhan / Kerusakan *
            </label>
            <textarea
              id="intake-complaint"
              rows={2}
              value={complaint}
              onChange={(e) => setComplaint(e.target.value)}
              placeholder="Jelaskan keluhan pelanggan saat barang diterima..."
              className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
            />
          </div>

          {/* Kelengkapan Barang */}
          <div>
            <span className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
              Kelengkapan Ditinggal
            </span>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              {ACCESSORY_OPTIONS.map((item) => {
                const selected = accessories.includes(item);
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => toggleAccessory(item)}
                    aria-pressed={selected}
                    className={`min-h-8 rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-medium transition-colors ${
                      selected
                        ? 'border-blue-600 bg-blue-600/8 text-blue-700 dark:border-blue-400 dark:bg-blue-500/15 dark:text-blue-300'
                        : 'border-zinc-200 bg-[#FAFAFA] text-zinc-600 hover:border-zinc-300 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-400'
                    }`}
                  >
                    {item}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Estimasi & DP */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="intake-est-cost"
                className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
              >
                Estimasi Biaya (Rp)
              </label>
              <input
                id="intake-est-cost"
                type="number"
                min="0"
                value={estimatedCost}
                onChange={(e) => setEstimatedCost(e.target.value)}
                placeholder="0"
                className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 font-mono text-xs text-zinc-900 tabular-nums focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
              />
            </div>
            <div>
              <label
                htmlFor="intake-dp"
                className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
              >
                DP Awal (Rp)
              </label>
              <input
                id="intake-dp"
                type="number"
                min="0"
                value={deposit}
                onChange={(e) => setDeposit(e.target.value)}
                placeholder="0"
                className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 font-mono text-xs text-zinc-900 tabular-nums focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
              />
            </div>
            <div>
              <label
                htmlFor="intake-est-time"
                className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
              >
                Estimasi Selesai
              </label>
              <input
                id="intake-est-time"
                type="text"
                value={estimatedDone}
                onChange={(e) => setEstimatedDone(e.target.value)}
                placeholder="1–2 Hari"
                className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
              />
            </div>
          </div>

          {formError && (
            <p className="text-xs font-medium text-red-600 dark:text-red-400">{formError}</p>
          )}
          {savedBanner && (
            <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{savedBanner}</span>
            </p>
          )}

          <button
            type="submit"
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
          >
            <PackagePlus className="h-4 w-4" aria-hidden="true" />
            <span>Simpan Tanda Terima Barang</span>
          </button>
        </form>
      </div>

      {/* RIGHT: Daftar Unit Masuk & Tracking Pengerjaan */}
      <div className="space-y-5 lg:col-span-7">
        {/* Quiet Summary Bar */}
        <div className="grid grid-cols-3 gap-4 border-y border-zinc-200 py-4 text-xs dark:border-zinc-800">
          <div>
            <p className="text-zinc-500 dark:text-zinc-400">Total Unit Masuk</p>
            <p className="mt-1 font-display text-2xl font-bold text-zinc-950 tabular-nums dark:text-zinc-50">
              {records.length}
            </p>
          </div>
          <div>
            <p className="text-zinc-500 dark:text-zinc-400">Sedang Diproses</p>
            <p className="mt-1 font-display text-2xl font-bold text-blue-600 tabular-nums dark:text-blue-400">
              {activeCount}
            </p>
          </div>
          <div>
            <p className="text-zinc-500 dark:text-zinc-400">Siap Diambil</p>
            <p className="mt-1 font-display text-2xl font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
              {readyCount}
            </p>
          </div>
        </div>

        {/* Search & Status Filter */}
        <div className="no-print space-y-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
              aria-hidden="true"
            />
            <label htmlFor="intake-search" className="sr-only">
              Cari nomor servis, pelanggan, atau tipe perangkat
            </label>
            <input
              id="intake-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari no. tanda terima, nama pelanggan, atau tipe HP/Laptop..."
              className="min-h-10 w-full rounded-xl border border-zinc-200 bg-white pl-10 pr-4 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-100"
            />
          </div>

          <div
            role="group"
            aria-label="Filter status pengerjaan"
            className="flex flex-wrap items-center gap-1.5"
          >
            {(['Semua', ...STATUS_OPTIONS] as const).map((status) => {
              const active = statusFilter === status;
              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  aria-pressed={active}
                  className={`min-h-8 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950'
                      : 'text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
                  }`}
                >
                  {status}
                </button>
              );
            })}
          </div>
        </div>

        {/* Intake Records List */}
        {filteredRecords.length === 0 ? (
          <div className="rounded-2xl border border-zinc-200 bg-white px-6 py-14 text-center dark:border-zinc-800 dark:bg-[#111114]">
            <p className="font-display text-lg font-semibold text-zinc-900 dark:text-zinc-100">
              Belum ada barang servis masuk
            </p>
            <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400">
              Isi form penerimaan barang di sebelah kiri untuk membuat tanda terima servis pelanggan.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-200 rounded-2xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-[#111114]">
            {filteredRecords.map((rec) => {
              const receivedDate = new Intl.DateTimeFormat('id-ID', {
                day: 'numeric',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
              }).format(new Date(rec.receivedAt));

              return (
                <article key={rec.id} className="space-y-3 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                        <span className="font-mono font-semibold text-zinc-900 tabular-nums dark:text-zinc-100">
                          {rec.ticketNo}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{receivedDate}</span>
                        <span aria-hidden="true">·</span>
                        <span>{rec.deviceKind}</span>
                      </div>

                      <h3 className="mt-1 text-base font-semibold text-zinc-950 dark:text-zinc-50">
                        {rec.customerName}
                        <span className="mx-2 font-normal text-zinc-400" aria-hidden="true">
                          —
                        </span>
                        <span className="font-normal text-zinc-700 dark:text-zinc-300">
                          {rec.deviceModel}
                        </span>
                      </h3>
                    </div>

                    <select
                      aria-label={`Ubah status ${rec.ticketNo}`}
                      value={rec.status}
                      onChange={(e) => updateStatus(rec.id, e.target.value as RepairStatus)}
                      className="no-print min-h-8 rounded-lg border border-zinc-200 bg-[#FAFAFA] px-2.5 py-1 text-xs font-semibold text-zinc-800 focus:border-blue-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                    >
                      {STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>

                  <p className="text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100">Keluhan:</span>{' '}
                    {rec.complaint}
                  </p>

                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Kelengkapan: {rec.accessories.join(', ')}
                    <span className="mx-2" aria-hidden="true">
                      ·
                    </span>
                    Kondisi: {rec.physicalCondition}
                    {rec.serialOrImei !== '-' && (
                      <>
                        <span className="mx-2" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono">SN/IMEI: {rec.serialOrImei}</span>
                      </>
                    )}
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200/80 pt-3 dark:border-zinc-800/80">
                    <p className="font-mono text-xs text-zinc-700 tabular-nums dark:text-zinc-300">
                      Estimasi:{' '}
                      <strong className="font-semibold text-zinc-950 dark:text-zinc-50">
                        {rec.estimatedCost > 0
                          ? formatRupiah(rec.estimatedCost)
                          : 'Menunggu cek'}
                      </strong>
                      {rec.deposit > 0 && ` · DP ${formatRupiah(rec.deposit)}`}
                    </p>

                    <div className="no-print flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onSendToCashier(rec)}
                        className="inline-flex min-h-8 items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-blue-700 whitespace-nowrap"
                      >
                        <span>Proses ke Kasir</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleCopySlip(rec)}
                        className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-400 dark:border-zinc-800 dark:text-zinc-300"
                      >
                        {copiedId === rec.id ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>{copiedId === rec.id ? 'Tersalin' : 'Tanda Terima'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => window.print()}
                        aria-label={`Cetak tanda terima ${rec.ticketNo}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 transition-colors hover:border-zinc-400 dark:border-zinc-800 dark:text-zinc-300"
                      >
                        <Printer className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => deleteRecord(rec.id)}
                        aria-label={`Hapus tanda terima ${rec.ticketNo}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
