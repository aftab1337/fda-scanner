import { useEffect, useRef, useState, useCallback } from 'react';
import { Html5Qrcode, Html5QrcodeScannerState } from 'html5-qrcode';
import { Camera, CameraOff, RotateCcw, X, CheckCircle2, Zap } from 'lucide-react';

interface Props {
  onDetected: (upc: string) => void;
  onClose: () => void;
  initialCamera?: 'environment' | 'user';
}

export function Scanner({ onDetected, onClose, initialCamera = 'environment' }: Props) {
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const [camera, setCamera] = useState<'environment' | 'user'>(initialCamera);
  const [flashOn, setFlashOn] = useState(false);
  const [lastScan, setLastScan] = useState<string | null>(null);
  const [scanSuccess, setScanSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState(false);

  const stopScanner = useCallback(async () => {
    if (scannerRef.current) {
      try {
        const state = scannerRef.current.getState();
        if (state === Html5QrcodeScannerState.SCANNING || state === Html5QrcodeScannerState.PAUSED) {
          await scannerRef.current.stop();
        }
      } catch {}
    }
    setActive(false);
  }, []);

  const startScanner = useCallback(async (cam: 'environment' | 'user') => {
    setError(null);
    await stopScanner();

    const scanner = new Html5Qrcode('scanner-region');
    scannerRef.current = scanner;

    try {
      await scanner.start(
        { facingMode: cam },
        { fps: 12, qrbox: { width: 280, height: 160 }, aspectRatio: 1.5 },
        async (decoded) => {
          // Debounce — ignore same UPC within 3s
          if (decoded === lastScan) return;
          setLastScan(decoded);

          // Play success sound
          try {
            const ctx = new AudioContext();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.frequency.setValueAtTime(880, ctx.currentTime);
            gain.gain.setValueAtTime(0.3, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);
            osc.start(ctx.currentTime);
            osc.stop(ctx.currentTime + 0.15);
          } catch {}

          setScanSuccess(true);
          setTimeout(() => setScanSuccess(false), 800);
          onDetected(decoded);
        },
        () => {} // ignore errors (normal when no code in frame)
      );
      setActive(true);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Camera access denied or unavailable');
    }
  }, [lastScan, onDetected, stopScanner]);

  useEffect(() => {
    startScanner(camera);
    return () => { stopScanner(); };
  }, [camera, startScanner, stopScanner]);

  const toggleCamera = () => setCamera(c => c === 'environment' ? 'user' : 'environment');

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black">
      {/* Header */}
      <div className="relative z-10 flex items-center justify-between px-4 py-3 glass">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--color-accent)]/20">
            <Zap className="h-4 w-4 text-[var(--color-accent)]" aria-hidden="true" />
          </div>
          <span className="text-sm font-semibold text-white">Barcode Scanner</span>
        </div>
        <button
          onClick={onClose}
          aria-label="Close scanner"
          className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 transition-colors"
        >
          <X className="h-5 w-5 text-white" aria-hidden="true" />
        </button>
      </div>

      {/* Scanner region */}
      <div className="relative flex-1 overflow-hidden">
        <div id="scanner-region" className="h-full w-full" />

        {/* Viewfinder overlay */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          {/* Corner brackets */}
          <div className="relative w-[280px] h-[160px]">
            <span className="absolute -top-0.5 -left-0.5 w-8 h-8 border-t-2 border-l-2 border-[var(--color-accent)] rounded-tl-lg" />
            <span className="absolute -top-0.5 -right-0.5 w-8 h-8 border-t-2 border-r-2 border-[var(--color-accent)] rounded-tr-lg" />
            <span className="absolute -bottom-0.5 -left-0.5 w-8 h-8 border-b-2 border-l-2 border-[var(--color-accent)] rounded-bl-lg" />
            <span className="absolute -bottom-0.5 -right-0.5 w-8 h-8 border-b-2 border-r-2 border-[var(--color-accent)] rounded-br-lg" />

            {/* Scan line animation */}
            {!scanSuccess && active && (
              <div
                className="absolute left-0 right-0 h-0.5 bg-gradient-to-r from-transparent via-[var(--color-accent)] to-transparent"
                style={{
                  animation: 'scanLine 2s ease-in-out infinite',
                  top: '50%',
                }}
              />
            )}

            {/* Success flash */}
            {scanSuccess && (
              <div className="absolute inset-0 rounded-xl bg-[var(--color-accent)]/20 animate-pulse" />
            )}
          </div>
        </div>

        {/* Bottom gradient */}
        <div className="absolute bottom-0 left-0 right-0 h-32 bg-gradient-to-t from-black/80 to-transparent" />

        {/* Status text */}
        <div className="absolute bottom-6 left-0 right-0 flex flex-col items-center gap-2">
          {lastScan && (
            <p className="text-xs font-mono text-[var(--color-accent)] bg-black/60 px-3 py-1 rounded-full animate-fade-in">
              {lastScan}
            </p>
          )}
          {!active && !error && (
            <p className="text-sm text-white/70 animate-pulse">Starting camera…</p>
          )}
        </div>

        {/* Error state */}
        {error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/90 p-6">
            <CameraOff className="h-12 w-12 text-white/40" aria-hidden="true" />
            <p className="text-center text-sm text-white/70">{error}</p>
            <button
              onClick={() => startScanner(camera)}
              className="rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-semibold text-black hover:bg-[var(--color-accent-muted)] transition-colors"
            >
              Retry
            </button>
          </div>
        )}
      </div>

      {/* Controls bar */}
      <div className="relative z-10 flex items-center justify-center gap-8 py-6 glass">
        <button
          onClick={toggleCamera}
          aria-label="Switch camera"
          className="flex flex-col items-center gap-1 text-white/70 hover:text-white transition-colors"
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white/10">
            {active ? <RotateCcw className="h-5 w-5" aria-hidden="true" /> : <Camera className="h-5 w-5" aria-hidden="true" />}
          </div>
          <span className="text-xs">Flip</span>
        </button>

        <button
          onClick={() => onDetected('00027000612323')}
          aria-label="Demo scan"
          className="flex flex-col items-center gap-1 text-white/70 hover:text-white transition-colors"
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white/10">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <span className="text-xs">Demo</span>
        </button>
      </div>

      <style>{`
        @keyframes scanLine {
          0%   { transform: translateY(-64px); opacity: 0.3; }
          50%  { transform: translateY(64px);  opacity: 1;   }
          100% { transform: translateY(-64px); opacity: 0.3; }
        }
      `}</style>
    </div>
  );
}