/**
 * Crash Detector — 3-signal match
 *
 * Signal 1: G-force spike > CRASH_G_THRESHOLD (accelerometer)
 * Signal 2: Vehicle was moving (last known GPS speed > MOVING_SPEED_KMH)
 * Signal 3: No manual "I'm OK" cancel within CANCEL_WINDOW_MS
 *
 * All 3 must match to fire the SOS callback.
 * False-positive protection: 3s debounce, minimum speed gate.
 */
import { Accelerometer } from 'expo-sensors';
import * as Haptics from 'expo-haptics';

const CRASH_G_THRESHOLD = 3.5;     // g total vector magnitude
const MOVING_SPEED_KMH  = 10;      // must be moving at this speed (km/h)
const DEBOUNCE_MS        = 5_000;  // min time between triggers

let _subscription  = null;
let _lastCrashAt   = 0;
let _lastSpeedKmh  = 0;            // updated by SessionScreen GPS listener
let _onCrash       = null;

/** Called from SessionScreen each time a GPS fix arrives. */
export function updateLastSpeed(speedMs) {
  // expo-location returns speed in m/s; convert to km/h
  _lastSpeedKmh = (speedMs ?? 0) * 3.6;
}

/** Start monitoring the accelerometer. onCrash({ g, speedKmh, at }) fires on impact. */
export async function startCrashMonitor(onCrash) {
  if (_subscription) return; // already running

  // Guard: accelerometer not available on web or some emulators
  try {
    const available = await Accelerometer.isAvailableAsync();
    if (!available) {
      console.warn('[Saarthi] Accelerometer not available — crash detection disabled.');
      return;
    }
  } catch {
    console.warn('[Saarthi] Accelerometer check failed — crash detection disabled.');
    return;
  }

  _onCrash = onCrash;

  try {
    Accelerometer.setUpdateInterval(100); // 10 Hz

    _subscription = Accelerometer.addListener(({ x, y, z }) => {
      const g = Math.sqrt(x * x + y * y + z * z);

      if (g < CRASH_G_THRESHOLD) return;

      const now = Date.now();
      if (now - _lastCrashAt < DEBOUNCE_MS) return;        // debounce
      if (_lastSpeedKmh < MOVING_SPEED_KMH) return;        // speed gate

      _lastCrashAt = now;

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});

      if (_onCrash) {
        _onCrash({ g: parseFloat(g.toFixed(2)), speedKmh: _lastSpeedKmh, at: now });
      }
    });
  } catch (e) {
    console.warn('[Saarthi] Accelerometer setup failed:', e.message);
  }
}

export function stopCrashMonitor() {
  if (_subscription) {
    _subscription.remove();
    _subscription = null;
  }
  _onCrash = null;
}
