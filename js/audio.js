// Sounds (generated with Web Audio, no files) and reading hints aloud.

const TUNES = {
  // [frequency Hz, start s, duration s]
  great: [[523, 0, .12], [659, .1, .12], [784, .2, .12], [1047, .3, .3]],
  good: [[523, 0, .12], [659, .12, .25]],
  nope: [[330, 0, .16], [262, .15, .28]],
  pop: [[700, 0, .05]],
  fanfare: [[523, 0, .14], [523, .15, .14], [784, .3, .2], [659, .5, .14], [784, .65, .14], [1047, .8, .5]],
};

let context;

/** Play a short tune. Must be triggered by a tap, as browsers require. */
export function playSound(name) {
  const AudioContext = window.AudioContext ?? window.webkitAudioContext;
  if (!AudioContext) return;
  try {
    context ??= new AudioContext();
    // 'suspended', or 'interrupted' on iOS after a call or an app switch
    if (context.state !== 'running') context.resume().catch(() => {});
    const now = context.currentTime;
    for (const [frequency, start, duration] of TUNES[name]) {
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = name === 'nope' ? 'sine' : 'triangle';
      osc.frequency.value = frequency;
      gain.gain.setValueAtTime(0, now + start);
      gain.gain.linearRampToValueAtTime(.22, now + start + .015);
      gain.gain.exponentialRampToValueAtTime(.001, now + start + duration);
      osc.connect(gain).connect(context.destination);
      osc.start(now + start);
      osc.stop(now + start + duration + .02);
    }
  } catch {
    // sound is a bonus; never let it break the game
  }
}

/** Read a German text aloud. */
export function say(text) {
  if (!('speechSynthesis' in window) || !text) return;
  try {
    speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'de-DE';
    utterance.rate = .95;
    speechSynthesis.speak(utterance);
  } catch {
    // no voice available
  }
}
