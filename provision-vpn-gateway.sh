#!/usr/bin/env bash
set -euo pipefail

LOG="/var/log/vpn-gateway-provision.log"
exec > >(tee -a "$LOG") 2>&1

echo "[+] Provision VPN Gateway v2"

# ------------------------------------------------------------
# Phase 0 — Safety checks
# ------------------------------------------------------------
[[ $EUID -eq 0 ]] || { echo "[-] Run as root"; exit 1; }

for i in eth0 wlan0; do
  ip link show "$i" >/dev/null 2>&1 || { echo "[-] Missing $i"; exit 1; }
done

# ------------------------------------------------------------
# Phase 1 — Base packages
# ------------------------------------------------------------
apt-get update
apt-get install -y \
  network-manager \
  dnsmasq \
  wireguard \
  iptables

systemctl enable NetworkManager
systemctl start NetworkManager

# Avoid legacy conflicts
systemctl disable --now dhcpcd || true

# ------------------------------------------------------------
# Phase 2 — eth0 LAN (static)
# ------------------------------------------------------------
nmcli connection delete eth0-ap >/dev/null 2>&1 || true

nmcli connection add type ethernet \
  ifname eth0 \
  con-name eth0-ap \
  ipv4.method manual \
  ipv4.addresses 192.168.50.1/24 \
  ipv4.never-default yes \
  ipv6.method ignore

nmcli connection up eth0-ap

# ------------------------------------------------------------
# Phase 3 — dnsmasq (LAN DHCP + DNS)
# ------------------------------------------------------------
cat >/etc/dnsmasq.conf <<'EOF'
interface=eth0
bind-interfaces

dhcp-range=192.168.50.10,192.168.50.100,255.255.255.0,24h

domain-needed
bogus-priv

# Prevent wlan0 DNS leakage
no-resolv

# Deterministic public DNS (egress via VPN)
#server=162.252.172.57
#server=149.154.159.92
EOF

systemctl enable dnsmasq
systemctl restart dnsmasq

# ------------------------------------------------------------
# Phase 4 — sysctl policy (routing + VPN)
# ------------------------------------------------------------
cat >/etc/sysctl.d/99-vpn-gateway.conf <<'EOF'
net.ipv4.ip_forward = 1
net.ipv4.conf.all.src_valid_mark = 1

# Asymmetric routing safe
net.ipv4.conf.all.rp_filter = 0
net.ipv4.conf.default.rp_filter = 2

# No redirects
net.ipv4.conf.all.send_redirects = 0
net.ipv4.conf.wg0.send_redirects = 0
EOF

sysctl --system

# ------------------------------------------------------------
# Phase 5 — WireGuard (template only)
# ------------------------------------------------------------
mkdir -p /etc/wireguard
chmod 700 /etc/wireguard

cat >/etc/wireguard/wg0.conf <<'EOF'
[Interface]
Address = 10.14.0.2/16
PrivateKey = REPLACE_ME_PRIVATE_KEY

[Peer]
PublicKey = REPLACE_ME_PEER_KEY
AllowedIPs = 0.0.0.0/0
Endpoint = REPLACE_ME_ENDPOINT:51820
PersistentKeepalive = 25
EOF

chmod 600 /etc/wireguard/wg0.conf

systemctl enable wg-quick@wg0
# NOTE: Do not start until keys are populated

# ------------------------------------------------------------
# Phase 6 — Runtime firewall (systemd-managed)
# ------------------------------------------------------------

# Firewall script
cat >/usr/local/sbin/vpn-firewall.sh <<'EOF'
#!/usr/bin/env bash
set -e

CMD="${1:-start}"

if [[ "$CMD" == "stop" ]]; then
  iptables -F FORWARD || true
  iptables -t nat -F POSTROUTING || true
  iptables -t mangle -F FORWARD || true
  exit 0
fi

# ---- FORWARDING ----
iptables -C FORWARD -i eth0 -o wg0 -j ACCEPT 2>/dev/null || \
iptables -A FORWARD -i eth0 -o wg0 -j ACCEPT

iptables -C FORWARD -i wg0 -o eth0 -m state --state RELATED,ESTABLISHED 2>/dev/null || \
iptables -A FORWARD -i wg0 -o eth0 -m state --state RELATED,ESTABLISHED -j ACCEPT

iptables -C FORWARD -i eth0 -o wlan0 -j REJECT 2>/dev/null || \
iptables -A FORWARD -i eth0 -o wlan0 -j REJECT

# ---- NAT ----
iptables -t nat -C POSTROUTING -s 192.168.50.0/24 -o wg0 -j MASQUERADE 2>/dev/null || \
iptables -t nat -A POSTROUTING -s 192.168.50.0/24 -o wg0 -j MASQUERADE

# ---- MSS CLAMP (CRITICAL) ----
# Clamp on LAN ingress (client -> anywhere)
iptables -t mangle -C FORWARD -i eth0 -p tcp --tcp-flags SYN,RST SYN \
  -j TCPMSS --clamp-mss-to-pmtu 2>/dev/null || \
iptables -t mangle -A FORWARD -i eth0 -p tcp --tcp-flags SYN,RST SYN \
  -j TCPMSS --clamp-mss-to-pmtu

# Clamp on LAN egress (return path)
iptables -t mangle -C FORWARD -o eth0 -p tcp --tcp-flags SYN,RST SYN \
  -j TCPMSS --clamp-mss-to-pmtu 2>/dev/null || \
iptables -t mangle -A FORWARD -o eth0 -p tcp --tcp-flags SYN,RST SYN \
  -j TCPMSS --clamp-mss-to-pmtu
EOF

chmod +x /usr/local/sbin/vpn-firewall.sh

# systemd unit
cat >/etc/systemd/system/vpn-firewall.service <<'EOF'
[Unit]
Description=VPN Gateway Firewall (Runtime)
After=NetworkManager.service wg-quick@wg0.service
Requires=wg-quick@wg0.service

[Service]
Type=oneshot
RemainAfterExit=yes
ExecStart=/usr/local/sbin/vpn-firewall.sh
ExecStop=/usr/local/sbin/vpn-firewall.sh stop

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable vpn-firewall.service
# Will start automatically once wg-quick@wg0 starts

# ------------------------------------------------------------
# Phase 7 — Summary
# ------------------------------------------------------------
echo "[+] Provisioning complete (v2)"
echo "    - eth0 LAN: 192.168.50.1/24"
echo "    - dnsmasq: enabled"
echo "    - WireGuard: templated (keys pending)"
echo "    - Firewall: systemd-managed (LAN-edge MSS clamp)"
echo "    - wlan0: unmanaged (owned by provision-ble)"

echo
echo "Next steps:"
echo "  1) Edit /etc/wireguard/wg0.conf with real keys"
echo "  2) systemctl start wg-quick@wg0"
echo "  3) Verify: iptables -t mangle -L FORWARD -v -n"

