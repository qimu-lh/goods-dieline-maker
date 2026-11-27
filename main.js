const { app, BrowserWindow, Menu, shell, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

function isMacOSTahoe() {
  return process.platform === 'darwin' && parseInt(String(os.release() || '0').split('.')[0], 10) >= 25;
}

// Tahoe：WindowServer/GPU 冲突（#48376 系列）— 不是崩溃后的补救，而是从启动就使用软件渲染
if (isMacOSTahoe()) {
  app.disableHardwareAcceleration();
  app.commandLine.appendSwitch('disable-gpu');
  app.commandLine.appendSwitch('disable-gpu-compositing');
}

// ===== 启动日志 — 用于诊断窗口不出现的环境 =====
// 用户指引：Win+R → %TEMP% → 请把 moa-goods-maker-boot.log 文件发给我们
const BOOT_LOG = path.join(os.tmpdir(), 'moa-goods-maker-boot.log');
function blog(msg) {
  const line = `[${new Date().toISOString()}] ${msg}\n`;
  try { fs.appendFileSync(BOOT_LOG, line); } catch (e) {}
  try { console.log(line.trim()); } catch (e) {}
}
try { if (fs.existsSync(BOOT_LOG) && fs.statSync(BOOT_LOG).size > 512 * 1024) fs.unlinkSync(BOOT_LOG); } catch (e) {}
blog(`===== start: v${app.getVersion()} / electron ${process.versions.electron} / ${process.platform} ${os.release()}${isMacOSTahoe() ? ' [Tahoe]' : ''} / sandboxOff=${process.env.ELECTRON_DISABLE_SANDBOX || '0'} / argv: ${process.argv.slice(1).join(' ')}`);

// ===== 单实例 — 防止僵尸进程堆积导致新窗口无法打开 =====
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  blog('Another instance already running → quit (focus the existing window)');
  app.quit();
} else {

app.on('second-instance', () => {
  blog('Second launch detected → show the existing window');
  if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); }
});

// ===== GPU 自动降级 — 在 GPU 进程崩溃的环境下改用软件渲染 =====
const GPU_FLAG = path.join(app.getPath('userData'), 'disable-gpu.flag');
let gpuDisabled = isMacOSTahoe();
if (gpuDisabled) blog('Tahoe: hardware acceleration disabled up front');
try {
  if (fs.existsSync(GPU_FLAG) || process.argv.includes('--disable-gpu')) {
    app.disableHardwareAcceleration();
    gpuDisabled = true;
    blog('Hardware acceleration disabled (flag/option)');
  }
} catch (e) {}

app.on('child-process-gone', (e, details) => {
  blog(`Child process gone: type=${details.type} reason=${details.reason} exitCode=${details.exitCode}`);
  if (details.type === 'GPU' && !gpuDisabled && (details.reason === 'crashed' || details.reason === 'abnormal-exit')) {
    try { fs.writeFileSync(GPU_FLAG, '1'); } catch (e2) {}
    blog('GPU crash detected → write fallback flag and restart');
    app.relaunch();
    app.exit(0);
  }
});

let win = null;
try {
  require('electron').ipcMain.on('moa:titlebar', (e, o) => {
    try { if (win && !win.isDestroyed() && process.platform !== 'darwin' && win.setTitleBarOverlay) win.setTitleBarOverlay({ color: o.color, symbolColor: o.symbol }); } catch (err) {}
  });
} catch (e) {}

function createWindow() {
  blog('enter createWindow');
  const iconPath = path.join(__dirname, 'build', 'icon.png');
  // 初始尺寸：工作区的 92%（最大 1680×1050）。不是全屏，但足够宽敞
  let W = 1680, H = 1050;
  try { const a = require('electron').screen.getPrimaryDisplay().workAreaSize; W = Math.min(1680, Math.round(a.width * 0.92)); H = Math.min(1050, Math.round(a.height * 0.92)); } catch (e) {}
  const isMac = process.platform === 'darwin';
  const winOpts = {
    width: W, height: H, minWidth: 1100, minHeight: 700,
    backgroundColor: '#f6f6f8',
    title: 'MOA Goods Maker',
    autoHideMenuBar: true,
    show: false, // 在 ready-to-show 时显式显示（避免白屏·幽灵窗口）
    // 自定义标题栏：页面顶部 38px 由应用绘制，只有窗口按钮（最小化·最大化·关闭）由系统叠加绘制
    titleBarStyle: isMac ? 'hiddenInset' : 'hidden',
    ...(isMac ? { trafficLightPosition: { x: 14, y: 12 } } : { titleBarOverlay: { color: '#ffffff', symbolColor: '#1f1f24', height: 38 } }),
    webPreferences: { contextIsolation: true, preload: path.join(__dirname, 'preload.js') }
  };
  try { if (fs.existsSync(iconPath) && process.platform !== 'darwin') winOpts.icon = iconPath; } catch (e) {}
  win = new BrowserWindow(winOpts);
  blog('BrowserWindow created');

  if (process.platform === 'darwin') {
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      { label: app.name, submenu: [{ role: 'about' }, { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }, { type: 'separator' }, { role: 'quit' }] },
      { label: 'Edit', submenu: [{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] },
      { label: 'Window', submenu: [{ role: 'minimize' }, { role: 'zoom' }, { role: 'togglefullscreen' }, { type: 'separator' }, { role: 'close' }] }
    ]));
  } else {
    Menu.setApplicationMenu(null);
  }

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url) || url.startsWith('mailto:')) shell.openExternal(url);
    return { action: 'deny' };
  });

  win.once('ready-to-show', () => {
    blog('ready-to-show → show window');
    win.show(); win.center(); win.focus();
  });
  win.webContents.on('did-finish-load', () => blog('Page loaded'));
  win.webContents.on('did-fail-load', (e, code, desc) => blog(`★ Page load failed: ${code} ${desc}`));
  win.webContents.on('render-process-gone', (e, details) => blog(`★ Renderer gone: ${details.reason}`));
  win.on('unresponsive', () => blog('★ Window unresponsive'));
  win.on('show', () => blog('Window shown (show event)'));

  blog('calling loadFile');
  win.loadFile(path.join(__dirname, 'app', 'index.html'));

  // 看门狗：15 秒内窗口未显示则强制显示，并提示日志位置
  setTimeout(() => {
    if (win && !win.isDestroyed() && !win.isVisible()) {
      blog('★ Window still hidden after 15s → force show');
      try { win.show(); win.center(); win.focus(); } catch (e) {}
      setTimeout(() => {
        if (win && !win.isDestroyed() && !win.isVisible()) {
          blog('★★ Force show failed too — the environment is blocking window creation');
          try {
            dialog.showErrorBox('MOA Goods Maker — window could not be shown',
              `The app started but could not show a window.\n\nA diagnostic log was saved here:\n${BOOT_LOG}\n\nPlease send this file to the developer (X @Modi_ing) so the cause can be found.\nAs a workaround you can use the web build (goods-dieline-maker.single.html).`);
          } catch (e) {}
        }
      }, 3000);
    }
  }, 15000);
}

function setupAutoUpdate() {
  if (process.platform !== 'win32') return;
  if (process.env.PORTABLE_EXECUTABLE_DIR) return;
  if (!app.isPackaged) return;
  let autoUpdater;
  try { ({ autoUpdater } = require('electron-updater')); } catch (e) { blog('electron-updater failed to load'); return; }
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('update-downloaded', async (info) => {
    blog(`Update downloaded: ${info.version}`);
    const r = await dialog.showMessageBox(win, {
      type: 'info', buttons: ['Restart now', 'Later'], defaultId: 0, cancelId: 1,
      title: 'Update ready',
      message: `MOA Goods Maker ${info.version} is ready 🍓`,
      detail: 'Restart now to open the new version. Choosing Later installs it automatically when you quit the app.'
    });
    if (r.response === 0) setImmediate(() => autoUpdater.quitAndInstall());
  });
  autoUpdater.on('error', () => {});
  setTimeout(() => { autoUpdater.checkForUpdates().catch(() => {}); }, 4000);
}

process.on('uncaughtException', (err) => {
  blog(`★ uncaughtException: ${err && err.stack || err}`);
  try { dialog.showErrorBox('MOA Goods Maker error', String(err && err.stack || err)); } catch (e) {}
});

app.whenReady().then(() => {
  blog('app ready');
  createWindow();
  setupAutoUpdate();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => {
  blog('All windows closed');
  if (process.platform !== 'darwin') app.quit();
});

} // gotLock
