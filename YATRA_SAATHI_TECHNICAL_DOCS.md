# YatraSaathi (Saarthi AI) — Technical & Architectural Documentation

YatraSaathi is a mobile-first safety platform designed to protect commercial transport drivers and everyday commuters on Indian highways. By combining active voice-based fatigue detection with automated crash sensing and decentralized bystander assistance, it forms a cohesive safety shield.

This document provides a highly detailed architectural overview of the system, prioritizing the **SOS & Emergency Pipeline** as the central pillar of the application.

---

## 🚨 The Emergency & SOS Pipeline Architecture

The YatraSaathi system centers on an intelligent, fault-tolerant emergency pipeline. In critical situations, every second counts. The system utilizes multiple sensor arrays, local databases, external APIs, and telecom integrations to guarantee help is dispatched even if the driver is rendered unconscious.

```mermaid
graph TD
    %% Trigger Inputs
    subgraph Triggers [SOS Initiation Gates]
        A[Sensor: Accelerometer SPIKE > 3.5g] -->|G-Force Spike| B{Speed Gate: > 10 km/h}
        C[Check-in: Voice Score >= 8/10] -->|Critical Fatigue| D[Direct Navigation to SOS]
        E[Bystander input: Plate lookup] -->|Parivahan Query| F[Proxy SOS Trigger]
    end

    %% Speed Gate Filter
    B -->|Passed| G[Crash Triggered SOS Screen]
    B -->|Failed: Drop/Bumpy Road| H[Ignore False Positive]

    %% SOS Screen Pipeline
    subgraph Pipeline [SOS Lifecycle Management]
        G --> I[10-Second Auto-Call Countdown]
        D --> I
        F --> J[Bystander SMS/Call Options]
        
        I -->|User Presses I'm OK| K[Cancel Countdown & Alert]
        I -->|Timeout / Auto-Trigger| L[Trigger SOS Event]
        
        L --> M[Log SOS event to Backend Server]
        L --> N[Multi-Recipient SMS Blast with GPS link]
        L --> O[Initiate Voice Call to Primary Contact]
        
        O -->|If no Contacts Exist| P[Auto-Dial National Helpline: 112]
    end

    %% Secondary Actions
    subgraph Direct [Secondary Emergency Utilities]
        L --> Q[Manual SOS Helper]
        Q --> Q1[Call 108 Ambulance]
        Q --> Q2[Call 112 Emergency]
        Q --> Q3[Geo-Intent: Nearest Hospital]
        Q --> Q4[Geo-Intent: Nearest Police Station]
    end

    %% Styling
    classDef red fill:#ff4444,stroke:#330000,color:#fff,stroke-width:2px;
    classDef orange fill:#ff9900,stroke:#331100,color:#fff;
    classDef blue fill:#3399ff,stroke:#001133,color:#fff;
    class Pipeline,L,G,O,N,P red;
    class Triggers,A,C,E orange;
    class Direct,Q,Q1,Q2,Q3,Q4 blue;
```

---

## 1. Trigger Source A: Real-Time Crash Detection (`crashDetector.js`)

The crash detector is designed with a **three-signal validation system** to prevent false-positives (like falling phones, speed bumps, or aggressive braking) from triggering accidental emergency calls.

### Signal 1: The G-Force Spike (Hardware Accelerometer)
Using the `expo-sensors` library, the system queries the device accelerometer at **10 Hz** (100ms intervals). It continuously computes the 3D G-Force vector magnitude:

$$\text{Total G} = \sqrt{x^2 + y^2 + z^2}$$

A potential crash is flagged if $\text{Total G} \ge 3.5\text{g}$.

### Signal 2: The GPS Speed Gate
To ensure the spike was caused by a vehicular crash rather than the phone dropping inside a parked truck, the system cross-references the last known speed recorded by the high-frequency GPS service. 
* The speed gate converts the `expo-location` speed from meters per second to kilometers per hour:
$$\text{Speed}_{\text{km/h}} = \text{Speed}_{\text{m/s}} \times 3.6$$
* **Gate condition:** The vehicle must be moving at $\ge 10\text{ km/h}$ to validate a crash.

### Signal 3: The Manual Debounce & Cancel Window
* **Hardware Debounce:** A strict `5,000ms` cooldown window prevents double-triggering during multi-impact scenarios.
* **Alert Launch:** If Signals 1 and 2 pass, the app triggers standard hardware haptics (`Haptics.NotificationFeedbackType.Error`) and immediately redirects the user to the `SOSScreen` with `isCrash: true` and the corresponding `crashG` value.

---

## 2. Trigger Source B: Active Voice Fatigue Check-in (`CheckinScreen.js` & `audioService.js`)

At designated intervals during a drive, the driver is requested to perform a voice check-in. The system records a 10-second response to an automated prompt using the new, performant `expo-audio` SDK.

```mermaid
sequenceDiagram
    participant UI as CheckinScreen
    participant TTS as expo-speech
    participant AS as audioService (expo-audio)
    participant API as Backend Server

    UI->>TTS: Speech.speak(Random Question)
    TTS-->>UI: onDone() Trigger
    UI->>AS: startRecording()
    Note over AS: Configures setAudioModeAsync<br/>Prepares & Starts High Quality Recording
    UI->>UI: Starts 12-second countdown
    UI->>AS: stopRecording()
    AS-->>UI: Returns { uri, latencyMs }
    UI->>API: analyzeVoice(audioFile, GPS coordinates)
    API-->>UI: Returns { fatigue_score, flags }
    Note over UI: If fatigue_score >= 8
    UI->>UI: Redirect to SOSScreen
```

### The New `expo-audio` Integration Architecture
Following a complete API upgrade to support Expo SDK 54+, `audioService.js` is structured as a resilient, single-instance helper that abstracts Native Expo exceptions:
1. **Audio Modes:** Configures the native hardware session with recording permissions:
   ```javascript
   await setAudioModeAsync({
     allowsRecording: true,
     playsInSilentMode: true,
     shouldRouteThroughEarpiece: false,
   });
   ```
2. **Direct Shared Object Access:** Unlike legacy `expo-av`, the `AudioModule.AudioRecorder` utilizes the newer React Native shared-object bridge. Recording is initiated with `RecordingPresets.HIGH_QUALITY` configurations.
3. **Resilient Stop & Extract:** In SDK 54+, `recorder.stop()` resolves as `void`. The file path is directly queried from `recorder.uri`:
   ```javascript
   await _recordingInstance.stop();
   uri = _recordingInstance.uri;
   ```

---

## 3. Trigger Source C: Bystander Proxy SOS (`BystanderScreen.js`)

One of YatraSaathi's most innovative features is the decentralized **Bystander Emergency proxy**, which enables bystanders, pedestrians, or other drivers to act as emergency responders.

```mermaid
sequenceDiagram
    autonumber
    actor Bystander
    participant Screen as BystanderScreen
    participant API as Parivahan & YatraSaathi API
    actor Contact as Registered Primary Contact

    Bystander->>Screen: Enters license plate (e.g. MH12AB5678)
    Screen->>API: lookupVehicle(plate)
    API-->>Screen: Returns owner name & registration info
    Bystander->>Screen: Presses "Send Bystander Alert"
    Screen->>API: triggerBystanderSOS(plate, location)
    Note over API: Queries local DB for registered driver
    API-->>Screen: Returns victim's primary contact details
    Bystander->>Screen: Option to directly Dial or SMS the victim's family
    Screen->>Contact: Sends SMS: "MH12AB5678 needs help! Driver fatigue or crash detected."
```

---

## 4. The Unified SOS Screen Action System (`SOSScreen.js` & `sosService.js`)

When the `SOSScreen` is loaded via any of the triggers, the emergency machine kicks in.

| Feature | Technical Implementation | Operational Fail-Safe |
| :--- | :--- | :--- |
| **Auto-Call Countdown** | `setInterval` timer (10s count) that runs in the foreground alongside warning haptic pulses. | Cancelable at any time by pressing **"I'm OK — Cancel"** in case of false alarms. |
| **SOS SMS Blast** | Imports `expo-sms` dynamically. Broadcasts a multi-recipient text to all registered contacts. | Automatically appends high-precision Google Maps link `https://maps.google.com/?q=lat,lng` and vehicle ID. |
| **Auto-Dialer Routing** | Leverages React Native's `Linking` library with a sanitized `tel:${phone}` scheme. | Automatically selects the **Primary Emergency Contact**. If none are configured, it seamlessly falls back to **112**. |
| **Dedicated Emergency Helplines** | Fast-path routing buttons for direct phone dialers. | Connects to **112** (General Emergency) and **108** (India's dedicated Medical/Ambulance hotline). |
| **Geo-Intent Web Fallback** | Native Android/iOS deep links using standard map schemas (`geo:lat,lng?q=hospital`). | Opens the user's native map application immediately focused on **"Hospital near me"** or **"Police station near me"**. |

---

## 📂 Codebase Module Directory

```
my-app/src/
├── context/
│   └── SessionContext.js          # Derived session state, handles clock-drift tick & check-in scores
├── screens/
│   ├── SOSScreen.js               # Full automated countdown & SOS dashboard UI
│   ├── BystanderScreen.js         # Third-party plate lookup & Proxy SOS triggers
│   ├── CheckinScreen.js           # Automated voice checkin scheduler and waveform display
│   ├── AccidentReportScreen.js    # Post-crash manual collision details & shareable reports
│   └── SessionScreen.js           # Core driving cockpit gauge, crash monitoring orchestrator
├── services/
│   ├── audioService.js            # Expo SDK 54+ microphone audio recording pipeline
│   ├── crashDetector.js           # Accelerometer G-force sensor listener & speed gate filter
│   └── sosService.js              # Native calls, SMS blasts, map intent deep-link generators
```

---

## 🔧 Core Technical Configurations

To support active audio recording, real-time background location telemetry, and emergency communications in a native environment, the following configuration blocks are embedded inside `my-app/app.json`:

```json
{
  "expo": {
    "ios": {
      "infoPlist": {
        "NSMicrophoneUsageDescription": "Saarthi AI records a 10-second voice sample to check your alertness during drives.",
        "NSLocationWhenInUseUsageDescription": "High-accuracy GPS coordinates are utilized to route emergency services during a crash."
      }
    },
    "android": {
      "permissions": [
        "RECORD_AUDIO",
        "ACCESS_FINE_LOCATION",
        "ACCESS_BACKGROUND_LOCATION",
        "FOREGROUND_SERVICE",
        "FOREGROUND_SERVICE_MICROPHONE",
        "SEND_SMS"
      ]
    }
  }
}
```
* **Note:** The `FOREGROUND_SERVICE_MICROPHONE` configuration is critical for Android 14+ systems, ensuring the application maintains system access to microphone hardware while the screen is locked or backgrounded during a critical check-in notification.
