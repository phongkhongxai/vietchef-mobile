const { execFileSync, spawn } = require('node:child_process');
const { existsSync } = require('node:fs');
const { homedir } = require('node:os');
const { join, relative, resolve } = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');

const project = resolve(__dirname, '..');
const packageId = 'com.thangcayep.vietchef';
const port = 8081;
const windows = process.platform === 'win32';
const defaultSdk = windows
  ? process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Android', 'Sdk')
  : join(homedir(), process.platform === 'darwin' ? 'Library/Android/sdk' : 'Android/Sdk');
const adbName = windows ? 'adb.exe' : 'adb';
const adb = [process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT, defaultSdk]
  .filter(Boolean)
  .map(sdk => join(sdk, 'platform-tools', adbName))
  .find(existsSync) ?? adbName;

function runAdb(...args) {
  return execFileSync(adb, args, { encoding: 'utf8', timeout: 15000, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

async function metroIsReady() {
  let response;
  try {
    response = await fetch(`http://127.0.0.1:${port}/status`, { signal: AbortSignal.timeout(1000) });
  } catch {
    return false;
  }
  const metroProject = response.headers.get('x-react-native-project-root');
  if (!response.ok || !metroProject || relative(project, metroProject) !== '') {
    throw new Error(`Cổng ${port} đang được tiến trình khác dùng. Hãy dừng tiến trình đó rồi chạy lại lệnh.`);
  }
  return (await response.text()).trim() === 'packager-status:running';
}

async function main() {
  if (runAdb('get-state') !== 'device') throw new Error('ADB chưa nhận điện thoại Android.');
  const installed = runAdb('shell', 'pm', 'list', 'packages', packageId);
  if (!installed.split(/\r?\n/).includes('package:' + packageId)) {
    throw new Error('Điện thoại chưa cài VietChef. Cài bản debug một lần bằng npx expo run:android --device.');
  }

  let metro;
  try {
    if (!(await metroIsReady())) {
      metro = spawn(process.execPath, [require.resolve('expo/bin/cli'), 'start', '--localhost', '--port', String(port)], {
        cwd: project,
        stdio: 'inherit',
      });
      for (let attempt = 0; !(await metroIsReady()); attempt += 1) {
        if (metro.exitCode !== null || metro.signalCode !== null || attempt === 60) {
          throw new Error('Metro chưa sẵn sàng trên cổng 8081. Hãy xem thông báo trong terminal.');
        }
        await delay(500);
      }
    }

    runAdb('reverse', `tcp:${port}`, `tcp:${port}`);
    const result = runAdb('shell', 'am', 'start', '-S', '-W', '-a', 'android.intent.action.MAIN',
      '-c', 'android.intent.category.LAUNCHER', '-n', packageId + '/.MainActivity');
    if (!result.includes('Status: ok')) throw new Error(result || 'Android không mở được VietChef.');
    console.log('Đã nối Metro qua USB và mở VietChef.');
  } catch (error) {
    metro?.kill();
    throw error;
  }
}

main().catch(error => {
  if (error.code === 'ENOENT') console.error('Không tìm thấy ADB. Kiểm tra Android SDK Platform-Tools.');
  else console.error(error.stderr?.trim() || error.message);
  process.exitCode = 1;
});
