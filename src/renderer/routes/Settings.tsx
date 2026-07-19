import React, { useState, useEffect } from 'react';

export default function Settings() {
  const [downloadDir, setDownloadDir] = useState('');
  const [maxDownload, setMaxDownload] = useState('0');
  const [maxUpload, setMaxUpload] = useState('0');
  const [maxPeers, setMaxPeers] = useState('50');
  const [theme, setTheme] = useState<'system' | 'dark' | 'light'>('system');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!window.api) return;
    Promise.all([
      window.api.settingsGet('download_dir'),
      window.api.settingsGet('max_download_speed'),
      window.api.settingsGet('max_upload_speed'),
      window.api.settingsGet('max_peers'),
      window.api.settingsGet('theme'),
    ]).then(([dd, md, mu, mp, th]) => {
      setDownloadDir(String(dd ?? ''));
      setMaxDownload(String(md ?? '0'));
      setMaxUpload(String(mu ?? '0'));
      setMaxPeers(String(mp ?? '50'));
      setTheme((th ?? 'system') as 'system' | 'dark' | 'light');
    });
  }, []);

  const pickDir = async () => {
    const path = await window.api.pickDownloadDir();
    if (path) setDownloadDir(path);
  };

  const save = async () => {
    setSaving(true);
    try {
      await window.api.settingsSet('download_dir', downloadDir);
      await window.api.settingsSet('max_download_speed', maxDownload);
      await window.api.settingsSet('max_upload_speed', maxUpload);
      await window.api.settingsSet('max_peers', maxPeers);
      await window.api.settingsSet('theme', theme);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ maxWidth: 720 }}>
      <h1>Settings</h1>

      <div className="settings-section">
        <h2>Storage</h2>
        <div className="settings-row">
          <div style={{ flex: 1 }}>
            <label className="label">Download directory</label>
            <input className="input" value={downloadDir} readOnly placeholder="No directory set" />
          </div>
          <button className="btn btn-secondary" onClick={pickDir}>Browse</button>
        </div>
      </div>

      <div className="settings-section">
        <h2>Network</h2>
        <div className="settings-row">
          <div style={{ flex: 1 }}>
            <label className="label">Max download speed (bytes/s, 0 = unlimited)</label>
            <input className="input" type="number" min={0} value={maxDownload} onChange={(e) => setMaxDownload(e.target.value)} />
          </div>
        </div>
        <div className="settings-row">
          <div style={{ flex: 1 }}>
            <label className="label">Max upload speed (bytes/s, 0 = unlimited)</label>
            <input className="input" type="number" min={0} value={maxUpload} onChange={(e) => setMaxUpload(e.target.value)} />
          </div>
        </div>
        <div className="settings-row">
          <div style={{ flex: 1 }}>
            <label className="label">Max peers</label>
            <input className="input" type="number" min={1} max={500} value={maxPeers} onChange={(e) => setMaxPeers(e.target.value)} />
          </div>
        </div>
      </div>

      <div className="settings-section">
        <h2>Appearance</h2>
        <div className="settings-row">
          <div style={{ flex: 1 }}>
            <label className="label">Theme</label>
            <select className="input" value={theme} onChange={(e) => setTheme(e.target.value as 'system' | 'dark' | 'light')}>
              <option value="system">System</option>
              <option value="dark">Dark</option>
              <option value="light">Light</option>
            </select>
          </div>
        </div>
      </div>

      <button className="btn btn-primary" onClick={save} disabled={saving}>
        {saving ? 'Saving...' : 'Save Settings'}
      </button>
    </div>
  );
}