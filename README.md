# Sipal Airdrop - PenxChain Bot V1.0

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
![Node.js](https://img.shields.io/badge/Node.js-18%2B-green)
![Status](https://img.shields.io/badge/Status-Active-brightgreen)
![Sipal](https://img.shields.io/badge/Sipal-Airdrop-cyan)

> **Sipal Airdrop Community** — PenxChain Automation Bot with Dashboard UI, Stealth Engine & Multi-Account

## Features

| Feature | Description |
|---------|-------------|
| Dashboard UI | Pinned banner + state table + scrolling execution logs |
| Multi-Account | Unlimited accounts via `accounts.json` |
| Stealth Engine | Device fingerprinting, desktop UAs, sec-ch-ua headers |
| Smart Delays | Human-like randomized delays ±30% |
| Anti-Detection | Dummy traffic warmup, micro-pauses, session limits |
| Proxy Support | HTTP(S) and SOCKS5 proxy per account |
| Auto-Retry | Exponential backoff with jitter (up to 5 retries) |
| Task Automation | Daily + One-Time + Social tasks auto-completed |
| Daily Scheduler | Robust 08:00 WIB loop with hibernate-safe chunked sleep |
| Flat Config | No config.json — all settings inline as constants |

## Installation

```bash
git clone https://github.com/sipaldrop/PenxchainBot-Sipal
cd PenxchainBot-Sipal
npm install
```

## Setup

### 1. Accounts

Copy `accounts_tmp.json` to `accounts.json` and fill in your JWT tokens:

```bash
cp accounts_tmp.json accounts.json
```

```json
[
  {
    "name": "Account1",
    "token": "YOUR_JWT_TOKEN_HERE",
    "proxy": ""
  },
  {
    "name": "Account2",
    "token": "YOUR_SECOND_TOKEN",
    "proxy": "socks5://user:pass@host:port"
  }
]
```

### 2. Getting JWT Token

1. Open [penxchain.org/wallet-waitlist/dashboard](https://penxchain.org/wallet-waitlist/dashboard)
2. Login with your account
3. Open DevTools (F12) → Network tab
4. Look for API requests to `penxchainorg-production.up.railway.app`
5. Copy the `Authorization: Bearer <token>` value

## Usage

```bash
npm start
```

The bot starts immediately, processes all accounts, then waits until the next 08:00 WIB (01:00 UTC) to run again.

## Dashboard

The live dashboard shows:

```
    ======SIPAL AIRDROP======
  =====SIPAL PENXCHAIN V1.0=====

┌──────────────┬──────────┬──────────────┬────────────────┬────────────────┬──────────────────────────────┐
│ Account      │ Points   │ Status       │ Last Run       │ Next Run       │ Activity                     │
├──────────────┼──────────┼──────────────┼────────────────┼────────────────┼──────────────────────────────┤
│ Account 1    │ 2630     │ SUCCESS      │ 01:05 14/06    │ 01:00 15/06    │ +265 PXP | 4 tasks done      │
│ Account 2    │ 1200     │ SUCCESS      │ 01:08 14/06    │ 01:00 15/06    │ +180 PXP | 3 tasks done      │
└──────────────┴──────────┴──────────────┴────────────────┴────────────────┴──────────────────────────────┘
 EXECUTION LOGS:
[01:05:32] ✅ [Account 1   ] Done: "Daily Check-in" +100 PXP | Balance: 2630
[01:08:45] ⏰ [Scheduler   ] Next run: 01:00 15/06 WIB (in 23h 51m 15s)
```

## Project Structure

```
PenxchainBot-Sipal/
├── index.js              # All-in-one bot (config + logic + UI)
├── accounts.json         # Account credentials (gitignored)
├── accounts_tmp.json     # Template for accounts
├── device_fingerprints.json  # Auto-generated persistent fingerprints
├── package.json
├── .gitignore
├── LICENSE
└── README.md
```

## Disclaimer

This bot is for educational purposes only. Use at your own risk. The developers are not responsible for any consequences of using this software.

## License

MIT License - See [LICENSE](LICENSE) for details.

---

> Built with ❤ by **Sipal Airdrop Community**
