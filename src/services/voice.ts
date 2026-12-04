import * as Speech from 'expo-speech';

/** Spoken workout cues. A new cue cuts off the previous one. */

export function say(text: string) {
  Speech.stop()
    .then(() => Speech.speak(text, { language: 'en-IN' }))
    .catch(() => {});
}

export function stopSpeaking() {
  Speech.stop().catch(() => {});
}
