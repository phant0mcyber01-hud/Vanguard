const { app, shell } = require('electron');
const { spawn } = require('child_process');
const fs = require('fs');
const https = require('https');
const path = require('path');

const GITHUB_OWNER = 'phant0mcyber01-hud';
const GITHUB_REPO = 'Vanguard';
const RELEASES_API = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;
const RELEASES_PAGE = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases`;
const RELEASES_LATEST_URL = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;

function parseSemver(raw) {
  const clean = String(raw || '')
    .trim()
    .replace(/^v/i, '')
    .split('-')[0];
  const parts = clean.split('.').map((n) => parseInt(n, 10) || 0);
  return [parts[0] || 0, parts[1] || 0, parts[2] || 0];
}

function isVersionNewer(candidate, current) {
  const a = parseSemver(candidate);
  const b = parseSemver(current);
  for (let i = 0; i < 3; i += 1) {
    if (a[i] > b[i]) return true;
    if (a[i] < b[i]) return false;
  }
  return false;
}

function fetchText(url, { followRedirects = true, accept = '*/*' } = {}, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (redirects > 6) {
      reject(new Error('Too many redirects'));
      return;
    }
    const req = https.get(
      url,
      {
        headers: {
          'User-Agent': `VanguardStudio/${app ? app.getVersion() : '2.2.5'}`,
          Accept: accept,
        },
        timeout: 12000,
      },
      (res) => {
        const status = res.statusCode || 0;
        if (followRedirects && [301, 302, 303, 307, 308].includes(status) && res.headers.location) {
          res.resume();
          const nextUrl = res.headers.location.startsWith('http')
            ? res.headers.location
            : new URL(res.headers.location, url).toString();
          fetchText(nextUrl, { followRedirects, accept }, redirects + 1)
            .then(resolve)
            .catch(reject);
          return;
        }
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          body += chunk;
        });
        res.on('end', () => {
          resolve({
            status,
            url,
            location: res.headers.location || null,
            body,
          });
        });
      },
    );
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy(new Error('Update check timed out'));
    });
  });
}

async function fetchJson(url) {
  const res = await fetchText(url, {
    followRedirects: true,
    accept: 'application/vnd.github+json',
  });
  if (res.status === 404) return null;
  if (!res.status || res.status >= 400) {
    throw new Error(`GitHub API HTTP ${res.status}`);
  }
  return JSON.parse(res.body);
}

async function fetchLatestReleaseWithoutApiLimit() {
  // 1) Resolve /releases/latest redirect to /releases/tag/vX.Y.Z (zero API rate limits)
  const latestRes = await fetchText(RELEASES_LATEST_URL, { followRedirects: false });
  const loc = latestRes.location || '';
  const tagMatch = loc.match(/\/releases\/tag\/([^/?#]+)/i);
  if (!tagMatch) {
    return null;
  }
  const tagName = decodeURIComponent(tagMatch[1]);
  const htmlUrl = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/tag/${encodeURIComponent(tagName)}`;

  // 2) Fetch exact downloadable asset list from expanded_assets HTML (also zero API rate limits)
  const assetsUrl = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/expanded_assets/${encodeURIComponent(tagName)}`;
  const assetsRes = await fetchText(assetsUrl, { followRedirects: true });
  const assets = [];
  if (assetsRes.status === 200 && assetsRes.body) {
    const escapedTag = tagName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`releases/download/${escapedTag}/([^<>?\\s"']+)`, 'g');
    const seen = new Set();
    let m;
    while ((m = re.exec(assetsRes.body)) !== null) {
      const encodedName = m[1];
      const name = decodeURIComponent(encodedName);
      if (seen.has(name)) continue;
      seen.add(name);
      assets.push({
        name,
        browser_download_url: `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/download/${encodeURIComponent(tagName)}/${encodedName}`,
        size: 0,
      });
    }
  }

  // 3) Best-effort read byte size from latest*.yml (still zero API rate limits)
  const ymlName =
    process.platform === 'darwin'
      ? 'latest-mac.yml'
      : process.platform === 'linux'
        ? 'latest-linux.yml'
        : 'latest.yml';
  try {
    const ymlUrl = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/download/${encodeURIComponent(tagName)}/${ymlName}`;
    const ymlRes = await fetchText(ymlUrl, { followRedirects: true });
    if (ymlRes.status === 200 && ymlRes.body) {
      const sizeMatch = ymlRes.body.match(/size:\s*(\d+)/);
      if (sizeMatch) {
        const parsedSize = parseInt(sizeMatch[1], 10) || 0;
        const picked = pickPlatformAsset(assets);
        if (picked && parsedSize > 0) {
          picked.size = parsedSize;
        }
      }
    }
  } catch (_) {}

  return {
    tag_name: tagName,
    html_url: htmlUrl,
    body: null,
    assets,
  };
}

function pickPlatformAsset(assets) {
  if (!Array.isArray(assets) || assets.length === 0) return null;
  const plat = process.platform;
  const arch = process.arch;

  if (plat === 'win32') {
    return (
      assets.find((a) => /setup.*\.exe$/i.test(a.name)) ||
      assets.find((a) => /\.exe$/i.test(a.name)) ||
      null
    );
  }
  if (plat === 'darwin') {
    if (arch === 'arm64') {
      return (
        assets.find((a) => /arm64.*\.dmg$/i.test(a.name)) ||
        assets.find((a) => /\.dmg$/i.test(a.name)) ||
        null
      );
    }
    return (
      assets.find((a) => /x64.*\.dmg$/i.test(a.name)) ||
      assets.find((a) => /\.dmg$/i.test(a.name)) ||
      null
    );
  }
  // Linux
  return (
    assets.find((a) => /\.AppImage$/i.test(a.name)) ||
    assets.find((a) => /\.deb$/i.test(a.name)) ||
    null
  );
}

function downloadFileWithProgress(url, destPath, onProgress, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (redirects > 6) {
      reject(new Error('Too many redirects while downloading update'));
      return;
    }

    const req = https.get(
      url,
      {
        headers: { 'User-Agent': `VanguardStudio/${app.getVersion()}` },
        timeout: 30000,
      },
      (res) => {
        if (
          res.statusCode &&
          [301, 302, 303, 307, 308].includes(res.statusCode) &&
          res.headers.location
        ) {
          res.resume();
          downloadFileWithProgress(res.headers.location, destPath, onProgress, redirects + 1)
            .then(resolve)
            .catch(reject);
          return;
        }

        if (res.statusCode !== 200) {
          res.resume();
          reject(new Error(`Download failed with HTTP ${res.statusCode}`));
          return;
        }

        const totalBytes = parseInt(res.headers['content-length'] || '0', 10) || 0;
        let receivedBytes = 0;
        const out = fs.createWriteStream(destPath);

        res.on('data', (chunk) => {
          receivedBytes += chunk.length;
          if (totalBytes > 0) {
            const pct = Math.min(99, Math.round((receivedBytes / totalBytes) * 100));
            onProgress(pct, receivedBytes, totalBytes);
          }
        });

        res.pipe(out);

        out.on('finish', () => {
          out.close(() => {
            onProgress(100, receivedBytes, totalBytes || receivedBytes);
            resolve(destPath);
          });
        });

        out.on('error', (err) => {
          try {
            fs.unlinkSync(destPath);
          } catch (_) {}
          reject(err);
        });
      },
    );

    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy(new Error('Update download timed out'));
    });
  });
}

function createUpdater(emitStatus, onBeforeInstall) {
  let state = {
    status: 'idle', // idle | checking | up-to-date | available | downloading | downloaded | error
    currentVersion: app.getVersion(),
    latestVersion: null,
    releaseNotes: null,
    releaseUrl: RELEASES_PAGE,
    assetName: null,
    assetUrl: null,
    assetSize: 0,
    downloadedPath: null,
    progress: 0,
    error: null,
    checkedAt: null,
  };

  const setState = (patch) => {
    state = { ...state, ...patch };
    emitStatus(state);
    return state;
  };

  async function checkForUpdates() {
    if (state.status === 'downloading') return state;
    setState({ status: 'checking', error: null });

    try {
      // Primary: direct GitHub Releases redirect + expanded_assets (never hits API 403 rate limits)
      let release = await fetchLatestReleaseWithoutApiLimit();
      if (!release || !release.tag_name) {
        release = await fetchJson(RELEASES_API);
      }
      const checkedAt = new Date().toISOString();

      if (!release || !release.tag_name) {
        return setState({
          status: 'up-to-date',
          latestVersion: app.getVersion(),
          checkedAt,
        });
      }

      const latestVersion = String(release.tag_name).replace(/^v/i, '');
      const hasUpdate = isVersionNewer(latestVersion, app.getVersion());

      if (!hasUpdate) {
        return setState({
          status: 'up-to-date',
          latestVersion,
          releaseUrl: release.html_url || RELEASES_PAGE,
          checkedAt,
        });
      }

      const asset = pickPlatformAsset(release.assets);
      return setState({
        status: 'available',
        latestVersion,
        releaseNotes: (release.body || '').slice(0, 1200) || null,
        releaseUrl: release.html_url || RELEASES_PAGE,
        assetName: asset ? asset.name : null,
        assetUrl: asset ? asset.browser_download_url : null,
        assetSize: asset ? asset.size || 0 : 0,
        progress: 0,
        downloadedPath: null,
        checkedAt,
      });
    } catch (err) {
      return setState({
        status: 'error',
        error: err instanceof Error ? err.message : 'Unable to check for updates',
        checkedAt: new Date().toISOString(),
      });
    }
  }

  async function downloadAndInstallUpdate() {
    if (state.status === 'downloading') return state;

    // If installer is already downloaded, launch it immediately
    if (state.status === 'downloaded' && state.downloadedPath && fs.existsSync(state.downloadedPath)) {
      return launchInstaller(state.downloadedPath);
    }

    // If the release has no matching binary asset yet, open the GitHub Releases page
    if (!state.assetUrl || !state.assetName) {
      await shell.openExternal(state.releaseUrl || RELEASES_PAGE);
      return state;
    }

    const updateDir = path.join(app.getPath('temp'), 'vanguard-studio-updates');
    fs.mkdirSync(updateDir, { recursive: true });
    const safeName = path.basename(state.assetName).replace(/[^A-Za-z0-9._ -]/g, '_');
    const destPath = path.join(updateDir, safeName);

    setState({ status: 'downloading', progress: 0, error: null });

    try {
      await downloadFileWithProgress(state.assetUrl, destPath, (pct) => {
        setState({ status: 'downloading', progress: pct });
      });

      setState({
        status: 'downloaded',
        progress: 100,
        downloadedPath: destPath,
      });

      return await launchInstaller(destPath);
    } catch (err) {
      return setState({
        status: 'error',
        error: err instanceof Error ? err.message : 'Failed to download update',
      });
    }
  }

  async function launchInstaller(installerPath) {
    setState({ status: 'installing', progress: 100 });

    if (typeof onBeforeInstall === 'function') {
      onBeforeInstall();
    }

    if (process.platform === 'win32' && /\.exe$/i.test(installerPath)) {
      // Wait briefly so embedded vanguard-backend.exe releases file handles before silent overwrite
      await new Promise((resolve) => setTimeout(resolve, 350));

      const isNsisSetup = /setup/i.test(path.basename(installerPath));
      // /S = completely silent (no white NSIS wizard), --updated = preserve user data/dir, --force-run = auto-relaunch Vanguard Studio
      const args = isNsisSetup ? ['/S', '--updated', '--force-run'] : [];

      const child = spawn(installerPath, args, {
        detached: true,
        stdio: 'ignore',
        shell: false,
        windowsHide: true,
      });
      child.unref();
      setTimeout(() => {
        app.quit();
      }, 250);
      return state;
    }

    // macOS (.dmg) / Linux (.AppImage, .deb)
    if (process.platform === 'linux' && /\.AppImage$/i.test(installerPath)) {
      try {
        fs.chmodSync(installerPath, 0o755);
      } catch (_) {}
    }
    const openErr = await shell.openPath(installerPath);
    if (openErr) {
      shell.showItemInFolder(installerPath);
    }
    return state;
  }

  return {
    getState: () => state,
    checkForUpdates,
    downloadAndInstallUpdate,
  };
}

module.exports = {
  createUpdater,
  parseSemver,
  isVersionNewer,
  fetchLatestReleaseWithoutApiLimit,
  pickPlatformAsset,
};
