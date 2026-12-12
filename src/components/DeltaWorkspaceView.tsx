import { motion, useReducedMotion } from 'motion/react';
import { Esp32FlasherView } from './Esp32FlasherView';
import { HpAnalyzerView } from './HpAnalyzerView';
import { PosTechnicianView } from './PosTechnicianView';

export type DeltaToolId = 'pos' | 'analisa-hp' | 'flash-esp32';

interface DeltaWorkspaceViewProps {
  activeTool: DeltaToolId;
  onSelectTool: (tool: DeltaToolId) => void;
  onBackHome: () => void;
}

export function DeltaWorkspaceView({
  activeTool,
  onBackHome,
}: DeltaWorkspaceViewProps) {
  const prefersReduced = useReducedMotion();
  const isFullWorkbench = activeTool === 'analisa-hp' || activeTool === 'flash-esp32';

  return (
    <motion.section
      key={activeTool}
      initial={prefersReduced ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className={isFullWorkbench ? 'py-2.5 sm:py-3' : 'py-5 sm:py-7'}
    >
      <div
        className={`mx-auto px-4 sm:px-6 ${
          isFullWorkbench ? 'max-w-[1440px] lg:px-6' : 'max-w-7xl lg:px-8'
        }`}
      >
        {/* FULL PAGE: POS KASIR TEKNISI */}
        {activeTool === 'pos' && <PosTechnicianView onBackHome={onBackHome} />}

        {/* FULL PAGE: ANALISA HP (WAVEID / R-PHONE V3 WORKSTATION) */}
        {activeTool === 'analisa-hp' && <HpAnalyzerView onBackHome={onBackHome} />}

        {/* FULL PAGE: STANDARD ESP32 FLASH TOOL (esptool-js) */}
        {activeTool === 'flash-esp32' && <Esp32FlasherView onBackHome={onBackHome} />}
      </div>
    </motion.section>
  );
}
