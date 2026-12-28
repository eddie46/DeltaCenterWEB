import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Cpu,
  Eraser,
  FileCode2,
  FolderOpen,
  FolderSearch,
  Play,
  Plug,
  PlugZap,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Settings,
  Square,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import {
  ESPLoader,
  Transport,
  type FlashFreqValues,
  type FlashModeValues,
  type FlashSizeValues,
  type IEspLoaderTerminal,
} from 'esptool-js';
import { trackEvent } from '../lib/analytics';
import { formatBytes, md5Hex, parseHexOffset, sha256Short } from '../lib/md5';
import { Esp32Board2D } from './Esp32Board2D';

interface Esp32FlasherViewProps {
  onBackHome: () => void;
}

type WebSerialPort = {
  open: (options: { baudRate: number }) => Promise<void>;
  close: () => Promise<void>;
  readable: ReadableStream<Uint8Array> | null;
  writable: WritableStream<Uint8Array> | null;
  getInfo: () => { usbVendorId?: number; usbProductId?: number };
  setSignals: (signals: {
    dataTerminalReady?: boolean;
    requestToSend?: boolean;
    break?: boolean;
  }) => Promise<void>;
};

type NavigatorWithSerial = Navigator & {
  serial?: {
    requestPort: () => Promise<WebSerialPort>;
  };
};

type ChipPresetId =
  | 'auto'
  | 'esp32'
  | 'esp32s2'
  | 'esp32s3'
  | 'esp32c3'
  | 'esp32c6'
  | 'esp32h2'
  | 'esp8266';

interface ChipPreset {
  id: ChipPresetId;
  label: string;
  cliChip: string;
  bootloaderOffset: string;
  defaultFreq: FlashFreqValues;
}

const CHIP_PRESETS: ChipPreset[] = [
  { id: 'auto', label: 'Auto Detect', cliChip: 'auto', bootloaderOffset: '0x1000', defaultFreq: 'keep' },
  { id: 'esp32', label: 'ESP32', cliChip: 'esp32', bootloaderOffset: '0x1000', defaultFreq: '40m' },
  { id: 'esp32s2', label: 'ESP32-S2', cliChip: 'esp32s2', bootloaderOffset: '0x1000', defaultFreq: '80m' },
  { id: 'esp32s3', label: 'ESP32-S3', cliChip: 'esp32s3', bootloaderOffset: '0x0', defaultFreq: '80m' },
  { id: 'esp32c3', label: 'ESP32-C3', cliChip: 'esp32c3', bootloaderOffset: '0x0', defaultFreq: '80m' },
  { id: 'esp32c6', label: 'ESP32-C6', cliChip: 'esp32c6', bootloaderOffset: '0x0', defaultFreq: '80m' },
  { id: 'esp32h2', label: 'ESP32-H2', cliChip: 'esp32h2', bootloaderOffset: '0x0', defaultFreq: '48m' },
  { id: 'esp8266', label: 'ESP8266', cliChip: 'esp8266', bootloaderOffset: '0x0', defaultFreq: '40m' },
];

const FLASH_BAUDS = [115200, 230400, 460800, 921600, 1500000] as const;
const MONITOR_BAUDS = [9600, 74880, 115200, 230400, 460800, 921600] as const;

const FLASH_MODES: { value: FlashModeValues; label: string }[] = [
  { value: 'keep', label: 'Keep' },
  { value: 'dio', label: 'DIO' },
  { value: 'qio', label: 'QIO' },
  { value: 'dout', label: 'DOUT' },
  { value: 'qout', label: 'QOUT' },
];

const FLASH_FREQS: { value: FlashFreqValues; label: string }[] = [
  { value: 'keep', label: 'Keep' },
  { value: '80m', label: '80 MHz' },
  { value: '40m', label: '40 MHz' },
  { value: '26m', label: '26 MHz' },
  { value: '20m', label: '20 MHz' },
];

const FLASH_SIZES: { value: FlashSizeValues; label: string }[] = [
  { value: 'detect', label: 'Detect' },
  { value: 'keep', label: 'Keep' },
  { value: '2MB', label: '2 MB' },
  { value: '4MB', label: '4 MB' },
  { value: '8MB', label: '8 MB' },
  { value: '16MB', label: '16 MB' },
  { value: '32MB', label: '32 MB' },
];

type LayoutPreset = 'standard' | 'merged';
type ConsoleTab = 'console' | 'monitor' | 'cli';

interface FlashSlot {
  id: string;
  label: string;
  offset: string;
  enabled: boolean;
  fileName: string | null;
  fileSize: number;
  sha256: string | null;
  md5: string | null;
  data: Uint8Array | null;
}

interface DetectedChipInfo {
  chipName: string;
  description: string;
  mac: string;
  crystalMHz: string;
  flashSize: string;
  flashIdHex: string;
  features: string;
  portInfo: string;
}

interface FlashProgressState {
  active: boolean;
  phase: 'idle' | 'erasing' | 'writing' | 'verifying' | 'done' | 'error';
  fileLabel: string;
  writtenBytes: number;
  totalBytes: number;
  percent: number;
  speedKBps: number;
  elapsedSec: number;
}

function createStandardSlots(bootloaderOffset: string): FlashSlot[] {
  return [
    {
      id: 'bootloader',
      label: 'Bootloader',
      offset: bootloaderOffset,
      enabled: true,
      fileName: null,
      fileSize: 0,
      sha256: null,
      md5: null,
      data: null,
    },
    {
      id: 'partitions',
      label: 'Partition Table',
      offset: '0x8000',
      enabled: true,
      fileName: null,
      fileSize: 0,
      sha256: null,
      md5: null,
      data: null,
    },
    {
      id: 'boot_app0',
      label: 'boot_app0 (OTA)',
      offset: '0xe000',
      enabled: false,
      fileName: null,
      fileSize: 0,
      sha256: null,
      md5: null,
      data: null,
    },
    {
      id: 'firmware',
      label: 'Firmware / App',
      offset: '0x10000',
      enabled: true,
      fileName: null,
      fileSize: 0,
      sha256: null,
      md5: null,
      data: null,
    },
  ];
}

function createMergedSlots(): FlashSlot[] {
  return [
    {
      id: 'merged',
      label: 'Merged Firmware',
      offset: '0x0',
      enabled: true,
      fileName: null,
      fileSize: 0,
      sha256: null,
      md5: null,
      data: null,
    },
  ];
}

function mapChipNameToPreset(chipName: string): ChipPresetId {
  const lower = chipName.toLowerCase();
  if (lower.includes('s3')) return 'esp32s3';
  if (lower.includes('s2')) return 'esp32s2';
  if (lower.includes('c6')) return 'esp32c6';
  if (lower.includes('c3')) return 'esp32c3';
  if (lower.includes('h2')) return 'esp32h2';
  if (lower.includes('8266')) return 'esp8266';
  if (lower.includes('esp32')) return 'esp32';
  return 'auto';
}

function formatTimestamp(): string {
  const now = new Date();
  return [
    now.getHours().toString().padStart(2, '0'),
    now.getMinutes().toString().padStart(2, '0'),
    now.getSeconds().toString().padStart(2, '0'),
  ].join(':');
}

interface ScannedFileItem {
  file: File;
  relPath: string;
}

interface WebkitFileSystemEntryLike {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  fullPath: string;
  file?: (success: (file: File) => void, error?: (err: unknown) => void) => void;
  createReader?: () => {
    readEntries: (
      success: (entries: WebkitFileSystemEntryLike[]) => void,
      error?: (err: unknown) => void
    ) => void;
  };
}

async function readEntryRecursively(
  entry: WebkitFileSystemEntryLike,
  prefix = ''
): Promise<ScannedFileItem[]> {
  if (entry.isFile && entry.file) {
    return new Promise((resolve) => {
      entry.file?.(
        (file) => resolve([{ file, relPath: prefix ? `${prefix}/${file.name}` : file.name }]),
        () => resolve([])
      );
    });
  }
  if (entry.isDirectory && entry.createReader) {
    const reader = entry.createReader();
    const collected: WebkitFileSystemEntryLike[] = [];
    const readBatch = (): Promise<void> =>
      new Promise((resolve) => {
        reader.readEntries(
          async (entries) => {
            if (!entries.length) {
              resolve();
              return;
            }
            collected.push(...entries);
            await readBatch();
            resolve();
          },
          () => resolve()
        );
      });
    await readBatch();
    const nextPrefix = prefix ? `${prefix}/${entry.name}` : entry.name;
    const nested = await Promise.all(
      collected.map((child) => readEntryRecursively(child, nextPrefix))
    );
    return nested.flat();
  }
  return [];
}

function isIgnoredBuildPath(relPath: string): boolean {
  const normalized = relPath.replace(/\\/g, '/').toLowerCase();
  return (
    normalized.includes('/cmakefiles/') ||
    normalized.includes('/node_modules/') ||
    normalized.includes('/.git/') ||
    normalized.includes('/kconfig/') ||
    normalized.includes('/esp-idf/')
  );
}

function pathDepth(relPath: string): number {
  return relPath.replace(/\\/g, '/').split('/').filter(Boolean).length;
}

export function Esp32FlasherView({ onBackHome }: Esp32FlasherViewProps) {
  const webSerialSupported =
    typeof navigator !== 'undefined' &&
    'serial' in navigator &&
    Boolean((navigator as Navigator & { serial?: unknown }).serial);

  // Target & serial settings
  const [chipPreset, setChipPreset] = useState<ChipPresetId>('auto');
  const [baudRate, setBaudRate] = useState<number>(115200);
  const [layoutPreset, setLayoutPreset] = useState<LayoutPreset>('standard');
  const [slots, setSlots] = useState<FlashSlot[]>(() => createStandardSlots('0x1000'));
  const [dragActive, setDragActive] = useState(false);

  // Standard SPI Flash Configuration (Espressif SpiFlashConfig)
  const [flashMode, setFlashMode] = useState<FlashModeValues>('keep');
  const [flashFreq, setFlashFreq] = useState<FlashFreqValues>('keep');
  const [flashSize, setFlashSize] = useState<FlashSizeValues>('detect');
  const [compress, setCompress] = useState(true);
  const [eraseAllBeforeFlash, setEraseAllBeforeFlash] = useState(false);
  const [verifyMd5, setVerifyMd5] = useState(true);
  const [hardResetAfter, setHardResetAfter] = useState(true);
  const [showSpiSettings, setShowSpiSettings] = useState(false);

  // Connection & Hardware state
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [busyAction, setBusyAction] = useState<'none' | 'flash' | 'erase' | 'reset' | 'info'>('none');
  const [confirmErase, setConfirmErase] = useState(false);
  const [chipInfo, setChipInfo] = useState<DetectedChipInfo | null>(null);
  const [statusBanner, setStatusBanner] = useState<{
    tone: 'neutral' | 'info' | 'success' | 'error';
    text: string;
  }>({
    tone: 'neutral',
    text: webSerialSupported
      ? 'Hubungkan board ESP32 via kabel USB data, lalu klik Connect.'
      : 'Browser belum mendukung Web Serial API. Gunakan Chrome/Edge desktop atau salin perintah esptool.py.',
  });

  // Progress state
  const [progress, setProgress] = useState<FlashProgressState>({
    active: false,
    phase: 'idle',
    fileLabel: '',
    writtenBytes: 0,
    totalBytes: 0,
    percent: 0,
    speedKBps: 0,
    elapsedSec: 0,
  });

  // Right console tabs
  const [activeTab, setActiveTab] = useState<ConsoleTab>('console');
  const [consoleLines, setConsoleLines] = useState<string[]>([
    'esptool-js Web Flasher siap.',
    'Pilih berkas .bin di tabel partisi kiri atau tarik file langsung ke tabel, lalu klik Connect.',
  ]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // UART Serial Monitor state
  const [monitorRunning, setMonitorRunning] = useState(false);
  const [monitorBaud, setMonitorBaud] = useState<number>(115200);
  const [monitorTimestamps, setMonitorTimestamps] = useState(true);
  const [monitorAutoScroll, setMonitorAutoScroll] = useState(true);
  const [monitorLineEnding, setMonitorLineEnding] = useState<'crlf' | 'lf' | 'none'>('crlf');
  const [monitorInput, setMonitorInput] = useState('');
  const [monitorLines, setMonitorLines] = useState<string[]>([
    'Serial Monitor siap. Klik Mulai Monitor untuk membaca output UART setelah flashing.',
  ]);

  // Refs for Web Serial / esptool-js handles
  const serialPortRef = useRef<WebSerialPort | null>(null);
  const transportRef = useRef<Transport | null>(null);
  const loaderRef = useRef<ESPLoader | null>(null);
  const consoleBoxRef = useRef<HTMLDivElement | null>(null);
  const monitorBoxRef = useRef<HTMLDivElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  // Enable native folder picker (webkitdirectory) safely without TS attribute errors
  useEffect(() => {
    const el = folderInputRef.current;
    if (!el) return;
    el.setAttribute('webkitdirectory', '');
    el.setAttribute('directory', '');
  }, []);

  // Separate UART monitor refs
  const monitorPortRef = useRef<WebSerialPort | null>(null);
  const monitorReaderRef = useRef<ReadableStreamDefaultReader<Uint8Array> | null>(null);
  const monitorWriterRef = useRef<WritableStreamDefaultWriter<Uint8Array> | null>(null);
  const monitorKeepReadingRef = useRef(false);

  const appendConsole = useCallback((line: string) => {
    setConsoleLines((prev) => {
      const cleaned = line.replace(/\r/g, '');
      const parts = cleaned.split('\n');
      const next = [...prev];
      for (const part of parts) {
        if (part.length === 0) continue;
        // Update repeated esptool "Writing at 0x..." progress lines in place to keep log compact
        if (
          part.startsWith('Writing at 0x') &&
          next.length > 0 &&
          next[next.length - 1].startsWith('Writing at 0x')
        ) {
          next[next.length - 1] = part;
        } else {
          next.push(part);
        }
      }
      return next.slice(-250);
    });
  }, []);

  const appendConsoleInline = useCallback((chunk: string) => {
    setConsoleLines((prev) => {
      if (!chunk) return prev;
      const next = [...prev];
      if (next.length === 0) next.push('');

      // Respect carriage-return (\r) overwrite semantics used by esptool progress output
      const segments = chunk.split('\n');
      for (let i = 0; i < segments.length; i += 1) {
        const seg = segments[i];
        if (i > 0) next.push('');
        if (!seg) continue;
        if (seg.includes('\r')) {
          const parts = seg.split('\r');
          const latest = parts[parts.length - 1];
          if (latest) {
            next[next.length - 1] = latest;
          }
        } else if (
          seg.startsWith('Writing at 0x') &&
          next[next.length - 1].startsWith('Writing at 0x')
        ) {
          next[next.length - 1] = seg;
        } else {
          next[next.length - 1] += seg;
        }
      }
      return next.slice(-250);
    });
  }, []);

  const appendMonitor = useCallback(
    (text: string) => {
      setMonitorLines((prev) => {
        const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
        const next = [...prev];
        for (const raw of lines) {
          if (!raw) continue;
          const prefix = monitorTimestamps ? `[${formatTimestamp()}] ` : '';
          next.push(`${prefix}${raw}`);
        }
        return next.slice(-400);
      });
    },
    [monitorTimestamps]
  );

  // Auto-scroll strictly inside console & monitor containers (never jumps outer page)
  useEffect(() => {
    if (activeTab === 'console' && consoleBoxRef.current) {
      consoleBoxRef.current.scrollTop = consoleBoxRef.current.scrollHeight;
    }
  }, [consoleLines, activeTab]);

  useEffect(() => {
    if (activeTab === 'monitor' && monitorAutoScroll && monitorBoxRef.current) {
      monitorBoxRef.current.scrollTop = monitorBoxRef.current.scrollHeight;
    }
  }, [monitorLines, activeTab, monitorAutoScroll]);

  // Cleanup serial handles on unmount
  useEffect(() => {
    return () => {
      monitorKeepReadingRef.current = false;
      void monitorReaderRef.current?.cancel().catch(() => undefined);
      try {
        monitorReaderRef.current?.releaseLock();
      } catch {
        // ignore
      }
      try {
        monitorWriterRef.current?.releaseLock();
      } catch {
        // ignore
      }
      void monitorPortRef.current?.close().catch(() => undefined);
      void transportRef.current?.disconnect().catch(() => undefined);
    };
  }, []);

  const currentPreset = useMemo(
    () => CHIP_PRESETS.find((p) => p.id === chipPreset) ?? CHIP_PRESETS[0],
    [chipPreset]
  );

  const handleChipPresetChange = (nextId: ChipPresetId) => {
    setChipPreset(nextId);
    const preset = CHIP_PRESETS.find((p) => p.id === nextId);
    if (preset && layoutPreset === 'standard') {
      setSlots((prev) =>
        prev.map((slot) =>
          slot.id === 'bootloader' ? { ...slot, offset: preset.bootloaderOffset } : slot
        )
      );
    }
  };

  const handleSwitchLayoutPreset = (nextLayout: LayoutPreset) => {
    setLayoutPreset(nextLayout);
    if (nextLayout === 'merged') {
      setSlots(createMergedSlots());
    } else {
      setSlots(createStandardSlots(currentPreset.bootloaderOffset));
    }
  };

  // Load file into a specific slot
  const loadFileIntoSlot = useCallback(async (slotId: string, file: File) => {
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const [sha, md5] = await Promise.all([sha256Short(bytes), Promise.resolve(md5Hex(bytes))]);

    setSlots((prev) =>
      prev.map((slot) =>
        slot.id === slotId
          ? {
              ...slot,
              enabled: true,
              fileName: file.name,
              fileSize: bytes.byteLength,
              sha256: sha,
              md5,
              data: bytes,
            }
          : slot
      )
    );
    trackEvent('outbound_click', `ESP32 Load Binary: ${file.name}`);
  }, []);

  const handleSlotFileChange = async (slotId: string, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await loadFileIntoSlot(slotId, file);
  };

  // Smart Auto-Filter for Folder Selection (ESP-IDF flasher_args.json, PlatformIO, Arduino, Merged)
  const autoFilterAndLoadFiles = useCallback(
    async (rawItems: ScannedFileItem[], sourceLabel: string) => {
      if (rawItems.length === 0) return;

      const cleanItems = rawItems.filter((item) => !isIgnoredBuildPath(item.relPath));
      const binItems = cleanItems
        .filter((item) => item.file.name.toLowerCase().endsWith('.bin') && item.file.size > 0)
        .sort((a, b) => pathDepth(a.relPath) - pathDepth(b.relPath));

      const ignoredCount = Math.max(0, rawItems.length - binItems.length);

      if (binItems.length === 0) {
        setStatusBanner({
          tone: 'error',
          text: `${sourceLabel}: tidak ditemukan file .bin (${rawItems.length} file lain diabaikan).`,
        });
        appendConsole(
          `[FILTER] ${sourceLabel}: 0 file .bin ditemukan dari ${rawItems.length} file.`
        );
        return;
      }

      // 1. Check for official ESP-IDF build/flasher_args.json for 100% exact offsets & SPI config
      const flasherArgsItem = cleanItems.find(
        (item) => item.file.name.toLowerCase() === 'flasher_args.json'
      );

      if (flasherArgsItem) {
        try {
          const parsed = JSON.parse(await flasherArgsItem.file.text()) as {
            flash_files?: Record<string, string>;
            flash_settings?: {
              flash_mode?: string;
              flash_freq?: string;
              flash_size?: string;
            };
            extra_esptool_args?: { chip?: string };
          };

          if (parsed.flash_files && typeof parsed.flash_files === 'object') {
            const entries = Object.entries(parsed.flash_files).sort(
              (a, b) => (parseHexOffset(a[0]) ?? 0) - (parseHexOffset(b[0]) ?? 0)
            );
            const matchedSlots: FlashSlot[] = [];

            for (const [offsetHex, relTarget] of entries) {
              const normTarget = relTarget.replace(/\\/g, '/').toLowerCase();
              const targetBase = normTarget.split('/').pop() ?? normTarget;
              const found =
                binItems.find((b) => b.relPath.replace(/\\/g, '/').toLowerCase().endsWith(normTarget)) ??
                binItems.find((b) => b.file.name.toLowerCase() === targetBase);
              if (!found) continue;

              const bytes = new Uint8Array(await found.file.arrayBuffer());
              const [sha, md5] = await Promise.all([
                sha256Short(bytes),
                Promise.resolve(md5Hex(bytes)),
              ]);

              const lowerName = found.file.name.toLowerCase();
              const isBootApp = /boot_app\d*|ota_data/.test(lowerName);
              const label = lowerName.includes('bootloader')
                ? 'Bootloader'
                : lowerName.includes('partition')
                  ? 'Partition Table'
                  : isBootApp
                    ? 'boot_app0 (OTA)'
                    : lowerName.includes('spiffs')
                      ? 'SPIFFS'
                      : lowerName.includes('littlefs')
                        ? 'LittleFS'
                        : 'Firmware / App';

              matchedSlots.push({
                id: `idf-${offsetHex}-${matchedSlots.length}`,
                label,
                offset: offsetHex,
                enabled: !isBootApp,
                fileName: found.file.name,
                fileSize: bytes.byteLength,
                sha256: sha,
                md5,
                data: bytes,
              });
            }

            if (matchedSlots.length > 0) {
              setLayoutPreset('standard');
              setSlots(matchedSlots);

              if (parsed.flash_settings?.flash_mode) {
                const fm = parsed.flash_settings.flash_mode.toLowerCase() as FlashModeValues;
                if (FLASH_MODES.some((m) => m.value === fm)) setFlashMode(fm);
              }
              if (parsed.flash_settings?.flash_freq) {
                const ff = parsed.flash_settings.flash_freq.toLowerCase() as FlashFreqValues;
                if (FLASH_FREQS.some((f) => f.value === ff)) setFlashFreq(ff);
              }
              if (parsed.flash_settings?.flash_size) {
                const fs = parsed.flash_settings.flash_size as FlashSizeValues;
                if (FLASH_SIZES.some((s) => s.value === fs)) setFlashSize(fs);
              }
              if (parsed.extra_esptool_args?.chip) {
                const mappedChip = mapChipNameToPreset(parsed.extra_esptool_args.chip);
                if (mappedChip !== 'auto') setChipPreset(mappedChip);
              }

              const summary = matchedSlots.map((s) => `${s.fileName} @ ${s.offset}`).join(', ');
              setStatusBanner({
                tone: 'success',
                text: `${sourceLabel} (ESP-IDF): ${matchedSlots.length} file .bin dimuat otomatis (${ignoredCount} file lain difilter).`,
              });
              appendConsole(
                `[AUTO-FILTER ESP-IDF] ${sourceLabel}: ${matchedSlots.length} file cocok dimuat (${summary}). ${ignoredCount} file non-firmware diabaikan.`
              );
              trackEvent('outbound_click', `ESP32 Auto-Filter Folder ESP-IDF (${matchedSlots.length})`);
              return;
            }
          }
        } catch {
          // Fall back to smart filename classification below
        }
      }

      // 2. Smart filename classification (PlatformIO, Arduino IDE, custom release folder)
      const hintText = `${sourceLabel} ${binItems.map((b) => b.relPath).join(' ')}`.toLowerCase();
      const inferredPreset =
        chipPreset === 'auto' ? mapChipNameToPreset(hintText) : chipPreset;
      const inferredBootOffset =
        CHIP_PRESETS.find((p) => p.id === inferredPreset)?.bootloaderOffset ??
        currentPreset.bootloaderOffset;

      const pickByRegex = (re: RegExp, exclude: Set<File>) =>
        binItems.find((item) => !exclude.has(item.file) && re.test(item.file.name.toLowerCase()));

      const used = new Set<File>();
      const bootloaderItem = pickByRegex(/bootloader/, used);
      if (bootloaderItem) used.add(bootloaderItem.file);

      const partitionsItem = pickByRegex(/partition/, used);
      if (partitionsItem) used.add(partitionsItem.file);

      const bootAppItem = pickByRegex(/boot_app\d*|ota_data/, used);
      if (bootAppItem) used.add(bootAppItem.file);

      const mergedItem = pickByRegex(/merged|factory|full|combined|all[-_]?in[-_]?one/, used);
      if (mergedItem) used.add(mergedItem.file);

      const fsItems = binItems.filter(
        (item) =>
          !used.has(item.file) && /(spiffs|littlefs|fatfs|storage|nvs)/.test(item.file.name.toLowerCase())
      );
      fsItems.forEach((f) => used.add(f.file));

      const remainingAppCandidates = binItems.filter((item) => !used.has(item.file));
      const firmwareItem =
        remainingAppCandidates.find((item) => /^firmware\.bin$/i.test(item.file.name)) ??
        remainingAppCandidates.find((item) => /\.ino\.bin$/i.test(item.file.name)) ??
        remainingAppCandidates.sort((a, b) => b.file.size - a.file.size)[0];

      const hasMultiPartitionParts = Boolean(bootloaderItem || partitionsItem || bootAppItem);

      // Single merged image or folder with only merged binary
      if (mergedItem && !hasMultiPartitionParts && !firmwareItem) {
        const bytes = new Uint8Array(await mergedItem.file.arrayBuffer());
        const [sha, md5] = await Promise.all([sha256Short(bytes), Promise.resolve(md5Hex(bytes))]);
        setLayoutPreset('merged');
        setSlots([
          {
            id: 'merged',
            label: 'Merged Firmware',
            offset: '0x0',
            enabled: true,
            fileName: mergedItem.file.name,
            fileSize: bytes.byteLength,
            sha256: sha,
            md5,
            data: bytes,
          },
        ]);
        setStatusBanner({
          tone: 'success',
          text: `${sourceLabel}: 1 file merged dimuat ke 0x0 (${ignoredCount} file lain difilter).`,
        });
        appendConsole(
          `[AUTO-FILTER] ${sourceLabel}: ${mergedItem.file.name} @ 0x0 (${formatBytes(bytes.byteLength)}). ${ignoredCount} file lain diabaikan.`
        );
        return;
      }

      // Multi-partition mapping (or single app firmware into standard 0x10000)
      if (inferredPreset !== 'auto' && chipPreset === 'auto') {
        setChipPreset(inferredPreset);
      }

      const nextSlots = createStandardSlots(inferredBootOffset);
      const fillSlot = async (slotId: string, item?: ScannedFileItem, defaultEnabled = true) => {
        if (!item) return null;
        const bytes = new Uint8Array(await item.file.arrayBuffer());
        const [sha, md5] = await Promise.all([sha256Short(bytes), Promise.resolve(md5Hex(bytes))]);
        const target = nextSlots.find((s) => s.id === slotId);
        if (target) {
          target.enabled = defaultEnabled;
          target.fileName = item.file.name;
          target.fileSize = bytes.byteLength;
          target.sha256 = sha;
          target.md5 = md5;
          target.data = bytes;
        }
        return target;
      };

      const loadedSummary: string[] = [];
      const bSlot = await fillSlot('bootloader', bootloaderItem);
      if (bSlot) loadedSummary.push(`${bSlot.fileName} @ ${bSlot.offset}`);

      const pSlot = await fillSlot('partitions', partitionsItem);
      if (pSlot) loadedSummary.push(`${pSlot.fileName} @ ${pSlot.offset}`);

      const otaSlot = await fillSlot('boot_app0', bootAppItem, false);
      if (otaSlot) loadedSummary.push(`${otaSlot.fileName} @ ${otaSlot.offset} (uncek)`);

      const appTarget = firmwareItem ?? (hasMultiPartitionParts ? undefined : mergedItem);
      const fwSlot = await fillSlot('firmware', appTarget);
      if (fwSlot) loadedSummary.push(`${fwSlot.fileName} @ ${fwSlot.offset}`);

      for (const fsItem of fsItems) {
        const lower = fsItem.file.name.toLowerCase();
        const bytes = new Uint8Array(await fsItem.file.arrayBuffer());
        const [sha, md5] = await Promise.all([sha256Short(bytes), Promise.resolve(md5Hex(bytes))]);
        const fsOffset = lower.includes('nvs') ? '0x9000' : '0x290000';
        const fsLabel = lower.includes('littlefs')
          ? 'LittleFS'
          : lower.includes('fatfs')
            ? 'FatFS'
            : lower.includes('nvs')
              ? 'NVS'
              : 'SPIFFS';
        nextSlots.push({
          id: `fs-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          label: fsLabel,
          offset: fsOffset,
          enabled: true,
          fileName: fsItem.file.name,
          fileSize: bytes.byteLength,
          sha256: sha,
          md5,
          data: bytes,
        });
        loadedSummary.push(`${fsItem.file.name} @ ${fsOffset}`);
      }

      setLayoutPreset('standard');
      setSlots(nextSlots);

      const skippedBins = Math.max(0, binItems.length - loadedSummary.length);
      const totalFiltered = ignoredCount + skippedBins;
      setStatusBanner({
        tone: 'success',
        text: `${sourceLabel}: ${loadedSummary.length} file .bin dimuat otomatis (${totalFiltered} file lain difilter).`,
      });
      appendConsole(
        `[AUTO-FILTER] ${sourceLabel}: ${loadedSummary.length} file dimuat (${loadedSummary.join(', ')}). ${totalFiltered} file lain diabaikan.`
      );
      trackEvent('outbound_click', `ESP32 Auto-Filter Folder (${loadedSummary.length} bins)`);
    },
    [appendConsole, chipPreset, currentPreset.bootloaderOffset]
  );

  // Native Folder Picker Handler (Auto-filters all non-.bin files)
  const handleSelectFolder = async (e: ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const rawItems: ScannedFileItem[] = Array.from(fileList).map((file) => {
      const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
      return { file, relPath: rel };
    });
    const firstRel = rawItems[0]?.relPath || '';
    const folderName = firstRel.includes('/') ? `Folder "${firstRel.split('/')[0]}"` : 'Folder';
    e.target.value = '';
    await autoFilterAndLoadFiles(rawItems, folderName);
  };

  // Smart Drag & Drop of files OR entire build folders
  const handleDropFiles = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);

    const dtItems = e.dataTransfer.items;
    if (dtItems && dtItems.length > 0) {
      const entries: WebkitFileSystemEntryLike[] = [];
      for (const item of Array.from(dtItems)) {
        const entry = (
          item as DataTransferItem & { webkitGetAsEntry?: () => WebkitFileSystemEntryLike | null }
        ).webkitGetAsEntry?.();
        if (entry) entries.push(entry);
      }

      if (entries.length > 0) {
        const scanned = (await Promise.all(entries.map((entry) => readEntryRecursively(entry)))).flat();
        const hasFolder = entries.some((entry) => entry.isDirectory);
        if (hasFolder || scanned.length > 1) {
          const label = hasFolder ? `Folder "${entries[0].name}"` : `${scanned.length} file`;
          await autoFilterAndLoadFiles(scanned, label);
          return;
        }
      }
    }

    const files = Array.from(e.dataTransfer.files);
    if (files.length === 0) return;

    if (files.length > 1 || !files[0].name.toLowerCase().endsWith('.bin')) {
      await autoFilterAndLoadFiles(
        files.map((file) => ({ file, relPath: file.name })),
        `${files.length} file`
      );
      return;
    }

    // Single .bin drop: respect active layout or smart-detect merged/slot
    const file = files[0];
    const lower = file.name.toLowerCase();
    if (/merged|full|factory|combined/i.test(lower)) {
      await autoFilterAndLoadFiles([{ file, relPath: file.name }], file.name);
      return;
    }

    if (layoutPreset === 'merged') {
      await loadFileIntoSlot('merged', file);
    } else if (lower.includes('bootloader')) {
      await loadFileIntoSlot('bootloader', file);
    } else if (lower.includes('partition')) {
      await loadFileIntoSlot('partitions', file);
    } else if (lower.includes('boot_app0') || lower.includes('ota_data')) {
      await loadFileIntoSlot('boot_app0', file);
    } else if (lower.includes('spiffs') || lower.includes('littlefs') || lower.includes('fatfs')) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const [sha, md5] = await Promise.all([sha256Short(bytes), Promise.resolve(md5Hex(bytes))]);
      const fsId = `fs-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setSlots((prev) => [
        ...prev,
        {
          id: fsId,
          label: lower.includes('littlefs') ? 'LittleFS' : 'SPIFFS',
          offset: '0x290000',
          enabled: true,
          fileName: file.name,
          fileSize: bytes.byteLength,
          sha256: sha,
          md5,
          data: bytes,
        },
      ]);
    } else {
      await loadFileIntoSlot('firmware', file);
    }
    appendConsole(`File dimuat: ${file.name} (${formatBytes(file.size)})`);
  };

  const handleAddCustomSlot = () => {
    const newId = `custom-${Date.now()}`;
    setSlots((prev) => [
      ...prev,
      {
        id: newId,
        label: `Partisi #${prev.length + 1}`,
        offset: '0x290000',
        enabled: true,
        fileName: null,
        fileSize: 0,
        sha256: null,
        md5: null,
        data: null,
      },
    ]);
  };

  const handleClearOrRemoveSlot = (slotId: string) => {
    const isBuiltIn = ['bootloader', 'partitions', 'boot_app0', 'firmware', 'merged'].includes(slotId);
    if (isBuiltIn) {
      setSlots((prev) =>
        prev.map((slot) =>
          slot.id === slotId
            ? { ...slot, fileName: null, fileSize: 0, sha256: null, md5: null, data: null }
            : slot
        )
      );
    } else {
      setSlots((prev) => prev.filter((slot) => slot.id !== slotId));
    }
  };

  // Stop UART Serial Monitor cleanly
  const stopMonitor = useCallback(async () => {
    monitorKeepReadingRef.current = false;
    try {
      if (monitorReaderRef.current) {
        await monitorReaderRef.current.cancel();
        monitorReaderRef.current.releaseLock();
        monitorReaderRef.current = null;
      }
    } catch {
      // ignore
    }
    try {
      if (monitorWriterRef.current) {
        monitorWriterRef.current.releaseLock();
        monitorWriterRef.current = null;
      }
    } catch {
      // ignore
    }
    try {
      if (monitorPortRef.current) {
        await monitorPortRef.current.close();
        monitorPortRef.current = null;
      }
    } catch {
      // ignore
    }
    setMonitorRunning(false);
  }, []);

  // Disconnect esptool-js bootloader session
  const handleDisconnect = useCallback(async () => {
    try {
      if (transportRef.current) {
        await transportRef.current.disconnect();
      }
    } catch {
      // ignore
    }
    loaderRef.current = null;
    transportRef.current = null;
    serialPortRef.current = null;
    setConnected(false);
    setConfirmErase(false);
    setChipInfo(null);
    setBusyAction('none');
    setStatusBanner({
      tone: 'neutral',
      text: 'Koneksi USB Serial diputus.',
    });
    appendConsole('Port USB Serial ditutup.');
  }, [appendConsole]);

  // Read full hardware chip info from active ESPLoader
  const refreshChipMetadata = useCallback(
    async (loader: ESPLoader, transport: Transport) => {
      const chipName = loader.chip.CHIP_NAME || 'ESP32';
      let description = chipName;
      let mac = '—';
      let crystalMHz = '40 MHz';
      let flashSizeStr = '—';
      let flashIdHex = '—';
      let features = '—';

      try {
        description = await loader.chip.getChipDescription(loader);
      } catch {
        // fallback to chipName
      }
      try {
        mac = (await loader.chip.readMac(loader)).toUpperCase();
      } catch {
        // ignore
      }
      try {
        const xtal = await loader.chip.getCrystalFreq(loader);
        crystalMHz = `${xtal} MHz`;
      } catch {
        // ignore
      }
      try {
        const rawFlashId = await loader.readFlashId();
        flashIdHex = `0x${(rawFlashId & 0xffffff).toString(16).padStart(6, '0').toUpperCase()}`;
      } catch {
        // ignore
      }
      try {
        const detectedSize = await loader.detectFlashSize();
        if (detectedSize) flashSizeStr = detectedSize;
      } catch {
        // ignore
      }
      try {
        const featList = await loader.chip.getChipFeatures(loader);
        if (featList.length > 0) features = featList.slice(0, 3).join(', ');
      } catch {
        // ignore
      }

      const info: DetectedChipInfo = {
        chipName,
        description,
        mac,
        crystalMHz,
        flashSize: flashSizeStr,
        flashIdHex,
        features,
        portInfo: transport.getInfo() || 'USB Serial',
      };
      setChipInfo(info);

      // Auto-sync chip preset and bootloader offset if bootloader slot is still empty
      const mapped = mapChipNameToPreset(chipName);
      if (mapped !== 'auto') {
        setChipPreset(mapped);
        const bootloaderHex = `0x${loader.chip.BOOTLOADER_FLASH_OFFSET.toString(16)}`;
        setSlots((prev) =>
          prev.map((slot) =>
            slot.id === 'bootloader' && !slot.fileName
              ? { ...slot, offset: bootloaderHex }
              : slot
          )
        );
      }
      return info;
    },
    []
  );

  // Connect via real esptool-js
  const handleConnect = async () => {
    if (!webSerialSupported) {
      setStatusBanner({
        tone: 'error',
        text: 'Web Serial API tidak tersedia di browser ini. Gunakan Chrome atau Edge desktop.',
      });
      return;
    }

    if (monitorRunning) {
      await stopMonitor();
    }

    setConnecting(true);
    setActiveTab('console');
    setStatusBanner({
      tone: 'info',
      text: 'Memilih port USB Serial & sinkronisasi ROM bootloader ESP32...',
    });

    try {
      const serialApi = (navigator as NavigatorWithSerial).serial;
      if (!serialApi) {
        throw new Error('Web Serial API tidak tersedia.');
      }
      const port = await serialApi.requestPort();
      const transport = new Transport(
        port as unknown as ConstructorParameters<typeof Transport>[0],
        false
      );

      const terminal: IEspLoaderTerminal = {
        clean: () => setConsoleLines([]),
        writeLine: (data: string) => appendConsole(data),
        write: (data: string) => appendConsoleInline(data),
      };

      const loader = new ESPLoader({
        transport,
        baudrate: baudRate,
        romBaudrate: 115200,
        terminal,
      });

      appendConsole(`Membuka port pada ${baudRate} bps...`);
      await loader.main();

      serialPortRef.current = port;
      transportRef.current = transport;
      loaderRef.current = loader;

      const detected = await refreshChipMetadata(loader, transport);
      setConnected(true);
      setStatusBanner({
        tone: 'success',
        text: `Terhubung ke ${detected.description} · Flash ${detected.flashSize} · MAC ${detected.mac}`,
      });
      appendConsole(`Stub aktif. Siap melakukan flashing pada ${baudRate} bps.`);
      trackEvent('outbound_click', `ESP32 Connected: ${detected.chipName}`);
    } catch (err) {
      try {
        await transportRef.current?.disconnect();
      } catch {
        // ignore
      }
      loaderRef.current = null;
      transportRef.current = null;
      serialPortRef.current = null;
      setConnected(false);

      const message =
        err instanceof Error && err.name === 'NotFoundError'
          ? 'Pemilihan port USB dibatalkan.'
          : err instanceof Error
            ? `Gagal terhubung ke bootloader: ${err.message}`
            : 'Gagal membuka koneksi USB Serial.';
      setStatusBanner({ tone: 'error', text: message });
      appendConsole(`[ERROR] ${message}`);
    } finally {
      setConnecting(false);
    }
  };

  // Active valid rows ready to flash
  const activeReadySlots = useMemo(() => {
    return slots
      .filter((slot) => slot.enabled && slot.data !== null)
      .map((slot) => ({
        slot,
        address: parseHexOffset(slot.offset),
      }));
  }, [slots]);

  const hasInvalidOffset = useMemo(
    () => slots.some((slot) => slot.enabled && parseHexOffset(slot.offset) === null),
    [slots]
  );

  const totalSelectedBytes = useMemo(
    () => activeReadySlots.reduce((sum, item) => sum + (item.slot.data?.byteLength ?? 0), 0),
    [activeReadySlots]
  );

  // Execute real Flash / Program via esptool-js
  const handleProgramFlash = async () => {
    const loader = loaderRef.current;
    if (!loader || !connected) {
      setStatusBanner({
        tone: 'error',
        text: 'Hubungkan perangkat ESP32 terlebih dahulu sebelum memulai flashing.',
      });
      return;
    }

    if (activeReadySlots.length === 0) {
      setStatusBanner({
        tone: 'error',
        text: 'Muat dan centang minimal satu berkas firmware (.bin) untuk diprogram.',
      });
      return;
    }

    const invalidRow = activeReadySlots.find((item) => item.address === null);
    if (invalidRow) {
      setStatusBanner({
        tone: 'error',
        text: `Alamat hex tidak valid pada baris "${invalidRow.slot.label}" (${invalidRow.slot.offset}).`,
      });
      return;
    }

    setBusyAction('flash');
    setConfirmErase(false);
    setActiveTab('console');

    const fileArray = activeReadySlots.map((item) => ({
      data: item.slot.data as Uint8Array,
      address: item.address as number,
    }));

    const totalBytesAll = fileArray.reduce((sum, f) => sum + f.data.byteLength, 0);
    const startTime = performance.now();

    setProgress({
      active: true,
      phase: eraseAllBeforeFlash ? 'erasing' : 'writing',
      fileLabel: activeReadySlots[0].slot.fileName || activeReadySlots[0].slot.label,
      writtenBytes: 0,
      totalBytes: totalBytesAll,
      percent: 0,
      speedKBps: 0,
      elapsedSec: 0,
    });

    setStatusBanner({
      tone: 'info',
      text: `Memprogram ${fileArray.length} partisi (${formatBytes(totalBytesAll)}) ke flash...`,
    });

    try {
      await loader.writeFlash({
        fileArray,
        flashSize,
        flashMode,
        flashFreq,
        eraseAll: eraseAllBeforeFlash,
        compress,
        calculateMD5Hash: verifyMd5 ? md5Hex : undefined,
        reportProgress: (fileIndex: number, written: number, total: number) => {
          const priorBytes = fileArray
            .slice(0, fileIndex)
            .reduce((sum, item) => sum + item.data.byteLength, 0);
          const overallWritten = Math.min(totalBytesAll, priorBytes + written);
          const elapsedSec = Math.max(0.05, (performance.now() - startTime) / 1000);
          const speedKBps = overallWritten / 1024 / elapsedSec;
          const pct =
            totalBytesAll > 0
              ? Math.min(100, Math.round((overallWritten / totalBytesAll) * 100))
              : Math.min(100, Math.round((written / Math.max(1, total)) * 100));
          const currentSlot = activeReadySlots[fileIndex]?.slot;
          setProgress({
            active: true,
            phase: pct >= 100 && verifyMd5 ? 'verifying' : 'writing',
            fileLabel: currentSlot
              ? `${currentSlot.offset} · ${currentSlot.fileName ?? currentSlot.label}`
              : `Partisi ${fileIndex + 1}`,
            writtenBytes: overallWritten,
            totalBytes: totalBytesAll,
            percent: pct,
            speedKBps,
            elapsedSec,
          });
        },
      });

      if (hardResetAfter) {
        appendConsole('Hard resetting via RTS pin...');
        await loader.after('hard_reset');
      } else {
        await loader.after('no_reset');
      }

      const elapsedSec = (performance.now() - startTime) / 1000;
      setProgress({
        active: false,
        phase: 'done',
        fileLabel: `${fileArray.length} partisi selesai`,
        writtenBytes: totalBytesAll,
        totalBytes: totalBytesAll,
        percent: 100,
        speedKBps: totalBytesAll / 1024 / Math.max(0.1, elapsedSec),
        elapsedSec,
      });
      setStatusBanner({
        tone: 'success',
        text: `Flashing selesai dalam ${elapsedSec.toFixed(1)} detik (${formatBytes(totalBytesAll)}).`,
      });
      appendConsole(`Flashing berhasil (${elapsedSec.toFixed(1)} dtk).`);
      trackEvent('outbound_click', `ESP32 Flash Success (${fileArray.length} files)`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Proses flashing terhenti.';
      setProgress((prev) => ({ ...prev, active: false, phase: 'error' }));
      setStatusBanner({ tone: 'error', text: `Flash gagal: ${msg}` });
      appendConsole(`[ERROR] Flash gagal: ${msg}`);
    } finally {
      setBusyAction('none');
    }
  };

  // Erase entire SPI flash
  const handleEraseFlash = async () => {
    const loader = loaderRef.current;
    if (!loader || !connected) return;
    if (!confirmErase) {
      setConfirmErase(true);
      return;
    }

    setConfirmErase(false);
    setBusyAction('erase');
    setActiveTab('console');
    setProgress({
      active: true,
      phase: 'erasing',
      fileLabel: 'Menghapus seluruh memori SPI Flash...',
      writtenBytes: 0,
      totalBytes: 0,
      percent: 100,
      speedKBps: 0,
      elapsedSec: 0,
    });
    setStatusBanner({
      tone: 'info',
      text: 'Menghapus seluruh SPI Flash (tunggu beberapa detik)...',
    });

    const t0 = performance.now();
    try {
      await loader.eraseFlash();
      const secs = (performance.now() - t0) / 1000;
      setProgress({
        active: false,
        phase: 'done',
        fileLabel: 'Erase Flash selesai',
        writtenBytes: 0,
        totalBytes: 0,
        percent: 100,
        speedKBps: 0,
        elapsedSec: secs,
      });
      setStatusBanner({
        tone: 'success',
        text: `Seluruh memori SPI Flash berhasil dihapus dalam ${secs.toFixed(1)} detik.`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menghapus flash.';
      setProgress((prev) => ({ ...prev, active: false, phase: 'error' }));
      setStatusBanner({ tone: 'error', text: `Erase Flash gagal: ${msg}` });
      appendConsole(`[ERROR] ${msg}`);
    } finally {
      setBusyAction('none');
    }
  };

  // Hard reset connected board
  const handleHardReset = async () => {
    const loader = loaderRef.current;
    if (!loader || !connected) return;
    setBusyAction('reset');
    try {
      appendConsole('Mengirim sinyal Hard Reset (RTS/EN)...');
      await loader.after('hard_reset');
      setStatusBanner({
        tone: 'success',
        text: 'Perintah Hard Reset terkirim ke board.',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal reset board.';
      setStatusBanner({ tone: 'error', text: msg });
    } finally {
      setBusyAction('none');
    }
  };

  // Start UART Serial Monitor
  const handleStartMonitor = async () => {
    if (!webSerialSupported) return;
    if (connected) {
      await handleDisconnect();
    }

    try {
      const serialApi = (navigator as NavigatorWithSerial).serial;
      if (!serialApi) {
        throw new Error('Web Serial API tidak tersedia.');
      }
      const port = await serialApi.requestPort();
      await port.open({ baudRate: monitorBaud });
      monitorPortRef.current = port;
      monitorKeepReadingRef.current = true;
      setMonitorRunning(true);
      appendMonitor(`--- Serial Monitor terbuka pada ${monitorBaud} bps ---`);

      if (port.writable) {
        monitorWriterRef.current = port.writable.getWriter();
      }

      if (port.readable) {
        const reader = port.readable.getReader();
        monitorReaderRef.current = reader;
        const decoder = new TextDecoder();
        (async () => {
          try {
            while (monitorKeepReadingRef.current) {
              const { value, done } = await reader.read();
              if (done) break;
              if (value) {
                appendMonitor(decoder.decode(value, { stream: true }));
              }
            }
          } catch {
            // port closed
          } finally {
            setMonitorRunning(false);
          }
        })();
      }
    } catch (err) {
      const msg =
        err instanceof Error && err.name === 'NotFoundError'
          ? 'Pemilihan port dibatalkan.'
          : err instanceof Error
            ? err.message
            : 'Gagal membuka Serial Monitor.';
      appendMonitor(`[ERROR] ${msg}`);
      setMonitorRunning(false);
    }
  };

  const handleMonitorResetBoard = async () => {
    const port = monitorPortRef.current;
    if (!port) return;
    try {
      await port.setSignals({ dataTerminalReady: false, requestToSend: true });
      await new Promise((r) => setTimeout(r, 120));
      await port.setSignals({ dataTerminalReady: false, requestToSend: false });
      appendMonitor('--- Board di-reset via RTS ---');
    } catch {
      appendMonitor('[ERROR] Port tidak mendukung sinyal RTS reset.');
    }
  };

  const handleSendMonitorTx = async (e: FormEvent) => {
    e.preventDefault();
    const writer = monitorWriterRef.current;
    if (!writer || !monitorInput) return;
    const suffix =
      monitorLineEnding === 'crlf' ? '\r\n' : monitorLineEnding === 'lf' ? '\n' : '';
    try {
      await writer.write(new TextEncoder().encode(`${monitorInput}${suffix}`));
      appendMonitor(`> ${monitorInput}`);
      setMonitorInput('');
    } catch {
      appendMonitor('[ERROR] Gagal mengirim teks ke UART.');
    }
  };

  // Auto-generated standard multi-offset esptool.py CLI command
  const esptoolCliCommand = useMemo(() => {
    const chipFlag = currentPreset.cliChip === 'auto' ? '' : `--chip ${currentPreset.cliChip} `;
    const afterFlag = hardResetAfter ? 'hard_reset' : 'no_reset';
    const compressFlag = compress ? ' -z' : '';
    const eraseFlag = eraseAllBeforeFlash ? ' --erase-all' : '';
    const enabledRows = slots.filter((s) => s.enabled);
    const pairArgs =
      enabledRows.length > 0
        ? enabledRows
            .map((row) => `${row.offset.trim() || '0x10000'} ${row.fileName || `${row.id}.bin`}`)
            .join(' ')
        : `${currentPreset.bootloaderOffset} firmware.bin`;

    return `esptool.py ${chipFlag}--baud ${baudRate} --before default_reset --after ${afterFlag} write_flash${compressFlag}${eraseFlag} --flash_mode ${flashMode} --flash_freq ${flashFreq} --flash_size ${flashSize} ${pairArgs}`.replace(
      /\s+/g,
      ' '
    );
  }, [
    currentPreset,
    baudRate,
    hardResetAfter,
    compress,
    eraseAllBeforeFlash,
    flashMode,
    flashFreq,
    flashSize,
    slots,
  ]);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore clipboard block
    }
  };

  const totalProgressSegments = 28;
  const litProgressSegments = Math.round((progress.percent / 100) * totalProgressSegments);

  return (
    <div className="flex min-h-[calc(100vh-118px)] flex-col overflow-hidden rounded-2xl border-2 border-zinc-700 bg-gradient-to-b from-[#1E242E] via-[#151A22] to-[#0E1218] text-zinc-100 shadow-xl">
      {/* TOP ENGRAVED ALUMINUM HARDWARE HEADER */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-zinc-700/80 bg-[#131820] px-3.5 py-2.5">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#1A212C] px-2.5 py-1 font-mono text-[11px] font-semibold text-zinc-200 transition-colors hover:border-cyan-500/70 hover:text-cyan-300 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>BERANDA</span>
          </button>

          <div className="h-5 w-px bg-zinc-700/80" aria-hidden="true" />

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`h-2.5 w-2.5 rounded-full border ${
                connected
                  ? 'border-emerald-300 bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]'
                  : 'border-zinc-600 bg-zinc-700'
              }`}
              aria-hidden="true"
            />
            <Cpu className="h-4 w-4 text-cyan-400" aria-hidden="true" />
            <h1 className="font-mono text-xs font-bold tracking-wider text-zinc-100 whitespace-nowrap">
              ESP-PROG V2 · ESP32 FLASH STATION
            </h1>
            <span className="hidden font-mono text-[11px] text-zinc-400 whitespace-nowrap sm:inline">
              · esptool-js · WEB SERIAL
            </span>
          </div>
        </div>

        {/* Right Faceplate Controls: Target Chip, Baudrate, Integrated SPI Gear, Connect */}
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 font-mono text-[11px] text-zinc-400">
            <span className="whitespace-nowrap">CHIP</span>
            <select
              value={chipPreset}
              onChange={(e) => handleChipPresetChange(e.target.value as ChipPresetId)}
              disabled={busyAction !== 'none'}
              className="min-h-8 rounded-lg border border-zinc-700 bg-[#0B0F16] px-2 py-1 font-mono text-[11px] font-semibold text-zinc-100 outline-none focus:border-cyan-500"
            >
              {CHIP_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-1.5 font-mono text-[11px] text-zinc-400">
            <span className="whitespace-nowrap">BAUD</span>
            <select
              value={baudRate}
              onChange={(e) => setBaudRate(Number(e.target.value))}
              disabled={connected || connecting}
              className="min-h-8 rounded-lg border border-zinc-700 bg-[#0B0F16] px-2 py-1 font-mono text-[11px] font-semibold tabular-nums text-cyan-300 outline-none focus:border-cyan-500 disabled:opacity-60"
            >
              {FLASH_BAUDS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </label>

          {/* Integrated Gear / SPI Config Toggle Button inside the 2D Panel */}
          <button
            type="button"
            onClick={() => setShowSpiSettings((prev) => !prev)}
            title="Pengaturan SPI Flash (Mode, Speed, Size, Flags)"
            className={`inline-flex min-h-8 items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 ${
              showSpiSettings
                ? 'border-amber-400/80 bg-amber-500/20 text-amber-200'
                : 'border-zinc-700 bg-[#1A212C] text-zinc-200 hover:border-zinc-500 hover:text-white'
            }`}
          >
            <Settings className="h-3.5 w-3.5" aria-hidden="true" />
            <span>SPI CFG</span>
          </button>

          {connected ? (
            <button
              type="button"
              onClick={handleDisconnect}
              disabled={busyAction !== 'none'}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-emerald-400/70 bg-emerald-500/20 px-3 py-1 font-mono text-[11px] font-bold text-emerald-200 transition-colors hover:bg-emerald-500/30 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <PlugZap className="h-3.5 w-3.5" aria-hidden="true" />
              <span>DISCONNECT</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleConnect}
              disabled={connecting || !webSerialSupported}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-cyan-400/80 bg-cyan-500/20 px-3.5 py-1 font-mono text-[11px] font-bold text-cyan-200 transition-colors hover:bg-cyan-500/30 disabled:opacity-45 whitespace-nowrap shrink-0"
            >
              <Plug className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{connecting ? 'SYNCING...' : 'CONNECT USB'}</span>
            </button>
          )}
        </div>
      </div>

      {/* INLINE RECESSED SPI FLASH CONFIGURATION DRAWER (TOGGLED BY GEAR BUTTON) */}
      {showSpiSettings && (
        <div className="border-b border-zinc-700/80 bg-[#0B1017] px-3.5 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5">
            <div className="flex items-center gap-2 font-mono text-[11px] font-bold text-amber-300">
              <Settings className="h-3.5 w-3.5" aria-hidden="true" />
              <span>SPI FLASH CONFIGURATION &amp; PROGRAMMING FLAGS</span>
            </div>
            <button
              type="button"
              onClick={() => setShowSpiSettings(false)}
              className="inline-flex h-6 w-6 items-center justify-center rounded border border-zinc-700 bg-[#151C26] text-zinc-400 hover:text-zinc-100"
              aria-label="Tutup pengaturan SPI"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,440px)_minmax(0,1fr)] lg:items-center">
            <div className="grid grid-cols-3 gap-2">
              <label className="block">
                <span className="block font-mono text-[10px] text-zinc-400">FLASH MODE</span>
                <select
                  value={flashMode}
                  onChange={(e) => setFlashMode(e.target.value as FlashModeValues)}
                  className="mt-1 min-h-8 w-full rounded border border-zinc-700 bg-[#121822] px-2 py-1 font-mono text-xs text-zinc-100 outline-none focus:border-cyan-500"
                >
                  {FLASH_MODES.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="block font-mono text-[10px] text-zinc-400">SPI SPEED</span>
                <select
                  value={flashFreq}
                  onChange={(e) => setFlashFreq(e.target.value as FlashFreqValues)}
                  className="mt-1 min-h-8 w-full rounded border border-zinc-700 bg-[#121822] px-2 py-1 font-mono text-xs text-zinc-100 outline-none focus:border-cyan-500"
                >
                  {FLASH_FREQS.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="block font-mono text-[10px] text-zinc-400">FLASH SIZE</span>
                <select
                  value={flashSize}
                  onChange={(e) => setFlashSize(e.target.value as FlashSizeValues)}
                  className="mt-1 min-h-8 w-full rounded border border-zinc-700 bg-[#121822] px-2 py-1 font-mono text-xs text-zinc-100 outline-none focus:border-cyan-500"
                >
                  {FLASH_SIZES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-zinc-800 bg-[#101620] px-3 py-2 font-mono text-[11px] text-zinc-200">
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={compress}
                  onChange={(e) => setCompress(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-zinc-600 bg-zinc-900 accent-cyan-500"
                />
                <span>Compress (-z)</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={eraseAllBeforeFlash}
                  onChange={(e) => setEraseAllBeforeFlash(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-zinc-600 bg-zinc-900 accent-amber-500"
                />
                <span>Erase All</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={verifyMd5}
                  onChange={(e) => setVerifyMd5(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-zinc-600 bg-zinc-900 accent-emerald-500"
                />
                <span>Verify MD5</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={hardResetAfter}
                  onChange={(e) => setHardResetAfter(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-zinc-600 bg-zinc-900 accent-cyan-500"
                />
                <span>Hard Reset</span>
              </label>
            </div>
          </div>
        </div>
      )}

      {/* MAIN 2D BENCHTOP BODY */}
      <div className="grid flex-1 grid-cols-1 gap-3 p-3 lg:grid-cols-12">
        {/* LEFT HARDWARE DECK (7 cols): 2D ESP32 PCB + Recessed Partition Bay + Tactile Flash Controls */}
        <div className="flex flex-col gap-3 lg:col-span-7">
          {/* 1. INTERACTIVE 2D ESP32 DEVKIT PCB MODULE */}
          <Esp32Board2D
            chipLabel={currentPreset.label}
            chipDescription={chipInfo?.description}
            mac={chipInfo?.mac}
            flashSize={chipInfo?.flashSize}
            flashIdHex={chipInfo?.flashIdHex}
            crystalMHz={chipInfo?.crystalMHz}
            baudRate={baudRate}
            connected={connected}
            connecting={connecting}
            busyAction={busyAction}
            progressPercent={progress.percent}
            partitions={slots.map((s) => ({
              id: s.id,
              label: s.label,
              offsetHex: s.offset,
              loaded: s.data !== null,
              enabled: s.enabled,
              sizeBytes: s.fileSize,
            }))}
            onResetBoard={handleHardReset}
            onToggleConnect={connected ? handleDisconnect : handleConnect}
          />

          {/* 2. RECESSED MULTI-OFFSET FIRMWARE PARTITION BAY */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDropFiles}
            className={`flex flex-1 flex-col overflow-hidden rounded-xl border-2 bg-[#060A0F] transition-colors ${
              dragActive ? 'border-cyan-400 bg-cyan-950/20' : 'border-zinc-800'
            }`}
          >
            {/* Partition Bay Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 bg-[#0D131C] px-3.5 py-2">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] font-bold tracking-wider text-zinc-200">
                  FIRMWARE PARTITION TABLE
                </span>
                <span className="hidden font-mono text-[10px] text-zinc-500 sm:inline">
                  · Drag folder / .bin
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  ref={folderInputRef}
                  type="file"
                  multiple
                  onChange={handleSelectFolder}
                  className="sr-only"
                  aria-label="Pilih folder build firmware ESP32"
                />
                <button
                  type="button"
                  onClick={() => folderInputRef.current?.click()}
                  title="Pilih folder build (PlatformIO / ESP-IDF / Arduino) — otomatis filter file .bin & offset"
                  className="inline-flex min-h-7 items-center gap-1 rounded border border-cyan-500/60 bg-cyan-500/15 px-2.5 font-mono text-[10px] font-bold text-cyan-200 transition-colors hover:bg-cyan-500/25 whitespace-nowrap shrink-0"
                >
                  <FolderSearch className="h-3 w-3" aria-hidden="true" />
                  <span>PILIH FOLDER</span>
                </button>

                <div className="flex items-center gap-0.5 rounded-md border border-zinc-700/80 bg-[#070B10] p-0.5">
                  <button
                    type="button"
                    onClick={() => handleSwitchLayoutPreset('standard')}
                    className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold transition-colors whitespace-nowrap shrink-0 ${
                      layoutPreset === 'standard'
                        ? 'bg-cyan-500/25 text-cyan-200'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    MULTI-PARTISI
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSwitchLayoutPreset('merged')}
                    className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold transition-colors whitespace-nowrap shrink-0 ${
                      layoutPreset === 'merged'
                        ? 'bg-cyan-500/25 text-cyan-200'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    MERGED 0x0
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleAddCustomSlot}
                  className="inline-flex min-h-7 items-center gap-1 rounded border border-zinc-700 bg-[#141B26] px-2 font-mono text-[10px] font-bold text-zinc-200 transition-colors hover:border-cyan-500/70 hover:text-cyan-300 whitespace-nowrap shrink-0"
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                  <span>BARIS</span>
                </button>
              </div>
            </div>

            {/* Table Column Header */}
            <div className="grid grid-cols-[24px_96px_minmax(0,1fr)_auto] items-center gap-2 border-b border-zinc-800/80 bg-[#0A0F17] px-3.5 py-1.5 font-mono text-[10px] font-bold text-zinc-500">
              <span className="sr-only">Aktif</span>
              <span>OFFSET</span>
              <span>IMAGE (.BIN) &amp; CHECKSUM</span>
              <span className="text-right">LOAD</span>
            </div>

            {/* Partition Rows */}
            <div className="divide-y divide-zinc-800/70">
              {slots.map((slot) => {
                const offsetValid = parseHexOffset(slot.offset) !== null;
                return (
                  <div
                    key={slot.id}
                    className={`grid grid-cols-[24px_96px_minmax(0,1fr)_auto] items-center gap-2 px-3.5 py-2 transition-colors ${
                      slot.enabled ? 'bg-transparent' : 'bg-[#090D13] opacity-55'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={slot.enabled}
                      aria-label={`Aktifkan ${slot.label}`}
                      onChange={(e) =>
                        setSlots((prev) =>
                          prev.map((item) =>
                            item.id === slot.id ? { ...item, enabled: e.target.checked } : item
                          )
                        )
                      }
                      className="h-3.5 w-3.5 rounded border-zinc-600 bg-zinc-900 accent-cyan-500"
                    />

                    <input
                      type="text"
                      value={slot.offset}
                      aria-label={`Offset hex ${slot.label}`}
                      onChange={(e) =>
                        setSlots((prev) =>
                          prev.map((item) =>
                            item.id === slot.id ? { ...item, offset: e.target.value } : item
                          )
                        )
                      }
                      spellCheck={false}
                      className={`min-h-8 w-full rounded border px-2 py-1 font-mono text-xs font-semibold tabular-nums outline-none transition-colors ${
                        offsetValid
                          ? 'border-zinc-700/90 bg-[#0D131D] text-amber-300 focus:border-cyan-500'
                          : 'border-rose-500 bg-rose-950/40 text-rose-300'
                      }`}
                    />

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`truncate font-mono text-xs font-semibold ${
                            slot.fileName ? 'text-emerald-300' : 'text-zinc-300'
                          }`}
                        >
                          {slot.fileName ? slot.fileName : slot.label}
                        </span>
                        {slot.fileName && (
                          <span className="hidden font-mono text-[10px] text-zinc-500 sm:inline whitespace-nowrap">
                            · {slot.label}
                          </span>
                        )}
                      </div>
                      <p className="truncate font-mono text-[10px] tabular-nums text-zinc-500">
                        {slot.fileName && slot.md5
                          ? `${formatBytes(slot.fileSize)} · MD5 ${slot.md5.slice(0, 12)} · SHA ${slot.sha256}`
                          : 'Slot kosong — pilih .bin atau drag file ke sini'}
                      </p>
                    </div>

                    <div className="flex items-center gap-1">
                      <label className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded border border-zinc-700 bg-[#141B26] px-2.5 py-1 font-mono text-[10px] font-bold text-zinc-200 transition-colors hover:border-cyan-400 hover:text-cyan-300 whitespace-nowrap shrink-0">
                        <FolderOpen className="h-3 w-3" aria-hidden="true" />
                        <span>{slot.fileName ? 'GANTI' : 'MUAT'}</span>
                        <input
                          type="file"
                          accept=".bin"
                          onChange={(e) => handleSlotFileChange(slot.id, e)}
                          className="sr-only"
                        />
                      </label>

                      {(slot.fileName ||
                        !['bootloader', 'partitions', 'boot_app0', 'firmware', 'merged'].includes(
                          slot.id
                        )) && (
                        <button
                          type="button"
                          onClick={() => handleClearOrRemoveSlot(slot.id)}
                          aria-label={`Hapus ${slot.label}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded border border-zinc-700 bg-[#111720] text-zinc-400 transition-colors hover:border-rose-500/70 hover:text-rose-400"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Bottom Partition Bay Telemetry Line */}
            <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/80 bg-[#0A0F17] px-3.5 py-1.5 font-mono text-[10px] text-zinc-400">
              <span>
                QUEUE:{' '}
                <strong className="tabular-nums text-cyan-300">{activeReadySlots.length}</strong>{' '}
                FILE · TOTAL{' '}
                <strong className="tabular-nums text-zinc-100">
                  {formatBytes(totalSelectedBytes)}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => setShowSpiSettings((prev) => !prev)}
                className="text-amber-300/90 hover:text-amber-200"
              >
                SPI: {flashMode.toUpperCase()} · {flashFreq} · {flashSize}
                {compress ? ' · -z' : ''}
              </button>
            </div>
          </div>

          {/* 3. BOTTOM TACTILE EXECUTION & 28-SEGMENT LED PROGRESS DECK */}
          <div className="rounded-xl border border-zinc-700/80 bg-[#10151E] p-3">
            {/* Status & Transfer Speed Readout */}
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
              <span
                className={
                  statusBanner.tone === 'error'
                    ? 'font-semibold text-rose-400'
                    : statusBanner.tone === 'success'
                      ? 'font-semibold text-emerald-400'
                      : statusBanner.tone === 'info'
                        ? 'font-semibold text-cyan-300'
                        : 'text-zinc-300'
                }
              >
                {statusBanner.text}
              </span>
              <span className="font-bold tabular-nums text-cyan-300">
                {progress.percent}%
                {progress.speedKBps > 0 ? ` · ${progress.speedKBps.toFixed(1)} KB/s` : ''}
              </span>
            </div>

            {/* 28-Segment Digital OLED Progress Bar */}
            <div
              className="mt-2 grid grid-cols-[repeat(28,minmax(0,1fr))] gap-0.5 rounded border border-zinc-800 bg-[#06090E] p-1"
              aria-hidden="true"
            >
              {Array.from({ length: totalProgressSegments }).map((_, idx) => {
                const lit = idx < litProgressSegments;
                const segColor =
                  progress.phase === 'error'
                    ? 'bg-rose-500'
                    : progress.phase === 'done'
                      ? 'bg-emerald-400'
                      : idx >= 22
                        ? 'bg-emerald-400'
                        : 'bg-cyan-400';
                return (
                  <span
                    key={idx}
                    className={`h-2.5 rounded-[2px] transition-colors ${
                      lit ? segColor : 'bg-zinc-800/80'
                    }`}
                  />
                );
              })}
            </div>

            <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] tabular-nums text-zinc-400">
              <span className="truncate">
                {progress.fileLabel || (connected ? 'SIAP MEMPROGRAM FLASH' : 'MENUNGGU KONEKSI USB')}
              </span>
              <span className="shrink-0">
                {progress.totalBytes > 0
                  ? `${formatBytes(progress.writtenBytes)} / ${formatBytes(progress.totalBytes)}`
                  : '0 B / 0 B'}
              </span>
            </div>

            {/* Tactile Hardware Execution Buttons */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleProgramFlash}
                  disabled={
                    !connected ||
                    busyAction !== 'none' ||
                    activeReadySlots.length === 0 ||
                    hasInvalidOffset
                  }
                  className="inline-flex min-h-10 items-center gap-2 rounded-lg border-2 border-cyan-400/80 bg-cyan-500/20 px-5 py-1.5 font-mono text-xs font-bold tracking-wide text-cyan-100 shadow-inner transition-colors hover:bg-cyan-500/30 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
                >
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{busyAction === 'flash' ? 'WRITING FLASH...' : 'PROGRAM / FLASH'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleEraseFlash}
                  disabled={!connected || busyAction !== 'none'}
                  className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg border px-3.5 py-1.5 font-mono text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0 ${
                    confirmErase
                      ? 'border-rose-400 bg-rose-600 text-white hover:bg-rose-700'
                      : 'border-zinc-700 bg-[#171E29] text-zinc-200 hover:border-rose-500/70 hover:text-rose-300'
                  }`}
                >
                  <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {busyAction === 'erase'
                      ? 'ERASING...'
                      : confirmErase
                        ? 'KONFIRMASI ERASE'
                        : 'ERASE FLASH'}
                  </span>
                </button>

                {confirmErase && (
                  <button
                    type="button"
                    onClick={() => setConfirmErase(false)}
                    className="inline-flex min-h-10 items-center rounded-lg px-2 font-mono text-[11px] text-zinc-400 hover:text-zinc-100"
                  >
                    BATAL
                  </button>
                )}
              </div>

              {connected && (
                <button
                  type="button"
                  onClick={async () => {
                    if (!loaderRef.current || !transportRef.current) return;
                    setBusyAction('info');
                    try {
                      await refreshChipMetadata(loaderRef.current, transportRef.current);
                    } finally {
                      setBusyAction('none');
                    }
                  }}
                  disabled={busyAction !== 'none'}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#171E29] px-3 py-1.5 font-mono text-[11px] font-bold text-zinc-200 transition-colors hover:border-cyan-500/70 hover:text-cyan-300 disabled:opacity-45 whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>READ CHIP</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT HARDWARE DECK (5 cols): 4-Cell OLED Spec Strip + Locked-Height Recessed Terminal */}
        <div className="flex min-h-0 min-w-0 flex-col gap-3 lg:col-span-5">
          {/* 1. 4-CELL OLED HARDWARE TELEMETRY STRIP */}
          <div className="grid shrink-0 grid-cols-2 gap-2 rounded-xl border-2 border-zinc-800 bg-[#060A0F] p-2.5 font-mono">
            <div className="rounded-lg border border-zinc-800/90 bg-[#0B1018] px-2.5 py-2">
              <span className="block text-[9.5px] font-bold tracking-wider text-zinc-500">
                CHIP / TARGET
              </span>
              <span className="mt-0.5 block truncate text-xs font-bold text-cyan-300">
                {chipInfo?.description ?? currentPreset.label}
              </span>
            </div>
            <div className="rounded-lg border border-zinc-800/90 bg-[#0B1018] px-2.5 py-2">
              <span className="block text-[9.5px] font-bold tracking-wider text-zinc-500">
                MAC ADDRESS
              </span>
              <span className="mt-0.5 block truncate text-xs font-bold tabular-nums text-zinc-100">
                {chipInfo?.mac ?? '—'}
              </span>
            </div>
            <div className="rounded-lg border border-zinc-800/90 bg-[#0B1018] px-2.5 py-2">
              <span className="block text-[9.5px] font-bold tracking-wider text-zinc-500">
                FLASH / JEDEC ID
              </span>
              <span className="mt-0.5 block truncate text-xs font-bold tabular-nums text-emerald-300">
                {chipInfo ? `${chipInfo.flashSize} (${chipInfo.flashIdHex})` : '—'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowSpiSettings((prev) => !prev)}
              className="rounded-lg border border-zinc-800/90 bg-[#0B1018] px-2.5 py-2 text-left transition-colors hover:border-amber-500/60"
            >
              <span className="block text-[9.5px] font-bold tracking-wider text-zinc-500">
                SPI CONFIG ⚙
              </span>
              <span className="mt-0.5 block truncate text-xs font-bold text-amber-300">
                {flashMode.toUpperCase()} · {flashFreq} · {flashSize}
              </span>
            </button>
          </div>

          {/* 2. RECESSED HARDWARE TERMINAL / MONITOR / CLI BEZEL (FIXED SCROLLABLE HEIGHT) */}
          <div className="flex h-[420px] min-h-0 flex-col overflow-hidden rounded-xl border-2 border-zinc-800 bg-[#05080D] lg:h-auto lg:min-h-[380px] lg:flex-1">
            {/* Bezel Mode Switcher Header */}
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-zinc-800 bg-[#0D131C] px-2.5 py-2">
              <div className="flex items-center gap-1 rounded-md border border-zinc-700/80 bg-[#070B10] p-0.5">
                <button
                  type="button"
                  onClick={() => setActiveTab('console')}
                  className={`inline-flex items-center gap-1 rounded px-2 py-1 font-mono text-[10px] font-bold transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === 'console'
                      ? 'bg-cyan-500/25 text-cyan-200'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Terminal className="h-3 w-3" aria-hidden="true" />
                  <span>CONSOLE</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('monitor')}
                  className={`inline-flex items-center gap-1 rounded px-2 py-1 font-mono text-[10px] font-bold transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === 'monitor'
                      ? 'bg-emerald-500/25 text-emerald-200'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <span>UART MON</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('cli')}
                  className={`inline-flex items-center gap-1 rounded px-2 py-1 font-mono text-[10px] font-bold transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === 'cli'
                      ? 'bg-amber-500/25 text-amber-200'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <FileCode2 className="h-3 w-3" aria-hidden="true" />
                  <span>CLI</span>
                </button>
              </div>

              {activeTab === 'console' && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => copyText('console-log', consoleLines.join('\n'))}
                    className="inline-flex h-7 items-center gap-1 rounded border border-zinc-700/80 bg-[#141B26] px-2 font-mono text-[10px] font-semibold text-zinc-300 hover:text-white"
                  >
                    {copiedKey === 'console-log' ? (
                      <Check className="h-3 w-3 text-emerald-400" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    <span>{copiedKey === 'console-log' ? 'OK' : 'COPY'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConsoleLines([])}
                    className="inline-flex h-7 items-center gap-1 rounded border border-zinc-700/80 bg-[#141B26] px-2 font-mono text-[10px] font-semibold text-zinc-300 hover:text-white"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>CLR</span>
                  </button>
                </div>
              )}

              {activeTab === 'monitor' && (
                <div className="flex items-center gap-1.5">
                  <select
                    value={monitorBaud}
                    onChange={(e) => setMonitorBaud(Number(e.target.value))}
                    disabled={monitorRunning}
                    className="h-7 rounded border border-zinc-700 bg-[#080C12] px-1.5 font-mono text-[10px] tabular-nums text-emerald-300"
                  >
                    {MONITOR_BAUDS.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                  {monitorRunning ? (
                    <>
                      <button
                        type="button"
                        onClick={handleMonitorResetBoard}
                        className="inline-flex h-7 items-center gap-1 rounded border border-zinc-700 bg-[#141B26] px-2 font-mono text-[10px] font-bold text-zinc-200 hover:border-cyan-500"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>RST</span>
                      </button>
                      <button
                        type="button"
                        onClick={stopMonitor}
                        className="inline-flex h-7 items-center gap-1 rounded bg-rose-600 px-2 font-mono text-[10px] font-bold text-white hover:bg-rose-700"
                      >
                        <Square className="h-3 w-3" />
                        <span>STOP</span>
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={handleStartMonitor}
                      disabled={!webSerialSupported}
                      className="inline-flex h-7 items-center gap-1 rounded border border-emerald-400/70 bg-emerald-500/20 px-2.5 font-mono text-[10px] font-bold text-emerald-200 hover:bg-emerald-500/30 disabled:opacity-40"
                    >
                      <Play className="h-3 w-3" />
                      <span>MULAI</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Locked-Height Inner Viewport so Log Lines Scroll Inside Without Expanding the Page */}
            <div className="relative min-h-0 flex-1">
              {/* TAB 1: FLASH CONSOLE */}
              {activeTab === 'console' && (
                <div
                  ref={consoleBoxRef}
                  className="h-full overflow-y-auto p-3.5 font-mono text-[11.5px] leading-relaxed text-zinc-200 lg:absolute lg:inset-0"
                >
                  {consoleLines.length === 0 ? (
                    <p className="text-zinc-500">Console kosong.</p>
                  ) : (
                    consoleLines.map((line, idx) => {
                      const tone =
                        line.includes('[ERROR]') || line.toLowerCase().includes('error')
                          ? 'text-rose-400'
                          : line.includes('Hash of data verified') ||
                              line.includes('berhasil') ||
                              line.includes('Stub aktif')
                            ? 'text-emerald-400'
                            : line.startsWith('Writing at') || line.startsWith('Compressed')
                              ? 'text-cyan-300'
                              : 'text-zinc-300';
                      return (
                        <div key={idx} className={`break-words whitespace-pre-wrap ${tone}`}>
                          {line}
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {/* TAB 2: UART SERIAL MONITOR */}
              {activeTab === 'monitor' && (
                <div className="flex h-full flex-col lg:absolute lg:inset-0">
                  <div className="flex shrink-0 items-center justify-between border-b border-zinc-800/80 bg-[#0A0F17] px-3 py-1.5 font-mono text-[10px] text-zinc-400">
                    <div className="flex items-center gap-3">
                      <label className="inline-flex cursor-pointer items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={monitorTimestamps}
                          onChange={(e) => setMonitorTimestamps(e.target.checked)}
                          className="h-3.5 w-3.5 rounded border-zinc-700 bg-zinc-900 accent-emerald-500"
                        />
                        <span>TIME</span>
                      </label>
                      <label className="inline-flex cursor-pointer items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={monitorAutoScroll}
                          onChange={(e) => setMonitorAutoScroll(e.target.checked)}
                          className="h-3.5 w-3.5 rounded border-zinc-700 bg-zinc-900 accent-emerald-500"
                        />
                        <span>SCROLL</span>
                      </label>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMonitorLines([])}
                      className="text-zinc-400 hover:text-zinc-100"
                    >
                      CLEAR
                    </button>
                  </div>

                  <div
                    ref={monitorBoxRef}
                    className="min-h-0 flex-1 overflow-y-auto p-3.5 font-mono text-[11.5px] leading-relaxed text-emerald-300"
                  >
                    {monitorLines.map((line, idx) => (
                      <div key={idx} className="break-words whitespace-pre-wrap">
                        {line}
                      </div>
                    ))}
                  </div>

                  <form
                    onSubmit={handleSendMonitorTx}
                    className="flex shrink-0 items-center gap-1.5 border-t border-zinc-800 bg-[#0D131C] p-2"
                  >
                    <input
                      type="text"
                      value={monitorInput}
                      onChange={(e) => setMonitorInput(e.target.value)}
                      disabled={!monitorRunning}
                      placeholder={
                        monitorRunning ? 'Kirim perintah UART...' : 'Klik MULAI untuk buka UART'
                      }
                      className="min-h-8 flex-1 rounded border border-zinc-700 bg-[#06090E] px-2.5 font-mono text-xs text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-emerald-500 disabled:opacity-45"
                    />
                    <select
                      value={monitorLineEnding}
                      onChange={(e) =>
                        setMonitorLineEnding(e.target.value as 'crlf' | 'lf' | 'none')
                      }
                      className="min-h-8 rounded border border-zinc-700 bg-[#06090E] px-1.5 font-mono text-[10px] text-zinc-300"
                    >
                      <option value="crlf">CR+LF</option>
                      <option value="lf">LF</option>
                      <option value="none">NONE</option>
                    </select>
                    <button
                      type="submit"
                      disabled={!monitorRunning || !monitorInput}
                      className="inline-flex min-h-8 items-center gap-1 rounded border border-emerald-400/70 bg-emerald-500/20 px-2.5 font-mono text-[10px] font-bold text-emerald-200 hover:bg-emerald-500/30 disabled:opacity-40"
                    >
                      <Send className="h-3 w-3" aria-hidden="true" />
                      <span>TX</span>
                    </button>
                  </form>
                </div>
              )}

              {/* TAB 3: ESPTOOL.PY CLI & BOOTLOADER GUIDE */}
              {activeTab === 'cli' && (
                <div className="flex h-full flex-col justify-between gap-3 overflow-y-auto p-3.5 font-mono text-xs lg:absolute lg:inset-0">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-amber-300">
                        ESPTOOL.PY COMMAND
                      </span>
                      <button
                        type="button"
                        onClick={() => copyText('esptool-cli', esptoolCliCommand)}
                        className="inline-flex items-center gap-1 rounded border border-zinc-700 bg-[#141B26] px-2 py-0.5 text-[10px] font-bold text-cyan-300 hover:border-cyan-500"
                      >
                        {copiedKey === 'esptool-cli' ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-400" />
                            <span>TERSALIN</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            <span>SALIN</span>
                          </>
                        )}
                      </button>
                    </div>
                    <pre className="mt-2 overflow-x-auto rounded-lg border border-zinc-800 bg-[#090D14] p-3 text-[11px] leading-relaxed text-zinc-200">
                      <code>{esptoolCliCommand}</code>
                    </pre>
                  </div>

                  <div className="space-y-2 border-t border-zinc-800 pt-3">
                    <p className="text-[11px] font-bold text-zinc-200">OFFSET STANDAR ESP-IDF</p>
                    <div className="grid grid-cols-2 gap-2 text-[10.5px]">
                      <div className="rounded-lg border border-zinc-800 bg-[#0A0F17] p-2.5">
                        <span className="block font-bold text-cyan-300">ESP32 / S2</span>
                        <span className="mt-1 block leading-relaxed text-zinc-400">
                          0x1000 bootloader.bin
                          <br />
                          0x8000 partitions.bin
                          <br />
                          0x10000 firmware.bin
                        </span>
                      </div>
                      <div className="rounded-lg border border-zinc-800 bg-[#0A0F17] p-2.5">
                        <span className="block font-bold text-emerald-300">S3 / C3 / C6 / H2</span>
                        <span className="mt-1 block leading-relaxed text-zinc-400">
                          0x0 bootloader.bin
                          <br />
                          0x8000 partitions.bin
                          <br />
                          0x10000 firmware.bin
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-zinc-800 pt-3 font-sans text-xs leading-relaxed text-zinc-400">
                    <p className="font-mono text-[11px] font-bold text-zinc-200">
                      DOWNLOAD MODE MANUAL
                    </p>
                    <ol className="mt-1.5 list-decimal space-y-1 pl-4">
                      <li>
                        Tahan tombol <span className="font-mono text-zinc-200">BOOT</span> (IO0/IO9).
                      </li>
                      <li>
                        Tekan singkat tombol <span className="font-mono text-zinc-200">EN/RST</span>.
                      </li>
                      <li>
                        Lepas <span className="font-mono text-zinc-200">BOOT</span>, lalu klik{' '}
                        <span className="font-mono text-cyan-300">CONNECT USB</span>.
                      </li>
                    </ol>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
