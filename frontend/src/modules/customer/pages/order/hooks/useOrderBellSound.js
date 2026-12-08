import { useEffect, useRef } from 'react';

export function useOrderBellSound(ringing) {
  const audio = useRef(null);

  useEffect(() => {
    if (!window.AudioContext) return;
    const enable = () => {
      try {
        audio.current ??= new AudioContext();
        if (audio.current.state === 'suspended') void audio.current.resume().catch(() => {});
      } catch { /* The bell indicator remains available. */ }
    };
    window.addEventListener('pointerdown', enable, { once: true });
    window.addEventListener('keydown', enable, { once: true });
    return () => {
      window.removeEventListener('pointerdown', enable);
      window.removeEventListener('keydown', enable);
      if (audio.current) void audio.current.close().catch(() => {});
      audio.current = null;
    };
  }, []);

  useEffect(() => {
    const context = audio.current;
    if (!ringing || context?.state !== 'running') return;
    [660, 880].forEach((frequency, index) => {
      const start = context.currentTime + index * .11;
      const tone = context.createOscillator();
      const gain = context.createGain();
      tone.frequency.value = frequency;
      gain.gain.setValueAtTime(.001, start);
      gain.gain.exponentialRampToValueAtTime(.075, start + .025);
      gain.gain.exponentialRampToValueAtTime(.001, start + .22);
      tone.connect(gain).connect(context.destination);
      tone.start(start);
      tone.stop(start + .23);
      tone.onended = () => { tone.disconnect(); gain.disconnect(); };
    });
  }, [ringing]);
}
