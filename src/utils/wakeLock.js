// Screen Wake Lock API manager
export class WakeLockManager {
  constructor() {
    this.wakeLock = null;
    this.isSupported = 'wakeLock' in navigator;
    this.handleVisibilityChange = this.handleVisibilityChange.bind(this);
  }

  async request() {
    if (!this.isSupported) {
      console.warn('Wake Lock API is not supported on this device/browser.');
      return false;
    }
    try {
      this.wakeLock = await navigator.wakeLock.request('screen');
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
      this.wakeLock.addEventListener('release', () => {
        // Released
      });
      return true;
    } catch (err) {
      console.warn('Wake Lock request failed:', err.message);
      return false;
    }
  }

  async handleVisibilityChange() {
    if (this.wakeLock !== null && document.visibilityState === 'visible') {
      await this.request();
    }
  }

  async release() {
    if (this.wakeLock) {
      try {
        await this.wakeLock.release();
      } catch (err) {
        console.error('Wake lock release error', err);
      }
      this.wakeLock = null;
    }
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
  }
}

