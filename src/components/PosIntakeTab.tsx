import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  PackagePlus,
  Printer,
  Search,
  Trash2,
} from 'lucide-react';
import { trackEvent } from '../lib/analytics';
import { getBusinessPreset } from '../lib/businessPresets';
import type { DeviceLayoutMode } from '../lib/deviceLayout';
import type {
  DeviceKind as IntakeDeviceKind,
  IntakeRecord,
  RepairStatus,
  StoreBusinessType,
} from '../types/pos';

export type { IntakeDeviceKind, IntakeRecord, RepairStatus };

interface PosIntakeTabProps {
  records: IntakeRecord[];
  businessType?: StoreBusinessType;
  shopName?: string;
  canDelete?: boolean;
  deviceLayout?: DeviceLayoutMode;
  onRecordsChange: (updater: (prev: IntakeRecord[]) => IntakeRecord[]) => void;
  onSendToCashier: (record: IntakeRecord) => void;
}

function generateTicketNo(prefix: string): string {
  const now = new Date();
  const y = now.getFullYear().toString().slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const seq = String(Math.floor(100 + Math.random() * 900));
  return `${prefix}-${y}${m}${d}-${seq}`;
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
  businessType = 'service',
  shopName = 'Delta Center',
  canDelete = true,
  deviceLayout = 'pc',
  onRecordsChange,
  onSendToCashier,
}: PosIntakeTabProps) {
  const isHpLayout = deviceLayout === 'hp';
  const preset = getBusinessPreset(businessType);
  const defaultKind = preset.kindOptions[0];
  const defaultTag = preset.tagOptions[0];
  const initialStatus = preset.statusOptions[0];

  const [statusFilter, setStatusFilter] = useState<'Semua' | RepairStatus>('Semua');
  const [searchQuery, setSearchQuery] = useState('');

  // Form state
  const [ticketNo, setTicketNo] = useState<string>(() =>
    generateTicketNo(preset.ticketPrefix)
  );
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deviceKind, setDeviceKind] = useState<IntakeDeviceKind>(defaultKind);
  const [deviceModel, setDeviceModel] = useState('');
  const [serialOrImei, setSerialOrImei] = useState('');
  const [complaint, setComplaint] = useState('');
  const [physicalCondition, setPhysicalCondition] = useState('');
  const [accessories, setAccessories] = useState<string[]>(defaultTag ? [defaultTag] : []);
  const [estimatedCost, setEstimatedCost] = useState('');
  const [deposit, setDeposit] = useState('0');
  const [estimatedDone, setEstimatedDone] = useState(preset.estimateDoneDefault);
  const [formError, setFormError] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showMoreOptions, setShowMoreOptions] = useState(false);
  const [hpPane, setHpPane] = useState<'list' | 'form'>('list');

  const isFnb = businessType === 'fnb';

  useEffect(() => {
    setStatusFilter('Semua');
    setTicketNo(generateTicketNo(preset.ticketPrefix));
    setDeviceKind(preset.kindOptions[0]);
    setAccessories(preset.tagOptions[0] ? [preset.tagOptions[0]] : []);
    setEstimatedDone(preset.estimateDoneDefault);
  }, [
    businessType,
    preset.ticketPrefix,
    preset.kindOptions,
    preset.tagOptions,
    preset.estimateDoneDefault,
  ]);

  const toggleAccessory = (label: string) => {
    setAccessories((prev) => {
      if (businessType === 'service' && label === 'Unit Saja') {
        return prev.includes('Unit Saja') ? [] : ['Unit Saja'];
      }
      if (businessType === 'fnb' && label === 'Normal') {
        return prev.includes('Normal') ? [] : ['Normal'];
      }
      const exclusiveFirst =
        businessType === 'service'
          ? 'Unit Saja'
          : businessType === 'fnb'
            ? 'Normal'
            : null;
      const cleaned = exclusiveFirst
        ? prev.filter((item) => item !== exclusiveFirst)
        : prev;
      if (cleaned.includes(label)) {
        return cleaned.filter((item) => item !== label);
      }
      return [...cleaned, label];
    });
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isFnb) {
      if (!deviceModel.trim() || !complaint.trim()) {
        setFormError('Isi nomor meja / nama tamu dan ringkasan pesanan.');
        return;
      }
    } else if (!customerName.trim() || !deviceModel.trim() || !complaint.trim()) {
      setFormError(
        `Lengkapi nama pelanggan, ${preset.modelLabel.toLowerCase()}, dan ${preset.detailLabel.toLowerCase()}.`
      );
      return;
    }

    setFormError(null);
    const parsedEst = Math.max(0, Number(estimatedCost.replace(/[^0-9]/g, '')) || 0);
    const parsedDp = Math.max(0, Number(deposit.replace(/[^0-9]/g, '')) || 0);

    const newRecord: IntakeRecord = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ticketNo,
      receivedAt: new Date().toISOString(),
      customerName: customerName.trim() || (isFnb ? deviceModel.trim() : 'Pelanggan Umum'),
      customerPhone: customerPhone.trim(),
      deviceKind,
      deviceModel: deviceModel.trim(),
      serialOrImei: preset.showSerialField ? serialOrImei.trim() || '-' : '-',
      complaint: complaint.trim(),
      physicalCondition:
        physicalCondition.trim() ||
        (businessType === 'fnb' ? '-' : 'Normal / sesuai pengecekan awal'),
      accessories:
        accessories.length > 0 ? accessories : defaultTag ? [defaultTag] : [],
      estimatedCost: parsedEst,
      deposit: parsedDp,
      estimatedDone: estimatedDone.trim() || preset.estimateDoneDefault,
      status: initialStatus,
    };

    onRecordsChange((prev) => [newRecord, ...prev]);
    setSavedBanner(`${preset.ticketLabel} ${newRecord.ticketNo} berhasil dicatat.`);
    trackEvent('outbound_click', `${preset.intakeTabLabel} ${newRecord.ticketNo}`);

    // Reset form for next customer
    setTicketNo(generateTicketNo(preset.ticketPrefix));
    setCustomerName('');
    setCustomerPhone('');
    setDeviceModel('');
    setSerialOrImei('');
    setComplaint('');
    setPhysicalCondition('');
    setAccessories(defaultTag ? [defaultTag] : []);
    setEstimatedCost('');
    setDeposit('0');
    if (isHpLayout) {
      setHpPane('list');
    }
    setTimeout(() => setSavedBanner(null), 4000);
  };

  const updateStatus = (id: string, nextStatus: RepairStatus) => {
    onRecordsChange((prev) =>
      prev.map((rec) => (rec.id === id ? { ...rec, status: nextStatus } : rec))
    );
  };

  const deleteRecord = (id: string) => {
    if (!canDelete) return;
    onRecordsChange((prev) => prev.filter((rec) => rec.id !== id));
  };

  const buildIntakeSlip = (rec: IntakeRecord) => {
    const dateStr = new Intl.DateTimeFormat('id-ID', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(rec.receivedAt));

    return [
      `${shopName.toUpperCase()} — ${preset.slipTitle}`,
      `${preset.ticketLabel}: ${rec.ticketNo}`,
      `Tanggal    : ${dateStr}`,
      `Pelanggan  : ${rec.customerName}${rec.customerPhone ? ` (${rec.customerPhone})` : ''}`,
      `${preset.kindLabel}: ${rec.deviceKind} — ${rec.deviceModel}`,
      ...(preset.showSerialField && rec.serialOrImei !== '-'
        ? [`${preset.serialLabel}: ${rec.serialOrImei}`]
        : []),
      `${preset.detailLabel}: ${rec.complaint}`,
      ...(preset.showConditionField && rec.physicalCondition !== '-'
        ? [`${preset.conditionLabel}: ${rec.physicalCondition}`]
        : []),
      ...(rec.accessories.length > 0
        ? [`${preset.tagsLabel}: ${rec.accessories.join(', ')}`]
        : []),
      `Estimasi   : ${rec.estimatedCost > 0 ? formatRupiah(rec.estimatedCost) : 'Menyesuaikan'} (${rec.estimatedDone})`,
      ...(rec.deposit > 0 ? [`DP Masuk   : ${formatRupiah(rec.deposit)}`] : []),
      `Status     : ${rec.status}`,
      '------------------------------------',
      preset.slipFooter,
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
    (r) => !preset.completedStatuses.includes(r.status)
  ).length;
  const readyCount = records.filter((r) => r.status === preset.readyStatus).length;

  return (
    <div className="space-y-4">
      {isHpLayout && (
        <div className="no-print grid grid-cols-2 gap-1.5 rounded-xl bg-zinc-200/80 p-1 dark:bg-zinc-900">
          <button
            type="button"
            onClick={() => setHpPane('list')}
            aria-pressed={hpPane === 'list'}
            className={`min-h-10 rounded-lg text-xs font-semibold transition-colors ${
              hpPane === 'list'
                ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-zinc-50'
                : 'text-zinc-600 dark:text-zinc-400'
            }`}
          >
            Daftar ({records.length})
          </button>
          <button
            type="button"
            onClick={() => setHpPane('form')}
            aria-pressed={hpPane === 'form'}
            className={`min-h-10 rounded-lg text-xs font-semibold transition-colors ${
              hpPane === 'form'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-zinc-700 dark:text-zinc-300'
            }`}
          >
            + {businessType === 'fnb' ? 'Pesanan' : 'Baru'}
          </button>
        </div>
      )}

      <div className={isHpLayout ? 'grid grid-cols-1 gap-4' : 'grid grid-cols-1 gap-8 lg:grid-cols-12'}>
        {/* LEFT: Form Penerimaan Barang Baru */}
        <div
          className={`no-print ${
            isHpLayout ? (hpPane === 'list' ? 'hidden' : 'block') : 'lg:col-span-5'
          }`}
        >
          <form
            onSubmit={handleSubmit}
            className={`space-y-4 rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#111114] ${
              isHpLayout ? 'p-4' : 'p-6'
            }`}
          >
          <div className="flex items-center justify-between border-b border-zinc-200 pb-4 dark:border-zinc-800">
            <div>
              <h2 className="font-display text-lg font-semibold text-zinc-950 dark:text-zinc-50">
                {preset.formTitle}
              </h2>
              <p className="font-mono text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
                {ticketNo}
              </p>
            </div>
            <PackagePlus className="h-5 w-5 text-zinc-400" aria-hidden="true" />
          </div>

          {isFnb ? (
            <>
              {/* Quick Dine-in / Takeaway / Delivery toggle */}
              <div>
                <span className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
                  {preset.kindLabel}
                </span>
                <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                  {preset.kindOptions.map((opt) => {
                    const active = deviceKind === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setDeviceKind(opt)}
                        aria-pressed={active}
                        className={`min-h-10 rounded-lg border px-2 py-2 text-xs font-semibold transition-colors ${
                          active
                            ? 'border-blue-600 bg-blue-600 text-white'
                            : 'border-zinc-200 bg-[#FAFAFA] text-zinc-700 hover:border-zinc-300 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-300'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor="intake-model"
                  className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
                >
                  Nomor Meja / Nama Tamu *
                </label>
                <input
                  id="intake-model"
                  type="text"
                  value={deviceModel}
                  onChange={(e) => setDeviceModel(e.target.value)}
                  placeholder="Contoh: Meja 04 / Budi (Takeaway)"
                  className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2.5 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                />
              </div>

              <div>
                <label
                  htmlFor="intake-complaint"
                  className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
                >
                  Daftar Pesanan / Menu *
                </label>
                <textarea
                  id="intake-complaint"
                  rows={3}
                  value={complaint}
                  onChange={(e) => setComplaint(e.target.value)}
                  placeholder="Contoh: 2x Kopi Susu (Less Sugar), 1x Nasi Goreng..."
                  className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2.5 text-sm text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                />
              </div>

              <div>
                <label
                  htmlFor="intake-est-cost"
                  className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
                >
                  Estimasi Total (Rp) — opsional
                </label>
                <input
                  id="intake-est-cost"
                  type="number"
                  min="0"
                  value={estimatedCost}
                  onChange={(e) => setEstimatedCost(e.target.value)}
                  placeholder="0"
                  className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2.5 font-mono text-sm text-zinc-900 tabular-nums focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                />
              </div>

              <button
                type="button"
                onClick={() => setShowMoreOptions((prev) => !prev)}
                className="inline-flex items-center gap-1 text-xs font-medium text-zinc-500 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
              >
                {showMoreOptions ? (
                  <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {showMoreOptions
                    ? 'Sembunyikan catatan tambahan'
                    : 'Tambah catatan dapur, opsi saji, atau DP'}
                </span>
              </button>

              {showMoreOptions && (
                <div className="space-y-3 border-t border-zinc-200 pt-3 dark:border-zinc-800">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="intake-customer"
                        className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
                      >
                        Nama Pemesan
                      </label>
                      <input
                        id="intake-customer"
                        type="text"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="Opsional"
                        className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="intake-phone"
                        className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
                      >
                        No. WhatsApp
                      </label>
                      <input
                        id="intake-phone"
                        type="tel"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        placeholder="Opsional"
                        className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 font-mono text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="intake-condition"
                      className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
                    >
                      {preset.conditionLabel}
                    </label>
                    <input
                      id="intake-condition"
                      type="text"
                      value={physicalCondition}
                      onChange={(e) => setPhysicalCondition(e.target.value)}
                      placeholder={preset.conditionPlaceholder}
                      className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                    />
                  </div>

                  <div>
                    <span className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
                      {preset.tagsLabel}
                    </span>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {preset.tagOptions.map((item) => {
                        const selected = accessories.includes(item);
                        return (
                          <button
                            key={item}
                            type="button"
                            onClick={() => toggleAccessory(item)}
                            aria-pressed={selected}
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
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

                  <div className="grid grid-cols-2 gap-3">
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
                        {preset.estimateDoneLabel}
                      </label>
                      <input
                        id="intake-est-time"
                        type="text"
                        value={estimatedDone}
                        onChange={(e) => setEstimatedDone(e.target.value)}
                        placeholder={preset.estimateDoneDefault}
                        className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                      />
                    </div>
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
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
                    {preset.kindLabel}
                  </label>
                  <select
                    id="intake-kind"
                    value={deviceKind}
                    onChange={(e) => setDeviceKind(e.target.value as IntakeDeviceKind)}
                    className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-2.5 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                  >
                    {preset.kindOptions.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="intake-model"
                    className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
                  >
                    {preset.modelLabel} *
                  </label>
                  <input
                    id="intake-model"
                    type="text"
                    value={deviceModel}
                    onChange={(e) => setDeviceModel(e.target.value)}
                    placeholder={preset.modelPlaceholder}
                    className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                  />
                </div>
              </div>

              {(preset.showSerialField || preset.showConditionField) && (
                <div
                  className={`grid grid-cols-1 gap-3 ${
                    preset.showSerialField && preset.showConditionField ? 'sm:grid-cols-2' : ''
                  }`}
                >
                  {preset.showSerialField && (
                    <div>
                      <label
                        htmlFor="intake-sn"
                        className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
                      >
                        {preset.serialLabel}
                      </label>
                      <input
                        id="intake-sn"
                        type="text"
                        value={serialOrImei}
                        onChange={(e) => setSerialOrImei(e.target.value)}
                        placeholder={preset.serialPlaceholder}
                        className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 font-mono text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                      />
                    </div>
                  )}
                  {preset.showConditionField && (
                    <div>
                      <label
                        htmlFor="intake-condition"
                        className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
                      >
                        {preset.conditionLabel}
                      </label>
                      <input
                        id="intake-condition"
                        type="text"
                        value={physicalCondition}
                        onChange={(e) => setPhysicalCondition(e.target.value)}
                        placeholder={preset.conditionPlaceholder}
                        className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                      />
                    </div>
                  )}
                </div>
              )}

              <div>
                <label
                  htmlFor="intake-complaint"
                  className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
                >
                  {preset.detailLabel} *
                </label>
                <textarea
                  id="intake-complaint"
                  rows={2}
                  value={complaint}
                  onChange={(e) => setComplaint(e.target.value)}
                  placeholder={preset.detailPlaceholder}
                  className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                />
              </div>

              {/* Tag / Kelengkapan */}
              <div>
                <span className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
                  {preset.tagsLabel}
                </span>
                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  {preset.tagOptions.map((item) => {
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
                    {preset.estimateCostLabel}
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
                    {preset.estimateDoneLabel}
                  </label>
                  <input
                    id="intake-est-time"
                    type="text"
                    value={estimatedDone}
                    onChange={(e) => setEstimatedDone(e.target.value)}
                    placeholder={preset.estimateDoneDefault}
                    className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                  />
                </div>
              </div>
            </>
          )}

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
            <span>{preset.submitLabel}</span>
          </button>
        </form>
      </div>

      {/* RIGHT: Daftar Unit Masuk & Tracking Pengerjaan */}
      <div
        className={`space-y-4 ${
          isHpLayout ? (hpPane === 'form' ? 'hidden' : 'block') : 'lg:col-span-7'
        }`}
      >
        {isHpLayout && savedBanner && (
          <p className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{savedBanner}</span>
          </p>
        )}
        {/* Quiet Summary Bar */}
        <div className={`grid grid-cols-3 border-y border-zinc-200 text-xs dark:border-zinc-800 ${isHpLayout ? 'gap-2 py-2.5' : 'gap-4 py-4'}`}>
          <div>
            <p className="text-zinc-500 dark:text-zinc-400">
              {businessType === 'fnb' ? 'Total Pesanan' : 'Total Unit Masuk'}
            </p>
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
            <p className="text-zinc-500 dark:text-zinc-400">
              {businessType === 'fnb' ? 'Siap Saji' : 'Siap Diambil'}
            </p>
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
              placeholder={
                businessType === 'fnb'
                  ? 'Cari no. pesanan, nama tamu, meja, atau menu...'
                  : 'Cari no. tanda terima, nama pelanggan, atau tipe HP/Laptop...'
              }
              className="min-h-10 w-full rounded-xl border border-zinc-200 bg-white pl-10 pr-4 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-100"
            />
          </div>

          <div
            role="group"
            aria-label="Filter status pengerjaan"
            className={`flex items-center gap-1.5 ${
              isHpLayout ? 'flex-nowrap overflow-x-auto pb-1 -mx-1 px-1' : 'flex-wrap'
            }`}
          >
            {(['Semua', ...preset.statusOptions] as const).map((status) => {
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
              {businessType === 'fnb'
                ? 'Belum ada pesanan masuk'
                : 'Belum ada barang servis masuk'}
            </p>
            <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400">
              {businessType === 'fnb'
                ? 'Isi form pesanan di sebelah kiri untuk mencatat pesanan meja atau takeaway.'
                : 'Isi form penerimaan barang di sebelah kiri untuk membuat tanda terima servis pelanggan.'}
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
                <article key={rec.id} className={`space-y-2.5 ${isHpLayout ? 'p-3.5' : 'p-5'}`}>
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
                      {preset.statusOptions.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>

                  <p className="text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                      {preset.detailLabel}:
                    </span>{' '}
                    {rec.complaint}
                  </p>

                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {preset.tagsLabel}: {rec.accessories.join(', ')}
                    {preset.showConditionField && rec.physicalCondition !== '-' && (
                      <>
                        <span className="mx-2" aria-hidden="true">
                          ·
                        </span>
                        {preset.conditionLabel}: {rec.physicalCondition}
                      </>
                    )}
                    {preset.showSerialField && rec.serialOrImei !== '-' && (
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
                      {isFnb && (() => {
                        const idx = preset.statusOptions.indexOf(rec.status);
                        const nextStatus =
                          idx >= 0 && idx < preset.statusOptions.length - 1
                            ? preset.statusOptions[idx + 1]
                            : null;
                        if (!nextStatus) return null;
                        return (
                          <button
                            type="button"
                            onClick={() => updateStatus(rec.id, nextStatus)}
                            className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 whitespace-nowrap dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{nextStatus}</span>
                          </button>
                        );
                      })()}

                      <button
                        type="button"
                        onClick={() => onSendToCashier(rec)}
                        className="inline-flex min-h-8 items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-blue-700 whitespace-nowrap"
                      >
                        <span>{preset.sendToCashierLabel}</span>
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
                        <span>
                          {copiedId === rec.id
                            ? 'Tersalin'
                            : businessType === 'fnb'
                              ? 'Tiket Dapur'
                              : 'Tanda Terima'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => window.print()}
                        aria-label={`Cetak tanda terima ${rec.ticketNo}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 transition-colors hover:border-zinc-400 dark:border-zinc-800 dark:text-zinc-300"
                      >
                        <Printer className="h-3.5 w-3.5" />
                      </button>

                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => deleteRecord(rec.id)}
                          aria-label={`Hapus tanda terima ${rec.ticketNo}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
      </div>
    </div>
  );
}
