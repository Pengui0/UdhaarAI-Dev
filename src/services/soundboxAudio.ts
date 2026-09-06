// Soundbox audio synthesizer using Web Audio API and SpeechSynthesis

export class SoundboxAudioService {
  private static audioCtx: AudioContext | null = null;

  private static getAudioContext(): AudioContext {
    if (!this.audioCtx) {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      this.audioCtx = new AudioContextClass();
    }
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume();
    }
    return this.audioCtx;
  }

  /**
   * Plays the iconic dual-tone pleasant Soundbox electronic chime (Ding-Dong!)
   */
  static playChime(): Promise<void> {
    return new Promise((resolve) => {
      try {
        const ctx = this.getAudioContext();
        const now = ctx.currentTime;

        // First Tone (High Bell)
        const osc1 = ctx.createOscillator();
        const gain1 = ctx.createGain();
        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(880, now); // A5
        osc1.frequency.exponentialRampToValueAtTime(1046.5, now + 0.08); // C6

        gain1.gain.setValueAtTime(0.3, now);
        gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

        osc1.connect(gain1);
        gain1.connect(ctx.destination);
        osc1.start(now);
        osc1.stop(now + 0.35);

        // Second Tone (Higher Harmonic Bell)
        const osc2 = ctx.createOscillator();
        const gain2 = ctx.createGain();
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(1318.5, now + 0.12); // E6
        osc2.frequency.exponentialRampToValueAtTime(1567.98, now + 0.2); // G6

        gain2.gain.setValueAtTime(0.25, now + 0.12);
        gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.55);

        osc2.connect(gain2);
        gain2.connect(ctx.destination);
        osc2.start(now + 0.12);
        osc2.stop(now + 0.55);

        setTimeout(() => {
          resolve();
        }, 350);
      } catch (err) {
        console.warn('AudioContext not available or blocked:', err);
        resolve();
      }
    });
  }

  /**
   * Announces incoming QR transaction in the selected language with Soundbox voice
   */
  static async announcePayment(
    amount: number,
    languageCode: string = 'hi',
    brandName: string = 'UdhaarAI Soundbox'
  ) {
    // 1. Play signature hardware chime
    await this.playChime();

    // 2. Announce vernacular voice notification
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    window.speechSynthesis.cancel();

    let announcement = `${brandName} par ₹${amount} prapt hue`;
    let lang = 'hi-IN';

    if (languageCode === 'hi') {
      announcement = `UPI QR par ₹${amount} रुपये प्राप्त हुए`;
      lang = 'hi-IN';
    } else if (languageCode === 'ta') {
      announcement = `UPI மூலம் ₹${amount} ரூபாய் பெறப்பட்டது`;
      lang = 'ta-IN';
    } else if (languageCode === 'bn') {
      announcement = `UPI এ ₹${amount} টাকা সফলভাবে পাওয়া গেছে`;
      lang = 'bn-IN';
    } else if (languageCode === 'mr') {
      announcement = `UPI वर ₹${amount} रुपये प्राप्त झाले`;
      lang = 'mr-IN';
    } else {
      announcement = `Received payment of ₹${amount} on UPI QR`;
      lang = 'en-IN';
    }

    const utterance = new SpeechSynthesisUtterance(announcement);
    utterance.lang = lang;
    utterance.rate = 1.05;
    utterance.pitch = 1.05;

    const voices = window.speechSynthesis.getVoices();
    const voice = voices.find((v) => v.lang.startsWith(lang.slice(0, 2)));
    if (voice) {
      utterance.voice = voice;
    }

    window.speechSynthesis.speak(utterance);
  }
}
