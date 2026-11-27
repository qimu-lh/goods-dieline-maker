// macOS 26 (Tahoe) + electron-builder adhoc 重签名时，ElectronMain 出现
// EXC_BREAKPOINT (SIGTRAP) 崩溃 — electron/electron#49522, electron-builder#9396。
// identity: null（不签名）是唯一的规避方式，故不使用 afterPack 签名钩子。
// 若将来需要 Developer ID 公证构建，请在此用正式证书签名，并在 macOS 26 上重新验证。
