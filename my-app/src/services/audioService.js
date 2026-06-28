import {
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  RecordingPresets,
  AudioModule,
} from 'expo-audio';

// ─── Audio Service ────────────────────────────────────────────────────────────
// Thin wrapper around expo-audio (SDK 54+ API).
// Handles permissions, recording lifecycle,
// and surfaces clean errors instead of raw expo exceptions.

let _recordingInstance = null;
let _recordingStartTime = null;

/**
 * Start recording. Returns a timestamp (epoch ms) for latency measurement.
 */
export async function startRecording() {
  // Clean up any stale instance
  if (_recordingInstance) {
    try { await _recordingInstance.stop(); } catch (_) {}
    _recordingInstance = null;
  }

  // Request mic permission (no-ops if already granted)
  const { granted, status } = await requestRecordingPermissionsAsync();
  if (!granted) {
    throw new Error('Microphone permission denied. Please enable it in Settings.');
  }

  // Configure audio mode for recording
  await setAudioModeAsync({
    allowsRecording:          true,
    playsInSilentMode:        true,
    shouldRouteThroughEarpiece: false,
  });

  // Create recorder with HIGH_QUALITY preset and prepare it
  const recorder = new AudioModule.AudioRecorder(RecordingPresets.HIGH_QUALITY);
  await recorder.prepareToRecordAsync();
  recorder.record();

  _recordingInstance = recorder;
  _recordingStartTime = Date.now();
  console.log('[Saarthi] Recording started');
  return _recordingStartTime;
}

/**
 * Stop recording. Returns { uri, latencyMs }.
 * If no active recording, returns a safe fallback instead of throwing.
 */
export async function stopRecording(questionEndTimestamp) {
  if (!_recordingInstance) {
    console.warn('[Saarthi] No active recording — returning fallback');
    return { uri: null, latencyMs: Date.now() - (questionEndTimestamp || Date.now()) };
  }

  const latencyMs = Date.now() - (questionEndTimestamp || _recordingStartTime || Date.now());

  let uri = null;
  try {
    await _recordingInstance.stop();
    // In expo-audio SDK 54+, the URI is on the recorder instance, not returned by stop()
    uri = _recordingInstance.uri;
  } catch (e) {
    console.warn('[Saarthi] stop failed:', e.message);
  }

  console.log('[Saarthi] Recording stopped, URI:', uri);
  _recordingInstance = null;
  _recordingStartTime = null;

  return { uri, latencyMs };
}

/** Cancel and discard any in-progress recording. */
export async function cancelRecording() {
  if (_recordingInstance) {
    try { await _recordingInstance.stop(); } catch (_) {}
    _recordingInstance = null;
    _recordingStartTime = null;
  }
}
