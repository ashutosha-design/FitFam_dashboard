/** Small choices kept on this device. Storage can be blocked, so failures are ignored. */
export const prefs = {
  get(key: string) {
    try {
      return localStorage.getItem('ff-' + key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string) {
    try {
      localStorage.setItem('ff-' + key, value);
    } catch {
      /* private browsing */
    }
  },
};
