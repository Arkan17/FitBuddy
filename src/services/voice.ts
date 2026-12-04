import Speech from '@mhpdev/react-native-speech';

/** Spoken workout cues. Lowers music while speaking; a new cue cuts off the previous one. */

let configured = false;

export function say(text: string) {
  if (!configured) {
    Speech.configure({ ducking: true, language: 'en-IN' });
    configured = true;
  }
  Speech.stop()
    .then(() => Speech.speak(text))
    .catch(() => {});
}

export function stopSpeaking() {
  Speech.stop().catch(() => {});
}
