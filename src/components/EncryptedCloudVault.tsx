import React, { useState } from 'react';
import {
  Cloud,
  Download,
  Fingerprint,
  KeyRound,
  Lock,
  Search,
  Trash2,
  Unlock,
  Upload,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { CloudSaveRecord, VaultAssetRecord } from '../types/rpg';
import {
  clearBiometricLock,
  decryptPayload,
  enrollBiometricOrPin,
  getBiometricStatus,
  getOrCreateDevicePassphrase,
  setCustomE2EPassphrase,
  verifyBiometricOrPin,
} from '../services/crypto';

interface EncryptedCloudVaultProps {
  user: User | null;
  isOnline: boolean;
  cloudSaves: CloudSaveRecord[];
  vaultAssets: VaultAssetRecord[];
  trainerName: string;
  onSignIn: () => void;
  onSaveToCloud: (slotName: string) => Promise<void>;
  onLoadCloudSave: (slot: CloudSaveRecord) => Promise<void>;
  onDeleteCloudSave: (saveId: string) => Promise<void>;
  onUploadVaultFile: (fileName: string, mimeType: string, content: string, category: VaultAssetRecord['category']) => Promise<void>;
  onDeleteVaultAsset: (assetId: string) => Promise<void>;
  onExportEncryptedBackup: () => Promise<void>;
}

export const EncryptedCloudVault: React.FC<EncryptedCloudVaultProps> = ({
  user,
  isOnline,
  cloudSaves,
  vaultAssets,
  trainerName,
  onSignIn,
  onSaveToCloud,
  onLoadCloudSave,
  onDeleteCloudSave,
  onUploadVaultFile,
  onDeleteVaultAsset,
  onExportEncryptedBackup,
}) => {
  const [slotName, setSlotName] = useState('Aurelia 3D Journey');
  const [passphraseInput, setPassphraseInput] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [vaultUnlocked, setVaultUnlocked] = useState(() => !getBiometricStatus().enrolled);
  const [biometricStatus, setBiometricStatus] = useState(() => getBiometricStatus());
  const [searchQuery, setSearchQuery] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSetPassphrase = (e: React.FormEvent) => {
    e.preventDefault();
    if (passphraseInput.trim().length < 6) {
      setStatusMsg('Encryption passphrase must be at least 6 characters.');
      return;
    }
    setCustomE2EPassphrase(passphraseInput);
    setPassphraseInput('');
    setStatusMsg('End-to-end AES-GCM-256 vault key updated.');
  };

  const handleEnrollBiometric = async () => {
    setBusy(true);
    try {
      const res = await enrollBiometricOrPin(trainerName, pinInput || '2501');
      setBiometricStatus(getBiometricStatus());
      setVaultUnlocked(true);
      setPinInput('');
      setStatusMsg(res.detail);
    } finally {
      setBusy(false);
    }
  };

  const handleUnlockVault = async () => {
    setBusy(true);
    try {
      const ok = await verifyBiometricOrPin(pinInput || undefined);
      if (ok) {
        setVaultUnlocked(true);
        setPinInput('');
        setStatusMsg('Biometric / Vault lock verified.');
      } else {
        setStatusMsg('Verification failed. Enter your fallback Vault PIN or retry passkey.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    if (file.size > 250000) {
      setStatusMsg('Please upload files under 250 KB for encrypted cloud vault storage.');
      return;
    }
    const text = await file.text();
    const category: VaultAssetRecord['category'] = file.name.endsWith('.json')
      ? 'save_backup'
      : file.name.endsWith('.csv')
        ? 'battle_log'
        : 'strategy_note';
    await onUploadVaultFile(file.name, file.type || 'text/plain', text, category);
    setStatusMsg(`Encrypted & uploaded ${file.name} to Vault.`);
  };

  const handleDownloadAsset = async (asset: VaultAssetRecord) => {
    try {
      const pass = getOrCreateDevicePassphrase(user?.uid);
      const plain = await decryptPayload(asset.encryptedContent, asset.iv, asset.salt, pass);
      const blob = new Blob([plain], { type: asset.mimeType || 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = asset.fileName;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setStatusMsg('Unable to decrypt this asset with the current passphrase.');
    }
  };

  const filteredSaves = cloudSaves.filter(
    (s) =>
      !searchQuery.trim() ||
      s.slotName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.zoneName.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredAssets = vaultAssets.filter(
    (a) =>
      !searchQuery.trim() ||
      a.fileName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      a.category.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Encrypted Cloud Sync & Trainer Vault
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Cross-platform progression protected by client-side AES-GCM-256 encryption and biometric lock.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onExportEncryptedBackup}
            className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export Encrypted JSON
          </button>
          {!user && (
            <button
              type="button"
              onClick={onSignIn}
              className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold whitespace-nowrap"
            >
              Sign In with Google
            </button>
          )}
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 px-4 py-2.5 text-xs text-amber-900 dark:text-amber-200">
          {statusMsg}
        </div>
      )}

      {/* Biometric & Encryption Security Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
              <Fingerprint className="w-4 h-4 text-red-600" />
              <span>Biometric & Vault Lock</span>
            </div>
            <span className="text-xs font-mono text-slate-500">
              {biometricStatus.enrolled ? (vaultUnlocked ? 'Unlocked' : 'Locked') : 'Not Enrolled'}
            </span>
          </div>

          {!biometricStatus.enrolled ? (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="password"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="Fallback Vault PIN (default 2501)"
                className="flex-1 min-w-[180px] h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
              />
              <button
                type="button"
                disabled={busy}
                onClick={handleEnrollBiometric}
                className="h-10 px-4 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
              >
                <Fingerprint className="w-3.5 h-3.5" />
                Enable Biometric Lock
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              {!vaultUnlocked ? (
                <>
                  <input
                    type="password"
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value)}
                    placeholder="Enter PIN or click Unlock for Passkey"
                    className="flex-1 min-w-[180px] h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleUnlockVault}
                    className="h-10 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    Unlock Vault
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setVaultUnlocked(false)}
                    className="h-9 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 text-slate-800 dark:text-slate-200"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    Lock Now
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      clearBiometricLock();
                      setBiometricStatus(getBiometricStatus());
                      setVaultUnlocked(true);
                    }}
                    className="h-9 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-400"
                  >
                    Reset Lock
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        <form
          onSubmit={handleSetPassphrase}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
              <KeyRound className="w-4 h-4 text-amber-500" />
              <span>End-to-End Encryption Key (AES-GCM-256)</span>
            </div>
            <span className="text-xs font-mono text-emerald-600 dark:text-emerald-400">PBKDF2 · 100k</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="password"
              value={passphraseInput}
              onChange={(e) => setPassphraseInput(e.target.value)}
              placeholder="Custom E2E passphrase (min 6 chars)..."
              className="flex-1 min-w-[180px] h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              className="h-10 px-4 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold whitespace-nowrap"
            >
              Set Key
            </button>
          </div>
        </form>
      </div>

      {/* Vault Locked Gate */}
      {!vaultUnlocked ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-3">
          <Lock className="w-8 h-8 text-red-600 mx-auto" />
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Trainer Vault Locked
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            Verify your biometric passkey or Vault PIN above to view and decrypt your cross-platform cloud saves and uploaded documents.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Search Bar across Cloud Saves & Assets */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search encrypted cloud saves, zones, or uploaded files..."
              className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Cloud Save Slots */}
            <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
                  <Cloud className="w-4 h-4 text-sky-500" />
                  <span>Real-Time Cloud Save Slots</span>
                </div>
                <span className="text-xs font-mono text-slate-500">
                  {isOnline ? 'Live Sync' : 'Offline Queue'}
                </span>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={48}
                  value={slotName}
                  onChange={(e) => setSlotName(e.target.value)}
                  className="flex-1 h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                  placeholder="Save slot label..."
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await onSaveToCloud(slotName || 'Main Journey');
                      setStatusMsg('Encrypted save synced!');
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="h-10 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold whitespace-nowrap"
                >
                  Save & Encrypt
                </button>
              </div>

              {!user ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Sign in with Google to synchronize encrypted saves across desktop, tablet, and mobile devices in real time. Local offline saves remain stored on this device.
                </p>
              ) : filteredSaves.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No cloud saves yet. Click “Save & Encrypt” to create your first synced slot.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {filteredSaves.map((slot) => (
                    <div
                      key={slot.saveId}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                          {slot.slotName}
                        </p>
                        <p className="text-[11px] text-slate-500 font-mono truncate">
                          {slot.zoneName} · {slot.badgesCount} Badges · AES-256
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onLoadCloudSave(slot)}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold"
                        >
                          Load
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteCloudSave(slot.saveId)}
                          aria-label="Delete cloud save"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Drag-and-Drop Encrypted File Upload */}
            <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Encrypted Document & Backup Vault
                </h3>
                <span className="text-xs font-mono text-slate-500">{filteredAssets.length} files</span>
              </div>

              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  handleFiles(e.dataTransfer.files);
                }}
                className={`block border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-colors ${
                  isDragging
                    ? 'border-red-600 bg-red-50/50 dark:bg-red-950/30'
                    : 'border-slate-300 dark:border-slate-700 hover:border-slate-400'
                }`}
              >
                <input
                  type="file"
                  accept=".json,.txt,.csv,.md"
                  className="hidden"
                  onChange={(e) => handleFiles(e.target.files)}
                />
                <Upload className="w-6 h-6 text-slate-400 mx-auto mb-2" />
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Drag & drop save backups, battle logs, or strategy notes
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  Encrypted client-side with AES-GCM-256 before cloud storage (.json, .csv, .txt, .md)
                </p>
              </label>

              {filteredAssets.length > 0 && (
                <div className="space-y-2">
                  {filteredAssets.map((asset) => (
                    <div
                      key={asset.assetId}
                      className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {asset.fileName}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500">
                          {asset.category} · {(asset.byteSize / 1024).toFixed(1)} KB
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleDownloadAsset(asset)}
                          aria-label="Decrypt and download"
                          className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteVaultAsset(asset.assetId)}
                          aria-label="Delete vault asset"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
