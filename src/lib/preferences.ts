const SOUND_KEY = 'zunavo:notification-sound';

export function isSoundEnabled(): boolean {
  const v = localStorage.getItem(SOUND_KEY);
  return v === null ? true : v === 'true';
}

export function setSoundEnabled(enabled: boolean) {
  localStorage.setItem(SOUND_KEY, String(enabled));
}
