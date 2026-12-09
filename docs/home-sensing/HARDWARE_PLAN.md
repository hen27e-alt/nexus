# NEXUS HOME SENSING — Hardware Plan

Status: Initial prototype plan  
Target: Local, consent-based Wi-Fi CSI presence and motion experiments

## Decision

Use two genuine Espressif ESP32-C6-DevKitC-1-N8 development boards for the first controlled prototype.

- Board A: CSI packet transmitter / controlled traffic source.
- Board B: CSI receiver and sensor node.
- Existing home Wi-Fi router: optional first experiment source; the first smoke test may use one ESP32-C6 receiver with router-generated traffic.
- NEXUS Node: receives timestamped CSI samples and diagnostic events over the local network. Raw CSI processing and event classification remain local.

The ESP-Techpedia CSI performance ranking lists ESP32-C5 above ESP32-C6, and ESP32-C6 above ESP32-C3 / ESP32-S3. ESP32-C6 is selected here as a practical development-board compromise, not as the absolute highest-performing chip.

## Initial bill of materials

1. 2 × Espressif ESP32-C6-DevKitC-1-N8 (same exact board revision / module variant).
2. 2 × USB-C data cables (not charge-only).
3. Existing 2.4 GHz Wi-Fi router for the initial lab test.
4. Optional later: compatible external 2.4 GHz antenna hardware, only after confirming the exact board/module has an RF connector. Do not assume the standard DevKitC board has an external antenna connector.

## Prototype sequence

1. Bring up one receiver and capture CSI from router traffic.
2. Validate CSI packet rate, RSSI, channel, noise floor, dropped samples, and timestamp quality.
3. Add the second board as a controlled transmitter; compare repeatability against router-based capture.
4. Stream compact sample batches to NEXUS Node over the LAN.
5. Establish an empty-room baseline, then run consent-based movement tests.
6. Add presence / motion classification only after collecting labeled data and measuring false positives.

## Engineering constraints

- CSI support is available in Espressif's ESP-IDF Wi-Fi driver; enable CONFIG_ESP_WIFI_CSI_ENABLED, register the CSI RX callback, configure CSI, and enable capture.
- Keep the Wi-Fi callback lightweight; enqueue samples and process them in a lower-priority task.
- CSI capture requires suitable incoming Wi-Fi traffic. The receiver/router method depends on router behavior and placement; a dedicated transmitter can improve experimental control.
- Do not claim reliable breathing detection, identity recognition, room-level localization, or through-wall detection in the initial release.
- Do not represent this as IEEE 802.11bf certified hardware or a compliant 802.11bf implementation. This prototype uses Espressif CSI facilities.
- Use local processing, explicit household consent, access controls, and clear sensor-status indicators. Do not record or infer individual identity.

## Acceptance criteria for the first hardware milestone

- Receiver boots and connects reliably.
- CSI callback produces parseable samples under controlled traffic.
- Samples include timestamps and available radio metadata.
- NEXUS Node receives samples without blocking the radio callback.
- A repeatable movement-vs-empty-room experiment is documented.
- Baseline and false-positive measurements are recorded before enabling user-facing alerts.

## Official references

- Espressif ESP-CSI: https://github.com/espressif/esp-csi
- ESP-Techpedia CSI solution and chip ranking: https://docs.espressif.com/projects/esp-techpedia/en/latest/esp-friends/solution-introduction/esp-csi/esp-csi-solution.html
- ESP32-C6-DevKitC-1: https://www.espressif.com/en/dev-board/esp32-c6-devkitc-1
