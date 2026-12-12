export type WaveMenuId =
  | 'beranda'
  | 'usb'
  | 'psu'
  | 'mbr'
  | 'volt'
  | 'diode'
  | 'ohm'
  | 'temp'
  | 'osc'
  | 'solder'
  | 'rffe'
  | 'uart'
  | 'speaker'
  | 'setting';

export interface RffeNodeResult {
  usid: string;
  alive: boolean;
  raw: string;
}

export interface PowerSamplePoint {
  t: number;
  v: number;
  a: number;
}

export interface SolderSamplePoint {
  t: number;
  temp: number;
  target: number;
  pwm: number;
}

export interface WaveTelemetryState {
  connected: boolean;
  portLabel: string;
  fwVersion: string;
  sensors: {
    ina3221: boolean | null;
    ads1115: boolean | null;
    pcf8574: boolean | null;
  };
  usb: {
    volt: number;
    curr: number;
    peakCurr: number;
    dp: number;
    dm: number;
    charge: string;
    mah: number;
    mwh: number;
    history: PowerSamplePoint[];
  };
  psu: {
    volt: number;
    curr: number;
    peakCurr: number;
    setVolt: number;
    psuOutput: boolean;
    mbrOutput: boolean;
    ocpEnabled: boolean;
    ocpTripped: boolean;
    ocpThreshold: number;
    pwmEnabled: boolean;
    pwmDur: number;
    dacOk: boolean;
    policy: 'ALWAYS_ON' | 'WITH_SWITCH';
    history: PowerSamplePoint[];
  };
  probe: {
    activeMode: 'VOLT' | 'DIODE' | 'OHM' | 'TEMP';
    volt: number;
    voltDisplay: string;
    voltStable: boolean;
    diodeVdrop: number;
    diodeDisplay: string;
    diodeState: 'DIODE' | 'SHORT' | 'OPEN';
    diodeOhm: number | null;
    ohmValue: number;
    ohmDisplay: string;
    ohmOpen: boolean;
    tempC: number;
    tempDisplay: string;
    tempValid: boolean;
    history: number[];
    minVal: number | null;
    maxVal: number | null;
  };
  osc: {
    running: boolean;
    sampleUs: number;
    scale: number;
    samples: number[];
    lastVolt: number;
  };
  solder: {
    enabled: boolean;
    state: string;
    tempC: number;
    setTempC: number;
    sleepTempC: number;
    standbySec: number;
    offMin: number;
    vinV: number;
    powerPct: number;
    tipName: string;
    tipPresent: boolean;
    standResting: boolean;
    boost: boolean;
    policyName: 'PAGE_ONLY' | 'AUTO_RUN';
    profileName: 'LOW' | 'MID' | 'HIGH';
    history: SolderSamplePoint[];
  };
  rffe: {
    scanning: boolean;
    results: RffeNodeResult[];
    lastScanAt: string | null;
  };
  uart: {
    enabled: boolean;
    baud: number;
    lines: string[];
  };
  settings: {
    soundProfile: string;
    soundVolume: number;
    dispMode: string;
    standbyMode: string;
    ledType: string;
    ledCount: number;
    ledBright: number;
    fanMode: string;
    fanActive: boolean;
    boxTempC: number | null;
    wifiSsid: string;
    ntpOk: boolean;
    timeStr: string;
  };
  rawLog: string[];
}

export function createInitialWaveState(): WaveTelemetryState {
  const rffeInitial: RffeNodeResult[] = Array.from({ length: 16 }, (_, idx) => ({
    usid: `0x${idx.toString(16).toUpperCase()}`,
    alive: false,
    raw: '0x00',
  }));

  return {
    connected: false,
    portLabel: 'Belum terhubung',
    fwVersion: '-',
    sensors: { ina3221: null, ads1115: null, pcf8574: null },
    usb: {
      volt: 0,
      curr: 0,
      peakCurr: 0,
      dp: 0,
      dm: 0,
      charge: 'SDP',
      mah: 0,
      mwh: 0,
      history: [],
    },
    psu: {
      volt: 0,
      curr: 0,
      peakCurr: 0,
      setVolt: 4.2,
      psuOutput: false,
      mbrOutput: false,
      ocpEnabled: true,
      ocpTripped: false,
      ocpThreshold: 3.0,
      pwmEnabled: false,
      pwmDur: 2000,
      dacOk: true,
      policy: 'ALWAYS_ON',
      history: [],
    },
    probe: {
      activeMode: 'VOLT',
      volt: 0,
      voltDisplay: '0.00 V',
      voltStable: false,
      diodeVdrop: 0,
      diodeDisplay: 'OL',
      diodeState: 'OPEN',
      diodeOhm: null,
      ohmValue: 0,
      ohmDisplay: 'OL',
      ohmOpen: true,
      tempC: 0,
      tempDisplay: 'OPEN',
      tempValid: false,
      history: [],
      minVal: null,
      maxVal: null,
    },
    osc: {
      running: false,
      sampleUs: 5000,
      scale: 1.0,
      samples: [],
      lastVolt: 0,
    },
    solder: {
      enabled: true,
      state: 'STANDBY',
      tempC: 25,
      setTempC: 300,
      sleepTempC: 100,
      standbySec: 15,
      offMin: 5,
      vinV: 0,
      powerPct: 0,
      tipName: 'C210',
      tipPresent: true,
      standResting: true,
      boost: false,
      policyName: 'PAGE_ONLY',
      profileName: 'LOW',
      history: [],
    },
    rffe: {
      scanning: false,
      results: rffeInitial,
      lastScanAt: null,
    },
    uart: {
      enabled: false,
      baud: 115200,
      lines: [],
    },
    settings: {
      soundProfile: 'BUZZER',
      soundVolume: 25,
      dispMode: 'AUTO',
      standbyMode: 'SCREEN_SAVER',
      ledType: 'WS2812B',
      ledCount: 1,
      ledBright: 100,
      fanMode: 'OFF',
      fanActive: false,
      boxTempC: null,
      wifiSsid: '',
      ntpOk: false,
      timeStr: '--:--:--',
    },
    rawLog: [],
  };
}

export function applyIncomingSerialLine(
  prev: WaveTelemetryState,
  rawLine: string
): WaveTelemetryState {
  const line = rawLine.trim();
  if (!line) return prev;

  // 1. Oscilloscope CSV line: OSC,<timestamp_us>,<volt>
  if (line.startsWith('OSC,')) {
    const parts = line.split(',');
    const v = Number(parts[2]);
    if (Number.isFinite(v)) {
      const nextSamples =
        prev.osc.samples.length >= 160
          ? [...prev.osc.samples.slice(-159), v]
          : [...prev.osc.samples, v];
      return {
        ...prev,
        osc: {
          ...prev.osc,
          running: true,
          lastVolt: v,
          samples: nextSamples,
        },
      };
    }
    return prev;
  }

  // 2. Firmware version reply: FW_VER:3.9.65.E
  if (line.startsWith('FW_VER:')) {
    return {
      ...prev,
      fwVersion: line.slice(7).trim(),
      rawLog: [...prev.rawLog.slice(-79), line],
    };
  }

  // 3. JSON payloads from WaveID / R-Phone V3 firmware
  if (!line.startsWith('{')) {
    return {
      ...prev,
      rawLog: [...prev.rawLog.slice(-79), line],
    };
  }

  let data: Record<string, unknown>;
  try {
    data = JSON.parse(line) as Record<string, unknown>;
  } catch {
    return {
      ...prev,
      rawLog: [...prev.rawLog.slice(-79), line],
    };
  }

  // UART2 log line
  if (typeof data.uart === 'string') {
    return {
      ...prev,
      uart: {
        ...prev.uart,
        enabled: true,
        lines: [...prev.uart.lines.slice(-199), data.uart],
      },
    };
  }

  // UART2 status
  if (typeof data.uart2_en === 'boolean') {
    return {
      ...prev,
      uart: {
        ...prev.uart,
        enabled: data.uart2_en,
        baud: Number(data.uart2_baud) || prev.uart.baud,
      },
    };
  }

  // USB telemetry
  if (data.mode === 'USB') {
    const volt = Number(data.volt) || 0;
    const curr = Number(data.curr) || 0;
    const nextHist = [...prev.usb.history.slice(-119), { t: Date.now(), v: volt, a: curr }];
    return {
      ...prev,
      usb: {
        volt,
        curr,
        peakCurr: Math.max(prev.usb.peakCurr, curr),
        dp: Number(data.dp) || 0,
        dm: Number(data.dm) || 0,
        charge: String(data.charge || 'SDP'),
        mah: Number(data.mah) || 0,
        mwh: Number(data.mwh) || 0,
        history: nextHist,
      },
    };
  }

  // PSU / MBR telemetry
  if (data.mode === 'PSU') {
    const volt = Number(data.volt) || 0;
    const curr = Number(data.curr) || 0;
    const nextHist = [...prev.psu.history.slice(-119), { t: Date.now(), v: volt, a: curr }];
    return {
      ...prev,
      psu: {
        ...prev.psu,
        volt,
        curr,
        peakCurr: Math.max(prev.psu.peakCurr, curr),
        setVolt:
          data.set_v !== undefined ? Number(data.set_v) : prev.psu.setVolt,
        psuOutput:
          typeof data.psu_output === 'boolean'
            ? data.psu_output
            : prev.psu.psuOutput,
        mbrOutput:
          typeof data.mbr_output === 'boolean'
            ? data.mbr_output
            : prev.psu.mbrOutput,
        ocpEnabled:
          typeof data.ocp_en === 'boolean' ? data.ocp_en : prev.psu.ocpEnabled,
        ocpTripped:
          typeof data.ocp === 'boolean' ? data.ocp : prev.psu.ocpTripped,
        ocpThreshold:
          data.ocp_thr !== undefined
            ? Number(data.ocp_thr)
            : prev.psu.ocpThreshold,
        pwmEnabled:
          typeof data.pwm_en === 'boolean' ? data.pwm_en : prev.psu.pwmEnabled,
        pwmDur:
          data.pwm_dur !== undefined ? Number(data.pwm_dur) : prev.psu.pwmDur,
        dacOk: typeof data.dac_ok === 'boolean' ? data.dac_ok : prev.psu.dacOk,
        history: nextHist,
      },
    };
  }

  // PSU setpoint confirmation
  if (data.psu === 'volt_set') {
    return {
      ...prev,
      psu: {
        ...prev.psu,
        setVolt: Number(data.volt) || prev.psu.setVolt,
        dacOk: typeof data.dac_ok === 'boolean' ? data.dac_ok : prev.psu.dacOk,
      },
    };
  }

  // OCP event
  if (data.ocp === 'trip') {
    return {
      ...prev,
      psu: {
        ...prev.psu,
        ocpTripped: true,
        psuOutput: false,
        curr: Number(data.curr) || prev.psu.curr,
      },
      rawLog: [...prev.rawLog.slice(-79), line],
    };
  }
  if (data.ocp === 'reset' || data.ocp === 'auto_reset') {
    return {
      ...prev,
      psu: {
        ...prev.psu,
        ocpTripped: false,
        psuOutput: Boolean(data.psu_output),
        mbrOutput: Boolean(data.mbr_output),
      },
      rawLog: [...prev.rawLog.slice(-79), line],
    };
  }

  // Sensor check
  if (data.type === 'sensor_status') {
    return {
      ...prev,
      sensors: {
        ina3221: Boolean(data.ina3221),
        ads1115: Boolean(data.ads1115),
        pcf8574: data.pcf8574 !== undefined ? Boolean(data.pcf8574) : prev.sensors.pcf8574,
      },
      rawLog: [...prev.rawLog.slice(-79), line],
    };
  }

  // Probe readings
  if (typeof data.probe === 'string') {
    const p = data.probe;
    if (p === 'VOLT') {
      const val = Number(data.volt) || 0;
      const modeChanged = prev.probe.activeMode !== 'VOLT';
      const minVal = modeChanged || prev.probe.minVal === null ? val : Math.min(prev.probe.minVal, val);
      const maxVal = modeChanged || prev.probe.maxVal === null ? val : Math.max(prev.probe.maxVal, val);
      return {
        ...prev,
        probe: {
          ...prev.probe,
          activeMode: 'VOLT',
          volt: val,
          voltDisplay: String(data.display || '0.00 V'),
          voltStable: Boolean(data.stable),
          history: modeChanged ? [val] : [...prev.probe.history.slice(-79), val],
          minVal,
          maxVal,
        },
      };
    }
    if (p === 'DIODE' || p === 'SHORT' || p === 'OPEN') {
      const isOhmPayload = data.resistance !== undefined;
      if (isOhmPayload) {
        const res = Number(data.resistance) || 0;
        const modeChanged = prev.probe.activeMode !== 'OHM';
        return {
          ...prev,
          probe: {
            ...prev.probe,
            activeMode: 'OHM',
            ohmValue: res,
            ohmDisplay: String(data.display || '0 mΩ'),
            ohmOpen: Boolean(data.open),
            history: modeChanged ? [res] : [...prev.probe.history.slice(-79), res],
            minVal: modeChanged || prev.probe.minVal === null ? res : Math.min(prev.probe.minVal, res),
            maxVal: modeChanged || prev.probe.maxVal === null ? res : Math.max(prev.probe.maxVal, res),
          },
        };
      }
      const vdrop = Number(data.vdrop) || 0;
      const modeChanged = prev.probe.activeMode !== 'DIODE';
      const validReading = p !== 'OPEN';
      return {
        ...prev,
        probe: {
          ...prev.probe,
          activeMode: 'DIODE',
          diodeState: p as 'DIODE' | 'SHORT' | 'OPEN',
          diodeVdrop: vdrop,
          diodeDisplay: String(data.display || (p === 'SHORT' ? '0mV' : 'OL')),
          diodeOhm: data.ohm !== undefined ? Number(data.ohm) : null,
          history: modeChanged ? [vdrop] : [...prev.probe.history.slice(-79), vdrop],
          minVal: !validReading
            ? modeChanged
              ? null
              : prev.probe.minVal
            : modeChanged || prev.probe.minVal === null
              ? vdrop
              : Math.min(prev.probe.minVal, vdrop),
          maxVal: !validReading
            ? modeChanged
              ? null
              : prev.probe.maxVal
            : modeChanged || prev.probe.maxVal === null
              ? vdrop
              : Math.max(prev.probe.maxVal, vdrop),
        },
      };
    }
    if (p === 'OHM') {
      const res = Number(data.resistance) || 0;
      const open = Boolean(data.open);
      const modeChanged = prev.probe.activeMode !== 'OHM';
      return {
        ...prev,
        probe: {
          ...prev.probe,
          activeMode: 'OHM',
          ohmValue: res,
          ohmDisplay: String(data.display || 'OL'),
          ohmOpen: open,
          history: modeChanged ? [res] : [...prev.probe.history.slice(-79), res],
          minVal: open
            ? modeChanged
              ? null
              : prev.probe.minVal
            : modeChanged || prev.probe.minVal === null
              ? res
              : Math.min(prev.probe.minVal, res),
          maxVal: open
            ? modeChanged
              ? null
              : prev.probe.maxVal
            : modeChanged || prev.probe.maxVal === null
              ? res
              : Math.max(prev.probe.maxVal, res),
        },
      };
    }
    if (p === 'TEMP') {
      const tc = Number(data.temp_c) || 0;
      const valid = Boolean(data.valid);
      const modeChanged = prev.probe.activeMode !== 'TEMP';
      return {
        ...prev,
        probe: {
          ...prev.probe,
          activeMode: 'TEMP',
          tempC: tc,
          tempDisplay: String(data.display || 'OPEN'),
          tempValid: valid,
          history: modeChanged ? [tc] : [...prev.probe.history.slice(-79), tc],
          minVal: !valid
            ? modeChanged
              ? null
              : prev.probe.minVal
            : modeChanged || prev.probe.minVal === null
              ? tc
              : Math.min(prev.probe.minVal, tc),
          maxVal: !valid
            ? modeChanged
              ? null
              : prev.probe.maxVal
            : modeChanged || prev.probe.maxVal === null
              ? tc
              : Math.max(prev.probe.maxVal, tc),
        },
      };
    }
  }

  // Solder C210 status
  if (data.solder === 'status') {
    const tempC = Number(data.temp_c) || 0;
    const setTempC = Number(data.set_temp_c) || prev.solder.setTempC;
    const powerPct = Number(data.power_pct) || 0;
    const nextHist = [
      ...prev.solder.history.slice(-119),
      { t: Date.now(), temp: tempC, target: setTempC, pwm: powerPct },
    ];
    return {
      ...prev,
      solder: {
        ...prev.solder,
        enabled:
          typeof data.enabled === 'boolean' ? data.enabled : prev.solder.enabled,
        state: String(data.state || prev.solder.state),
        tempC,
        setTempC,
        sleepTempC: Number(data.standby_temp_c) || prev.solder.sleepTempC,
        standbySec: Number(data.standby_sec) || prev.solder.standbySec,
        offMin: Number(data.off_min) || prev.solder.offMin,
        vinV: Number(data.vin_v) || 0,
        powerPct,
        tipName: String(data.tip_name || prev.solder.tipName),
        tipPresent:
          typeof data.tip_present === 'boolean'
            ? data.tip_present
            : prev.solder.tipPresent,
        standResting:
          typeof data.stand_resting === 'boolean'
            ? data.stand_resting
            : prev.solder.standResting,
        boost: Boolean(data.boost),
        policyName:
          data.policy_name === 'AUTO_RUN' ? 'AUTO_RUN' : 'PAGE_ONLY',
        history: nextHist,
      },
    };
  }

  // RFFE Scan All
  if (Array.isArray(data.rffe_scan_all)) {
    const parsed: RffeNodeResult[] = (
      data.rffe_scan_all as Array<Record<string, unknown>>
    ).map((entry) => ({
      usid: String(entry.usid || '0x0'),
      alive: Number(entry.alive) === 1,
      raw: String(entry.raw || '0x00'),
    }));
    return {
      ...prev,
      rffe: {
        scanning: false,
        results: parsed.length === 16 ? parsed : prev.rffe.results,
        lastScanAt: new Date().toISOString(),
      },
      rawLog: [...prev.rawLog.slice(-79), '[RFFE] Scan semua USID selesai.'],
    };
  }

  // RFFE single USID
  if (typeof data.usid === 'string' && data.alive !== undefined) {
    const targetUsid = data.usid.toUpperCase().replace('0X', '0x');
    return {
      ...prev,
      rffe: {
        scanning: false,
        lastScanAt: new Date().toISOString(),
        results: prev.rffe.results.map((item) =>
          item.usid.toLowerCase() === targetUsid.toLowerCase()
            ? {
                usid: item.usid,
                alive: Number(data.alive) === 1,
                raw: String(data.raw || '0x00'),
              }
            : item
        ),
      },
      rawLog: [...prev.rawLog.slice(-79), line],
    };
  }

  // OSC status
  if (data.osc === 'on' || data.osc === 'off') {
    return {
      ...prev,
      osc: {
        ...prev.osc,
        running: data.osc === 'on',
        sampleUs: Number(data.sample_us) || prev.osc.sampleUs,
        scale: Number(data.scale) || prev.osc.scale,
      },
    };
  }

  // Smart Fan status
  if (data.fan !== undefined && typeof data.mode === 'string') {
    return {
      ...prev,
      settings: {
        ...prev.settings,
        fanActive: Number(data.fan) === 1,
        fanMode: String(data.mode),
        boxTempC:
          data.box_temp_c !== null && data.box_temp_c !== undefined
            ? Number(data.box_temp_c)
            : null,
      },
      rawLog: [...prev.rawLog.slice(-79), line],
    };
  }

  // WiFi status
  if (typeof data.wifi_ssid === 'string') {
    return {
      ...prev,
      settings: {
        ...prev.settings,
        wifiSsid: data.wifi_ssid,
        ntpOk: Boolean(data.ntp_ok),
        timeStr: String(data.time || '--:--:--'),
      },
      rawLog: [...prev.rawLog.slice(-79), line],
    };
  }

  // GET_ALL_SETTINGS master sync
  if (typeof data.fw_ver === 'string') {
    const audio = (data.audio ?? {}) as Record<string, unknown>;
    const led = (data.led ?? {}) as Record<string, unknown>;
    const sld = (data.solder ?? {}) as Record<string, unknown>;
    const psu = (data.psu ?? {}) as Record<string, unknown>;
    return {
      ...prev,
      fwVersion: data.fw_ver,
      settings: {
        ...prev.settings,
        soundProfile: String(audio.profile_name || prev.settings.soundProfile),
        soundVolume: Number(audio.volume) || prev.settings.soundVolume,
        dispMode: String(data.disp_mode || prev.settings.dispMode),
        standbyMode: String(data.standby || prev.settings.standbyMode),
        ledType: String(led.type || prev.settings.ledType),
        ledCount: led.count !== undefined ? Number(led.count) : prev.settings.ledCount,
        ledBright: Number(led.bright) || prev.settings.ledBright,
      },
      solder: {
        ...prev.solder,
        enabled:
          typeof sld.enabled === 'boolean' ? sld.enabled : prev.solder.enabled,
        setTempC: Number(sld.set_temp) || prev.solder.setTempC,
        sleepTempC: Number(sld.sleep_temp) || prev.solder.sleepTempC,
        standbySec: Number(sld.standby_sec) || prev.solder.standbySec,
        offMin: Number(sld.off_min) || prev.solder.offMin,
        policyName: sld.policy === 'AUTO_RUN' ? 'AUTO_RUN' : 'PAGE_ONLY',
      },
      psu: {
        ...prev.psu,
        setVolt: psu.set_v !== undefined ? Number(psu.set_v) : prev.psu.setVolt,
        ocpThreshold:
          psu.ocp_thr !== undefined ? Number(psu.ocp_thr) : prev.psu.ocpThreshold,
        pwmDur: psu.pwm_dur !== undefined ? Number(psu.pwm_dur) : prev.psu.pwmDur,
      },
      rawLog: [...prev.rawLog.slice(-79), '[SYS] Sinkronisasi pengaturan selesai.'],
    };
  }

  return {
    ...prev,
    rawLog: [...prev.rawLog.slice(-79), line],
  };
}

export interface WebSerialPortLike {
  open: (options: { baudRate: number }) => Promise<void>;
  close: () => Promise<void>;
  getInfo?: () => { usbVendorId?: number; usbProductId?: number };
  readable?: ReadableStream<Uint8Array> | null;
  writable?: WritableStream<Uint8Array> | null;
}

export function isWebSerialSupported(): boolean {
  return typeof navigator !== 'undefined' && 'serial' in navigator;
}
