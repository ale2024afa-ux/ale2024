import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import {
  Download,
  Smartphone,
  CheckCircle,
  AlertTriangle,
  ChevronRight,
  Shield,
  Zap,
  TrendingUp,
  Clock,
  Star,
  Loader2
} from 'lucide-react';

export function DownloadPage() {
  const { isAdmin } = useAuth();
  const [apkSettings, setApkSettings] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState({
    version: '',
    downloadUrl: '',
    changelog: '',
    forceUpdate: false
  });

  useEffect(() => {
    fetchApkSettings();
  }, []);

  const fetchApkSettings = async () => {
    const { data } = await supabase
      .from('apk_settings')
      .select('*')
      .maybeSingle();

    if (data) {
      setApkSettings(data);
      setEditForm({
        version: data.version,
        downloadUrl: data.download_url,
        changelog: data.changelog || '',
        forceUpdate: data.force_update
      });
    }
    setLoading(false);
  };

  const handleUpdateSettings = async () => {
    if (!apkSettings) return;

    setError(null);

    const { error } = await supabase
      .from('apk_settings')
      .update({
        version: editForm.version,
        download_url: editForm.downloadUrl,
        changelog: editForm.changelog,
        force_update: editForm.forceUpdate
      })
      .eq('id', apkSettings.id);

    if (error) {
      setError(error.message);
    } else {
      setSuccess('Download settings updated successfully');
      setEditing(false);
      fetchApkSettings();
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-96">
        <Loader2 className="w-12 h-12 text-emerald-500 animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto">
      <div className="text-center mb-12">
        <div className="inline-flex items-center justify-center w-20 h-20 bg-gradient-to-br from-emerald-500 to-cyan-500 rounded-3xl mb-6">
          <Download className="w-10 h-10 text-white" />
        </div>
        <h1 className="text-3xl font-bold text-white mb-3">Download SwiftTrade</h1>
        <p className="text-slate-400 max-w-md mx-auto">
          Get the mobile app for the best trading experience. Available for Android devices.
        </p>
      </div>

      {error && (
        <div className="mb-6 p-4 bg-red-500/10 border border-red-500/30 rounded-xl flex items-center gap-3">
          <AlertTriangle className="w-5 h-5 text-red-400" />
          <p className="text-red-300">{error}</p>
        </div>
      )}

      {success && (
        <div className="mb-6 p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-xl flex items-center gap-3">
          <CheckCircle className="w-5 h-5 text-emerald-400" />
          <p className="text-emerald-300">{success}</p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Download Card */}
        <div className="bg-slate-800/50 border border-slate-700/50 rounded-2xl overflow-hidden">
          <div className="p-8 bg-gradient-to-br from-emerald-500/10 via-cyan-500/10 to-emerald-500/10">
            <div className="flex items-center gap-4 mb-6">
              <div className="w-16 h-16 bg-gradient-to-br from-emerald-500 to-cyan-500 rounded-2xl flex items-center justify-center">
                <Smartphone className="w-8 h-8 text-white" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-white">SwiftTrade App</h3>
                <p className="text-slate-400">Version {apkSettings?.version || '1.0.0'}</p>
              </div>
            </div>

            <div className="space-y-3 mb-6">
              <div className="flex items-center gap-3 text-slate-300">
                <Shield className="w-5 h-5 text-emerald-400" />
                <span>Secure & Encrypted</span>
              </div>
              <div className="flex items-center gap-3 text-slate-300">
                <Zap className="w-5 h-5 text-emerald-400" />
                <span>Lightning Fast Trading</span>
              </div>
              <div className="flex items-center gap-3 text-slate-300">
                <TrendingUp className="w-5 h-5 text-emerald-400" />
                <span>Real-time Market Data</span>
              </div>
              <div className="flex items-center gap-3 text-slate-300">
                <Clock className="w-5 h-5 text-emerald-400" />
                <span>24/7 Trading Access</span>
              </div>
            </div>

            <button
              onClick={() => {
                if (apkSettings?.download_url) {
                  window.open(apkSettings.download_url, '_blank');
                } else {
                  alert('Download link not available yet');
                }
              }}
              disabled={!apkSettings?.download_url}
              className="w-full py-4 bg-gradient-to-r from-emerald-500 to-cyan-500 text-white font-semibold rounded-xl hover:from-emerald-600 hover:to-cyan-600 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <Download className="w-5 h-5" />
              Download APK
            </button>

            {apkSettings?.force_update && (
              <p className="mt-4 text-amber-400 text-sm text-center">
                This update is required. Please update to continue.
              </p>
            )}
          </div>

          {/* Changelog */}
          {apkSettings?.changelog && (
            <div className="p-6 border-t border-slate-700/50">
              <h4 className="text-white font-medium mb-3">What's New</h4>
              <pre className="text-slate-400 text-sm whitespace-pre-wrap">{apkSettings.changelog}</pre>
            </div>
          )}
        </div>

        {/* Admin Settings */}
        {isAdmin && (
          <div className="bg-slate-800/50 border border-slate-700/50 rounded-2xl p-6">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-semibold text-white">Admin Settings</h3>
              {!editing && (
                <button
                  onClick={() => setEditing(true)}
                  className="px-3 py-1.5 bg-slate-700 text-slate-300 rounded-lg hover:bg-slate-600 transition-colors text-sm"
                >
                  Edit
                </button>
              )}
            </div>

            {!editing ? (
              <div className="space-y-4">
                <div className="p-4 bg-slate-900/50 rounded-lg">
                  <p className="text-slate-400 text-sm">Version</p>
                  <p className="text-white font-medium">{apkSettings?.version}</p>
                </div>
                <div className="p-4 bg-slate-900/50 rounded-lg">
                  <p className="text-slate-400 text-sm">Download URL</p>
                  <p className="text-white font-mono text-sm truncate">{apkSettings?.download_url || 'Not set'}</p>
                </div>
                <div className="p-4 bg-slate-900/50 rounded-lg">
                  <p className="text-slate-400 text-sm">Force Update</p>
                  <p className={`font-medium ${apkSettings?.force_update ? 'text-amber-400' : 'text-slate-300'}`}>
                    {apkSettings?.force_update ? 'Enabled' : 'Disabled'}
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <label className="text-slate-400 text-sm mb-2 block">Version</label>
                  <input
                    type="text"
                    value={editForm.version}
                    onChange={(e) => setEditForm({ ...editForm, version: e.target.value })}
                    className="w-full px-4 py-3 bg-slate-900/50 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                    placeholder="1.0.0"
                  />
                </div>

                <div>
                  <label className="text-slate-400 text-sm mb-2 block">Download URL</label>
                  <input
                    type="url"
                    value={editForm.downloadUrl}
                    onChange={(e) => setEditForm({ ...editForm, downloadUrl: e.target.value })}
                    className="w-full px-4 py-3 bg-slate-900/50 border border-slate-600 rounded-lg text-white font-mono text-sm placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                    placeholder="https://example.com/swifttrade.apk"
                  />
                </div>

                <div>
                  <label className="text-slate-400 text-sm mb-2 block">Changelog</label>
                  <textarea
                    value={editForm.changelog}
                    onChange={(e) => setEditForm({ ...editForm, changelog: e.target.value })}
                    className="w-full px-4 py-3 bg-slate-900/50 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 min-h-32"
                    placeholder="- Bug fixes&#10;- New features..."
                  />
                </div>

                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={editForm.forceUpdate}
                    onChange={(e) => setEditForm({ ...editForm, forceUpdate: e.target.checked })}
                    className="w-4 h-4 rounded bg-slate-700 border-slate-600 text-emerald-500 focus:ring-emerald-500"
                  />
                  <span className="text-slate-300">Require force update</span>
                </div>

                <div className="flex gap-3">
                  <button
                    onClick={() => setEditing(false)}
                    className="flex-1 py-3 bg-slate-700 text-white rounded-lg hover:bg-slate-600 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleUpdateSettings}
                    className="flex-1 py-3 bg-gradient-to-r from-emerald-500 to-cyan-500 text-white font-semibold rounded-lg hover:from-emerald-600 hover:to-cyan-600 transition-all"
                  >
                    Save Changes
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Installation Guide */}
        {!isAdmin && (
          <div className="bg-slate-800/50 border border-slate-700/50 rounded-2xl p-6">
            <h3 className="text-lg font-semibold text-white mb-6">Installation Guide</h3>

            <div className="space-y-4">
              <div className="flex gap-4">
                <div className="w-8 h-8 bg-emerald-500/20 rounded-lg flex items-center justify-center flex-shrink-0">
                  <span className="text-emerald-400 font-bold">1</span>
                </div>
                <div>
                  <p className="text-white font-medium">Download the APK</p>
                  <p className="text-slate-400 text-sm">Tap the download button above to get the latest version</p>
                </div>
              </div>

              <div className="flex gap-4">
                <div className="w-8 h-8 bg-emerald-500/20 rounded-lg flex items-center justify-center flex-shrink-0">
                  <span className="text-emerald-400 font-bold">2</span>
                </div>
                <div>
                  <p className="text-white font-medium">Enable Unknown Sources</p>
                  <p className="text-slate-400 text-sm">Go to Settings {'>'} Security {'>'} Enable "Unknown Sources"</p>
                </div>
              </div>

              <div className="flex gap-4">
                <div className="w-8 h-8 bg-emerald-500/20 rounded-lg flex items-center justify-center flex-shrink-0">
                  <span className="text-emerald-400 font-bold">3</span>
                </div>
                <div>
                  <p className="text-white font-medium">Install the App</p>
                  <p className="text-slate-400 text-sm">Open the downloaded APK file and tap Install</p>
                </div>
              </div>

              <div className="flex gap-4">
                <div className="w-8 h-8 bg-emerald-500/20 rounded-lg flex items-center justify-center flex-shrink-0">
                  <span className="text-emerald-400 font-bold">4</span>
                </div>
                <div>
                  <p className="text-white font-medium">Start Trading</p>
                  <p className="text-slate-400 text-sm">Launch SwiftTrade and log in with your account</p>
                </div>
              </div>
            </div>

            <div className="mt-6 p-4 bg-amber-500/10 border border-amber-500/30 rounded-lg">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-400 mt-0.5" />
                <div>
                  <p className="text-amber-300 font-medium text-sm">Security Notice</p>
                  <p className="text-slate-400 text-xs mt-1">
                    Only download SwiftTrade from this official page. We never ask for your password via email or SMS.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
