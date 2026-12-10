// MAC OUI vendor lookup — prefix table covering common home network vendors
// Format: first 3 octets lowercase colon-separated → vendor name

const OUI_TABLE: Record<string, string> = {
  // Tenda (mesh routers common in Israel)
  'c8:3a:35': 'Tenda',
  'd4:76:ea': 'Tenda',
  '1c:60:de': 'Tenda',
  '98:da:c4': 'Tenda',
  '6c:5f:1e': 'Tenda',
  'e8:65:d4': 'Tenda',
  'c8:9f:1a': 'Tenda',
  '00:a0:c6': 'Tenda',
  'f4:ec:38': 'Tenda',
  'b0:92:4a': 'Tenda',   // <-- user's gateway MAC prefix B0-92-4A

  // Hisense Smart TVs
  'bc:5f:f4': 'Hisense',
  'a4:c1:38': 'Hisense',
  '08:1f:71': 'Hisense',
  '00:17:88': 'Hisense',
  'ac:cc:8e': 'Hisense',
  '20:f4:1b': 'Hisense',
  '5c:f9:38': 'Hisense',
  '74:f8:db': 'Hisense',
  'b0:c7:45': 'Hisense',
  '8c:84:b1': 'Hisense',
  'e8:28:c1': 'Hisense',
  'dc:c0:db': 'Hisense',
  'f4:38:54': 'Hisense',
  '00:e0:0c': 'Hisense',

  // Amino Communications (YES set-top boxes in Israel)
  '00:21:14': 'Amino Communications',
  '00:50:3a': 'Amino Communications',
  'a4:34:d9': 'Amino Communications',
  '00:1e:46': 'Amino Communications',

  // ADB (YES/HOT set-top boxes in Israel)
  '00:04:1f': 'ADB',
  '00:16:4a': 'ADB',
  '00:50:a7': 'ADB',
  'e8:93:35': 'ADB',

  // Sagemcom (YES/HOT decoders)
  '00:1a:4f': 'Sagemcom',
  '30:46:9a': 'Sagemcom',
  'b0:72:bf': 'Sagemcom',
  '00:12:a9': 'Sagemcom',
  '78:0f:77': 'Sagemcom',
  'ac:f1:df': 'Sagemcom',

  // Apple
  'a4:c3:f0': 'Apple',
  '98:01:a7': 'Apple',
  'f0:b4:29': 'Apple',
  '8c:85:90': 'Apple',
  'ac:bc:32': 'Apple',
  '28:6a:b8': 'Apple',
  'f4:f1:5a': 'Apple',
  '70:73:cb': 'Apple',
  'a8:66:7f': 'Apple',
  'b8:27:eb': 'Raspberry Pi',

  // Samsung
  '00:16:32': 'Samsung',
  '1c:af:f7': 'Samsung',
  '34:a9:5b': 'Samsung',
  '78:f7:be': 'Samsung',
  'b4:ef:fa': 'Samsung',
  'f8:04:2e': 'Samsung',
  'cc:07:ab': 'Samsung',

  // LG Electronics
  '70:5a:0f': 'LG Electronics',
  '14:c9:13': 'LG Electronics',
  '78:5d:c8': 'LG Electronics',
  'a0:39:f7': 'LG Electronics',
  'c8:08:e9': 'LG Electronics',

  // Sony
  '54:ab:3a': 'Sony',
  '14:0c:76': 'Sony',
  'ac:9b:0a': 'Sony',
  '04:a7:16': 'Sony',
  '00:50:ba': 'Sony',

  // TP-Link
  'f4:f2:6d': 'TP-Link',
  '50:c7:bf': 'TP-Link',
  '2c:4d:54': 'TP-Link',
  '98:48:27': 'TP-Link',
  'ac:84:c6': 'TP-Link',
  'ec:08:6b': 'TP-Link',
  '8c:21:0a': 'TP-Link',
  'c4:e9:84': 'TP-Link',

  // ASUS
  '10:7b:ef': 'ASUS',
  '50:46:5d': 'ASUS',
  '2c:fd:a1': 'ASUS',
  'ac:9e:17': 'ASUS',

  // Netgear
  'a0:21:b7': 'Netgear',
  '44:94:fc': 'Netgear',
  '20:4e:7f': 'Netgear',
  '10:0d:7f': 'Netgear',
  'c4:04:15': 'Netgear',

  // Ubiquiti
  'fc:ec:da': 'Ubiquiti',
  '24:a4:3c': 'Ubiquiti',
  '00:27:22': 'Ubiquiti',
  'e4:38:83': 'Ubiquiti',

  // D-Link
  '00:21:91': 'D-Link',
  '14:91:82': 'D-Link',
  '1c:7e:e5': 'D-Link',
  '28:10:7b': 'D-Link',
  'f0:7d:68': 'D-Link',
  '90:94:e4': 'D-Link',

  // Xiaomi
  'f8:a4:5f': 'Xiaomi',
  '28:6c:07': 'Xiaomi',
  '34:ce:00': 'Xiaomi',
  '50:8f:4c': 'Xiaomi',
  '64:09:80': 'Xiaomi',
  'a8:ab:4b': 'Xiaomi',
  '78:11:dc': 'Xiaomi',

  // Huawei
  '00:18:82': 'Huawei',
  '00:e0:fc': 'Huawei',
  '48:46:fb': 'Huawei',
  '54:51:1b': 'Huawei',
  '70:72:3c': 'Huawei',
  'c8:94:02': 'Huawei',

  // Android / Google Chromecast
  '54:60:09': 'Google',
  '94:eb:2c': 'Google',
  '1c:f2:9a': 'Google',
  'f4:f5:d8': 'Google',
  'a4:77:33': 'Google',

  // Amazon (Echo, FireTV)
  'fc:65:de': 'Amazon',
  '18:74:2e': 'Amazon',
  '44:65:0d': 'Amazon',
  '34:d2:70': 'Amazon',
  '00:bb:3a': 'Amazon',
  'f0:27:65': 'Amazon',
  'b4:7c:9c': 'Amazon',

  // Roku
  'b8:3e:59': 'Roku',
  'cc:6d:a0': 'Roku',
  'dc:3a:5e': 'Roku',
  'b0:a7:b9': 'Roku',
  'd8:31:cf': 'Roku',

  // Intel Wi-Fi adapters
  '00:16:eb': 'Intel',
  '00:1e:65': 'Intel',
  '8c:8d:28': 'Intel',
  'dc:a6:32': 'Intel',

  // VMware (virtual NICs)
  '00:0c:29': 'VMware',
  '00:50:56': 'VMware',
};

/**
 * Look up MAC vendor by OUI prefix.
 * Accepts any common MAC format: XX:XX:XX:XX:XX:XX, XX-XX-XX-XX-XX-XX
 */
export function lookupVendor(mac: string): string | null {
  if (!mac) return null;
  const normalized = mac.replace(/-/g, ':').toLowerCase();
  const oui = normalized.split(':').slice(0, 3).join(':');
  return OUI_TABLE[oui] ?? null;
}

/**
 * Returns true if the vendor suggests this is a Tenda mesh node
 */
export function isTendaDevice(vendor: string | null): boolean {
  return vendor === 'Tenda';
}

/**
 * Returns true if the vendor suggests this is a Hisense TV
 */
export function isHisenseDevice(vendor: string | null): boolean {
  return vendor === 'Hisense';
}
