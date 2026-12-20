# Test phone GPS over local HTTPS

Use a trusted local Wi‑Fi network. Keep the phone and development computer on that network. The API remains bound to loopback, and the HTTPS frontend proxies its own `/v1` requests to that API. There is no AWS or internet tunnel.

## Start the test server

In one terminal, run `npm run dev:api`. In another, find your Wi‑Fi IPv4 address with `ip -4 addr` and run:

```bash
bash scripts/phone-https.sh 192.168.1.25
```

Replace the example with the computer’s current Wi‑Fi address. The script verifies a temporary certificate for that address and prints the page URL, SHA-256 fingerprint, and the path to the public `sahaara-test-ca.cer`. It binds to that address with TLS and deletes the temporary certificate directory on a normal stop. Each restart generates a new CA. Keep both terminals open while you test.

## Trust and test on the phone

1. Transfer only the **public** `sahaara-test-ca.cer` using a trusted transfer method. Verify the printed SHA-256 fingerprint before trusting it. Never transfer the private server key.
2. On Android, install it as a CA certificate using your device’s certificate installation setting. Names and availability vary by device and management policy. On iOS, install the certificate profile and enable full trust under **Settings → General → About → Certificate Trust Settings**. [Android certificate settings](https://support.google.com/pixelphone/answer/2844832) · [Apple certificate trust settings](https://support.apple.com/en-us/102390)
3. Visit the exact HTTPS URL from the terminal. If you see a certificate warning, stop and check the installed CA or LAN address. Switch languages, save a walking zone, select **Private walk**, and start it. Verify permission prompt, a usable fix, and status. End the walk and confirm location access ends.
4. Repeat with permission denied and with the browser backgrounded, then reopened. Check the pause or stale message before a fresh fix. Play the reminder voice test if a matching offline voice is installed. Local dashboard audio continues to use the text fallback.
5. With a consenting family tester, open the dashboard in a separate browser profile or on another device. Pair the devices, approve status sharing, and explicitly select the link on the walking page. In a familiar area with adequate conditions, compare the family status against the adult's inside, sustained departure and return states. End the walk, then revoke access and verify the family summary disappears. The simulator is suitable for presenting the zone logic when a physical walk is impractical.
6. Stop both servers and remove the test CA from the phone. A new test server run will need its new certificate.

A successful desktop TLS request confirms certificate and proxy wiring. Phone GPS, background behaviour, and audible Hindi speech must be observed on the actual device.
