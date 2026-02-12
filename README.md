# 🧳 Travel VPN Router (Raspberry Pi)

A Raspberry Pi–based **Travel VPN Router** that routes all downstream client traffic through a secure WireGuard VPN tunnel — with **Bluetooth-based zero-console provisioning**.

Designed for:

- Smart TVs in hotels
- Streaming devices on public Wi-Fi
- Travel laptops
- Securing IoT devices
- Creating a private VPN-protected LAN anywhere

---

## 📷 System Overview

![Travel VPN Router Architecture](screenshots/travel-vpn-router.png)

*(Image located in `/screenshots/` directory of this repository)*

---

## 🚀 Zero-Login Wi-Fi Provisioning (BLE)

This project includes integrated **Bluetooth Low Energy (BLE) provisioning software**.

Users do **not** need to:

- SSH into the Raspberry Pi
- Connect a monitor/keyboard
- Edit configuration files

### Provisioning Steps

1. Power on the Raspberry Pi.
2. Visit: **https://pidevelop.com/provision**
3. Connect to the device via Bluetooth.
4. Select a Wi-Fi network.
5. Enter Wi-Fi credentials.
6. Provisioning completes automatically.

Once connected to Wi-Fi, the router becomes reachable on the network.

---

## 💻 Supported Platforms (Provisioning)

Provisioning via Web Bluetooth works on:

- macOS (Chrome / Edge)
- Windows (Chrome / Edge)
- Linux (Chrome / Edge)
- Android (Chrome)

> iOS support planned for a future release.

---

## 🌐 VPN Configuration via Browser

After Wi-Fi provisioning:

Access the embedded web interface at:

```text
http://<device-ip-address>:8080
```
From here, users can:

- Enter VPN provider credentials  
- Configure WireGuard settings  
- View VPN connection status  
- Confirm public VPN egress IP  
- Monitor handshake status and traffic statistics  

**No console access required.**

---

## 🛠 Installation Options

### Option 1 — Use the Release Image (Recommended)

A prebuilt release image is available under **GitHub Releases**.

#### Steps:

1. Flash the image to an SD card.
2. Insert into Raspberry Pi.
3. Power on.
4. Provision Wi-Fi via BLE.
5. Configure VPN via browser.

---

### Option 2 — Use the Setup Script (Raspberry Pi OS Lite)

For advanced users, a setup script is included in the root of this repository:

```text
provision-vpn-gateway.sh
```

This script:

- Installs required packages
- Configures NetworkManager
- Sets static IP for `eth0`
- Installs and configures `dnsmasq`
- Installs WireGuard
- Applies firewall and policy routing
- Enables required systemd services
- Installs BLE provisioning service
- Installs embedded web UI on port `8080`

#### Usage

```bash
sudo bash provision-vpn-gateway.sh
```

**Recommended base image:**

- Raspberry Pi OS Lite (Trixie)

---

## 🏗 Architecture

```text
            Public Wi-Fi (Hotel / Café)
                      │
                      │  (Wi-Fi)
                      ▼
             ┌─────────────────┐
             │ Raspberry Pi    │
             │ Travel VPN      │
             │ Router          │
             │                 │
             │ wlan0 → Internet
             │ wg0   → VPN
             │ eth0  → LAN
             │ BLE   → Provisioning
             │ :8080 → Web UI
             └─────────────────┘
                      │
                (Ethernet)
                      ▼
                  Smart TV
```

---

## 🔐 Security Model

- Downstream LAN: `192.168.50.0/24`
- `eth0` traffic forced through `wg0`
- Kill switch enforced
- No NAT via `wlan0`
- DNS routed via VPN
- TCP MSS clamping enabled
- BLE provisioning disabled after configuration
- Downstream LAN isolated from upstream Wi-Fi LAN

---

## 🧪 Verification Checklist

### From Downstream Client

- Can ping `192.168.50.1`
- Can resolve DNS
- Public IP matches VPN provider
- Internet fails if VPN is stopped

### From Web UI (`:8080`)

- VPN status visible
- Handshake active
- RX/TX counters increasing
- Provider endpoint displayed

---

## 🗺 Roadmap

- iOS provisioning support
- Factory reset / recovery mode
- Multi-provider VPN profiles
- Web UI enhancements
- Travel-mode captive portal helper

---

## ⚠ Disclaimer

Use responsibly and in accordance with local laws and network policies.

---

## 📜 License

TBD
