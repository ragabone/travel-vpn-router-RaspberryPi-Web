import express from "express";
import fs from "fs";
import os from "os";
import path from "path";
import { fileURLToPath } from "url";
import { exec } from "child_process";
import util from "util";

const execAsync = util.promisify(exec);

/* ============================================================
 * Path setup (ESM-safe __dirname)
 * ============================================================ */

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/* ============================================================
 * Constants (MVP – fixed values)
 * ============================================================ */

const WG_INTERFACE = "wg0";
const WG_CONF_PATH = "/etc/wireguard/wg0.conf";
const DNSMASQ_CONF_PATH = "/etc/dnsmasq.conf";

const FIXED_ADDRESS = "10.14.0.2/16";
const FIXED_ALLOWED_IPS = "0.0.0.0/0";
const FIXED_KEEPALIVE = 25;

const DEFAULT_DNS = [
    "1.1.1.1",
    "1.0.0.1",
];

const LISTEN_PORT = 8080;

/*
 * Frontend build output
 */
const FRONTEND_DIST = path.join(
    __dirname,
    "..",
    "vpn-config",
    "dist"
);

/* ============================================================
 * Helpers
 * ============================================================ */
function log(...args) {
    console.log("[vpn-ap]", ...args);
}

async function ensureEth0ConnectionUp() {
    try {
        log("Checking NetworkManager connections...");

        const { stdout } = await execAsync(
            `nmcli -t -f NAME,TYPE,DEVICE connection show`
        );

        log("nmcli raw output:");
        log(stdout);

        const lines = stdout
            .trim()
            .split("\n")
            .filter(Boolean);

        log("Parsed lines:", lines);

        // 1. Check if already active on eth0
        const active = lines.find(line => {
            const parts = line.split(":");
            return parts[2] === "eth0";
        });

        if (active) {
            log("eth0 already active via:", active);
            return;
        }

        // 2. Find ethernet-type profiles
        const ethernetProfiles = lines.filter(line => {
            const parts = line.split(":");
            const type = parts[1];
            return type.includes("ethernet");
        });

        log("Ethernet profiles detected:", ethernetProfiles);

        if (ethernetProfiles.length === 0) {
            throw new Error("No ethernet profiles found");
        }

        const [connectionName] = ethernetProfiles[0].split(":");

        log("Attempting to bring up:", connectionName);

        await execAsync(`nmcli connection up "${connectionName}"`);

        log("Successfully brought up:", connectionName);

    } catch (e) {
        log("ensureEth0ConnectionUp failed:", e.stderr || e.message);
        throw new Error(e.stderr || e.message);
    }
}




function getWlan0Address() {
    const ifaces = os.networkInterfaces();
    const wlan = ifaces.wlan0;

    if (!wlan) throw new Error("wlan0 interface not found");

    const ipv4 = wlan.find(
        (i) => i.family === "IPv4" && !i.internal
    );

    if (!ipv4) throw new Error("No IPv4 address on wlan0");

    return ipv4.address;
}

function clean(value) {
    return String(value ?? "").trim();
}

function isValidIPv4(ip) {
    return /^(\d{1,3}\.){3}\d{1,3}$/.test(ip);
}

/**
 * Validate and normalise DNS
 */
function normalizeDns(dns) {
    if (!dns) return DEFAULT_DNS;

    if (!Array.isArray(dns)) {
        throw new Error("DNS must be an array");
    }

    const cleaned = dns
        .map(clean)
        .filter(Boolean);

    if (cleaned.length === 0 || cleaned.length > 2) {
        throw new Error("DNS must contain 1 or 2 servers");
    }

    for (const ip of cleaned) {
        if (!isValidIPv4(ip)) {
            throw new Error(`Invalid DNS IP: ${ip}`);
        }
    }

    return cleaned;
}

/**
 * Validate incoming payload
 */
function validatePayload(body) {
    const private_key = clean(body.private_key);
    const peer_public_key = clean(body.peer_public_key);
    const endpoint = clean(body.endpoint);

    if (!private_key || !peer_public_key || !endpoint) {
        throw new Error("Missing required fields");
    }

    if (/\s/.test(private_key)) {
        throw new Error("Private key contains whitespace");
    }

    if (/\s/.test(peer_public_key)) {
        throw new Error("Peer public key contains whitespace");
    }

    if (!/^[^:]+:\d+$/.test(endpoint)) {
        throw new Error("Invalid endpoint format (expected host:port)");
    }

    return { private_key, peer_public_key, endpoint };
}

/**
 * Generate wg0.conf
 */
function generateWireGuardConfig({ private_key, peer_public_key, endpoint }) {
    return `
[Interface]
Address = ${FIXED_ADDRESS}
PrivateKey = ${private_key}

[Peer]
PublicKey = ${peer_public_key}
Endpoint = ${endpoint}
AllowedIPs = ${FIXED_ALLOWED_IPS}
PersistentKeepalive = ${FIXED_KEEPALIVE}
`.trim() + "\n";
}

/**
 * Generate dnsmasq.conf
 */
function generateDnsmasqConfig(dnsServers) {
    return `
interface=eth0
bind-interfaces

dhcp-range=192.168.50.10,192.168.50.100,255.255.255.0,24h

domain-needed
bogus-priv

# Prevent wlan0 DNS leakage
no-resolv

# Deterministic public DNS (egress via VPN)
${dnsServers.map(ip => `server=${ip}`).join("\n")}
`.trim() + "\n";
}

/**
 * Atomic writes
 */
async function writeAtomic(pathname, content, mode) {
    const tmp = `${pathname}.tmp`;
    await fs.promises.writeFile(tmp, content, { mode });
    await fs.promises.rename(tmp, pathname);
}

/**
 * Restart services
 */
async function restartWireGuard() {
    try {
        await execAsync(`systemctl restart wg-quick@${WG_INTERFACE}`);
    } catch (e) {
        throw new Error(e.stderr || e.message);
    }
}

async function restartDnsmasq() {
    try {
        await execAsync("systemctl restart dnsmasq");
    } catch (e) {
        throw new Error(e.stderr || e.message);
    }
}

/**
 * Handshake check
 */
async function getHandshakeAgeSeconds() {
    const { stdout } = await execAsync(
        `wg show ${WG_INTERFACE} latest-handshakes`
    );

    for (const line of stdout.trim().split("\n")) {
        const [, ts] = line.split("\t");
        if (Number(ts) > 0) {
            return Math.floor(Date.now() / 1000) - Number(ts);
        }
    }
    return null;
}

/* ============================================================
 * Express App
 * ============================================================ */

const app = express();
app.use(express.json());

app.post("/api/v1/wireguard/apply", async (req, res) => {
    try {
        const wgFields = validatePayload(req.body);
        const dnsServers = normalizeDns(req.body.dns);

        await writeAtomic(
            WG_CONF_PATH,
            generateWireGuardConfig(wgFields),
            0o600
        );

        await writeAtomic(
            DNSMASQ_CONF_PATH,
            generateDnsmasqConfig(dnsServers),
            0o644
        );

        /* Ensure eth0 NM connection is up */
        await ensureEth0ConnectionUp();

        await restartWireGuard();
        await restartDnsmasq();

        await new Promise((r) => setTimeout(r, 2000));

        const handshakeSeconds = await getHandshakeAgeSeconds();
        if (handshakeSeconds === null) {
            throw new Error("WireGuard started but no handshake detected");
        }

        res.json({
            success: true,
            handshake_seconds: handshakeSeconds,
        });
    } catch (err) {
        console.error("Apply failed:", err.message);
        res.status(500).json({
            success: false,
            error: err.message,
        });
    }
});

/* ============================================================
 * Frontend static serving
 * ============================================================ */

app.use(express.static(FRONTEND_DIST));

app.get(/^\/(?!api\/).*/, (req, res) => {
    res.sendFile(path.join(FRONTEND_DIST, "index.html"));
});

/* ============================================================
 * Startup (wlan0 only)
 * ============================================================ */

const LISTEN_ADDR = getWlan0Address();

app.listen(LISTEN_PORT, LISTEN_ADDR, () => {
    console.log(
        `vpn-ap web UI listening on http://${LISTEN_ADDR}:${LISTEN_PORT} (wlan0 only)`
    );
});
