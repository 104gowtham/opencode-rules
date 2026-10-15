# Network hardening — STASH (parked 2026-10-13)

Tried a shared-space ("hackathon den") security pass on 2026-10-13, then **reverted
it same day**: "only whatever was present before shall continue." This file is the
pick-up-later list. **Nothing below is applied right now.**

## Threat model
Shared campus/hackathon wifi = "the den": fast + comfy + hostile. Assume data
miners, trackers, and opportunistic LAN attackers. Goal = survive a hostile LAN
without ditching the fast wifi for a hotspot.

## Measures (with exact re-apply commands)

### 1. Firewall — lock the Public profile
The venue wifi lands on the **Public** profile. By default Windows had
File & Printer Sharing rules enabled on Public (a real hole).
```powershell
Set-NetFirewallProfile -Profile Public -DefaultInboundAction Block
Set-NetFirewallRule -DisplayGroup "File and Printer Sharing" -Profile Private,Domain
Set-NetFirewallRule -DisplayGroup "File and Printer Sharing (Restrictive)" -Profile Private,Domain
```
(Network Discovery was already Private-only — nothing to do.)

### 2. Cloudflare WARP — encrypted DNS + tunnel
```powershell
winget install --id Cloudflare.Warp -e
& "C:\Program Files\Cloudflare\Cloudflare WARP\warp-cli.exe" --accept-tos registration new
# then connect AFTER logging into the venue wifi portal (else the portal won't load):
& "C:\Program Files\Cloudflare\Cloudflare WARP\warp-cli.exe" connect      # on
& "C:\Program Files\Cloudflare\Cloudflare WARP\warp-cli.exe" disconnect   # off
```

### 3. BitLocker — data-at-rest (stolen / dozed-off laptop)
**Not applied.** Machine is READY: UEFI + Secure Boot ON + TPM present/ready.
Enable with TPM + a saved recovery key (back the 48-digit key up off-machine first).
```powershell
$rp = Add-BitLockerKeyProtector -MountPoint C: -RecoveryPasswordProtector
$rp.KeyProtector.RecoveryPassword            # save this somewhere off the machine
Enable-BitLocker -MountPoint C: -TpmProtector -UsedSpaceOnly -EncryptionMethod XtsAes256
```

### 4. Habit (no tool fixes this)
Banking / logins → at home, not on shared wifi.

## State at stash time / what reverting did
- WARP installed + consumer-registered (disconnected) → **uninstalled on revert**.
- Firewall Public hardened → **reverted** to original (sharing rules back on Public,
  inbound action back to NotConfigured).
- PAT scrubbed out of tracked `AGENTS.md` → **KEPT** (not a network layer; strictly better).
