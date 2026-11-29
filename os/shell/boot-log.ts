/** The restart log, also readable as /var/log/boot.log. */
export const bootLog = (v: string) => [
  `RejectOS BIOS ${v}  (C) RejectModders Systems`,
  "CPU: RM386SX-40  Cache: 64KB",
  "Memory test: 65536K OK",
  "Primary master: RM-QUANTUM LPS40S 40MB",
  "Booting from hard disk...",
  `[    0.000000] RejectOS ${v}-rm (liam@rejectmodders.dev)`,
  "[    0.041233] Command line: root=/dev/hda1 ro quiet",
  "[    0.183921] CPU0: RM386SX-40 detected, 65536K memory",
  "[    0.402011] pci 0000:00:00.0: bridge configuration",
  "[    0.812233] fs: mounted /home/liam read only",
  "[    1.203441] Freeing unused kernel memory: 640K",
  "[    1.611200] random: crng init done",
  "[    1.844931] rmwm: window manager starting",
  `[    2.010004] Welcome to RejectOS ${v}`,
]
