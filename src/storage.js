/**
 * Drop-in localStorage adapter that mimics the window.storage API used in the
 * original Claude artifact environment.
 *
 * - "shared" keys are stored under a common prefix so any browser tab / team
 *   member on the same device sees the same data.
 * - BroadcastChannel notifies other open tabs when shared data changes.
 * - To enable true multi-device sync, swap this file for a Firebase / Supabase
 *   adapter while keeping the same get/set interface.
 */

const SHARED_PREFIX = "worship-shared::";
const LOCAL_PREFIX = "worship-local::";

let channel = null;
try {
  channel = new BroadcastChannel("worship-tags-sync");
} catch {
  // BroadcastChannel not available (Safari < 15.4)
}

export const storage = {
  /**
   * @param {string} key
   * @param {boolean} shared  true = team-wide (shared localStorage key)
   * @returns {Promise<{value: string|null}>}
   */
  get(key, shared) {
    const prefix = shared ? SHARED_PREFIX : LOCAL_PREFIX;
    const raw = localStorage.getItem(prefix + key);
    return Promise.resolve({ value: raw });
  },

  /**
   * @param {string} key
   * @param {string} value
   * @param {boolean} shared
   * @returns {Promise<void>}
   */
  set(key, value, shared) {
    const prefix = shared ? SHARED_PREFIX : LOCAL_PREFIX;
    localStorage.setItem(prefix + key, value);
    if (shared && channel) {
      channel.postMessage({ key, value });
    }
    return Promise.resolve();
  },

  /** Subscribe to changes made by other tabs (shared keys only). */
  onRemoteChange(callback) {
    if (!channel) return () => {};
    const handler = (evt) => callback(evt.data.key, evt.data.value);
    channel.addEventListener("message", handler);
    return () => channel.removeEventListener("message", handler);
  },
};
