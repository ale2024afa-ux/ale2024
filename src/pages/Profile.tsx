import { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase, KycDocument } from '../lib/supabase';
import {
  User,
  Mail,
  Shield,
  Upload,
  CheckCircle,
  AlertTriangle,
  Loader2,
  Camera,
  FileText,
  Image,
  CreditCard
} from 'lucide-react';

const KYC_DOCS = [
  { type: 'national_id', label: 'National ID / Passport', icon: CreditCard },
  { type: 'selfie', label: 'Selfie with ID', icon: Camera }
];

const AVATAR_OPTIONS = [
  'https://images.pexels.com/photos/220453/pexels-photo-220453.jpeg?auto=compress&cs=tinysrgb&w=150',
  'https://images.pexels.com/photos/774909/pexels-photo-774909.jpeg?auto=compress&cs=tinysrgb&w=150',
  'https://images.pexels.com/photos/1239291/pexels-photo-1239291.jpeg?auto=compress&cs=tinysrgb&w=150',
  'https://images.pexels.com/photos/1181686/pexels-photo-1181686.jpeg?auto=compress&cs=tinysrgb&w=150',
  'https://images.pexels.com/photos/1222271/pexels-photo-1222271.jpeg?auto=compress&cs=tinysrgb&w=150',
  'https://images.pexels.com/photos/1681010/pexels-photo-1681010.jpeg?auto=compress&cs=tinysrgb&w=150',
  'https://images.pexels.com/photos/428364/pexels-photo-428364.jpeg?auto=compress&cs=tinysrgb&w=150',
  'https://images.pexels.com/photos/4926674/pexels-photo-4926674.jpeg?auto=compress&cs=tinysrgb&w=150'
];

export function Profile() {
  const { user, profile, refreshProfile } = useAuth();
  const [username, setUsername] = useState(profile?.username || '');
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatar_url || '');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // KYC state
  const [kycDocuments, setKycDocuments] = useState<KycDocument[]>([]);
  const [kycStatus, setKycStatus] = useState<'pending' | 'approved' | 'rejected' | 'none'>('none');
  const [uploadingDoc, setUploadingDoc] = useState<string | null>(null);
  const [showKycForm, setShowKycForm] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (profile) {
      setUsername(profile.username || '');
      setAvatarUrl(profile.avatar_url || '');
    }
  }, [profile]);

  useEffect(() => {
    if (user) {
      fetchKycDocuments();
    }
  }, [user]);

  const fetchKycDocuments = async () => {
    if (!user) return;

    const { data } = await supabase
      .from('kyc_documents')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (data && data.length > 0) {
      setKycDocuments(data);

      const approved = data.filter(d => d.status === 'approved').length;
      const rejected = data.filter(d => d.status === 'rejected').length;
      const pending = data.filter(d => d.status === 'pending').length;

      if (approved === KYC_DOCS.length) {
        setKycStatus('approved');
      } else if (pending > 0) {
        setKycStatus('pending');
      } else if (rejected > 0 && pending === 0) {
        setKycStatus('rejected');
      }
    }
  };

  const handleUpdateProfile = async () => {
    if (!user || !profile) return;

    setLoading(true);
    setError(null);

    try {
      await supabase.from('profiles').update({
        username: username || null,
        avatar_url: avatarUrl || null,
        updated_at: new Date().toISOString()
      }).eq('user_id', user.id);

      refreshProfile();
      setSuccess('Profile updated successfully');
    } catch (err) {
      setError('Failed to update profile');
    }

    setLoading(false);
  };

  const handleKycUpload = async (docType: string) => {
    if (!user) return;

    setUploadingDoc(docType);

    // Simulate upload - in production, you'd use actual file upload
    const demoUrl = `https://demo-kyc-docs.example.com/${docType}-${Date.now()}.jpg`;

    await supabase.from('kyc_documents').insert({
      user_id: user.id,
      document_type: docType,
      document_url: demoUrl,
      status: 'pending'
    });

    await fetchKycDocuments();
    setUploadingDoc(null);
    setSuccess(`Document uploaded successfully`);

    // Clear success after 3 seconds
    setTimeout(() => setSuccess(null), 3000);
  };

  const isKycComplete = profile?.kyc_verified || kycStatus === 'approved';

  return (
    <div className="space-y-6 pb-8">
      <h1 className="text-2xl font-bold text-white">Profile Settings</h1>

      {error && (
        <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-xl flex items-center gap-3">
          <AlertTriangle className="w-5 h-5 text-red-400" />
          <p className="text-red-300">{error}</p>
        </div>
      )}

      {success && (
        <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-xl flex items-center gap-3">
          <CheckCircle className="w-5 h-5 text-emerald-400" />
          <p className="text-emerald-300">{success}</p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Profile Info */}
        <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-white mb-6">Personal Information</h2>

          {/* Avatar Section */}
          <div className="flex items-center gap-6 mb-6">
            <div className="relative">
              <div className="w-24 h-24 rounded-full bg-gradient-to-br from-emerald-500 to-cyan-500 flex items-center justify-center overflow-hidden border-4 border-slate-700">
                {avatarUrl ? (
                  <img src={avatarUrl} alt="Avatar" className="w-full h-full object-cover" />
                ) : (
                  <User className="w-10 h-10 text-white" />
                )}
              </div>
            </div>

            <div className="flex-1">
              <p className="text-white font-medium mb-3">{profile?.username || 'Set your username'}</p>
              <p className="text-slate-400 text-sm mb-4">{user?.email}</p>

              <div>
                <p className="text-slate-400 text-xs mb-2">Choose Avatar</p>
                <div className="flex flex-wrap gap-2">
                  {AVATAR_OPTIONS.map((url, i) => (
                    <button
                      key={i}
                      onClick={() => {
                        setAvatarUrl(url);
                        setError(null);
                      }}
                      className={`w-12 h-12 rounded-full overflow-hidden border-2 transition-all ${avatarUrl === url ? 'border-emerald-500 ring-2 ring-emerald-500/30' : 'border-slate-600 hover:border-slate-500'}`}
                    >
                      <img src={url} alt={`Avatar ${i + 1}`} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Username */}
          <div className="mb-6">
            <label className="text-slate-400 text-sm mb-2 block">Username</label>
            <div className="relative">
              <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full pl-12 pr-4 py-3 bg-slate-900/50 border border-slate-600 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                placeholder="Enter username"
              />
            </div>
          </div>

          {/* Email (readonly) */}
          <div className="mb-6">
            <label className="text-slate-400 text-sm mb-2 block">Email</label>
            <div className="relative">
              <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
              <input
                type="email"
                value={user?.email || ''}
                readOnly
                className="w-full pl-12 pr-4 py-3 bg-slate-900/30 border border-slate-700 rounded-xl text-slate-400 cursor-not-allowed"
              />
            </div>
          </div>

          <button
            onClick={handleUpdateProfile}
            disabled={loading}
            className="w-full py-3 bg-gradient-to-r from-emerald-500 to-cyan-500 text-white font-semibold rounded-xl hover:from-emerald-600 hover:to-cyan-600 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Save Changes'}
          </button>
        </div>

        {/* KYC Verification */}
        <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-6">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-lg font-semibold text-white">KYC Verification</h2>
            <span className={`px-3 py-1 rounded-full text-xs font-medium ${isKycComplete ? 'bg-emerald-500/20 text-emerald-400' :
                kycStatus === 'pending' ? 'bg-amber-500/20 text-amber-400' :
                  kycStatus === 'rejected' ? 'bg-red-500/20 text-red-400' :
                    'bg-slate-500/20 text-slate-400'
              }`}>
              {isKycComplete ? 'Verified' :
                kycStatus === 'pending' ? 'Pending Review' :
                  kycStatus === 'rejected' ? 'Rejected' :
                    'Not Verified'}
            </span>
          </div>

          <div className={`p-4 rounded-xl mb-6 ${isKycComplete ? 'bg-emerald-500/10 border border-emerald-500/30' : 'bg-amber-500/10 border border-amber-500/30'}`}>
            <div className="flex items-start gap-3">
              <Shield className={`w-5 h-5 mt-0.5 ${isKycComplete ? 'text-emerald-400' : 'text-amber-400'}`} />
              <div>
                <p className={`font-medium ${isKycComplete ? 'text-emerald-300' : 'text-amber-300'}`}>
                  {isKycComplete ? 'Account Verified' : 'Verification Required'}
                </p>
                <p className="text-sm text-slate-400 mt-1">
                  {isKycComplete
                    ? 'Your account is verified. You can now make withdrawals.'
                    : 'Complete KYC verification to enable withdrawals and access all features.'}
                </p>
              </div>
            </div>
          </div>

          {isKycComplete ? (
            <div className="space-y-4">
              {KYC_DOCS.map((doc) => {
                const uploaded = kycDocuments.find(d => d.document_type === doc.type);
                return (
                  <div key={doc.type} className="flex items-center justify-between p-4 bg-slate-900/50 rounded-lg border border-slate-700/50">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-emerald-500/20 rounded-lg flex items-center justify-center">
                        <CheckCircle className="w-5 h-5 text-emerald-400" />
                      </div>
                      <p className="text-white">{doc.label}</p>
                    </div>
                    <span className="text-emerald-400 text-sm font-medium">Verified</span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-4">
              {KYC_DOCS.map((doc) => {
                const uploaded = kycDocuments.find(d => d.document_type === doc.type);
                const isUploading = uploadingDoc === doc.type;

                return (
                  <div key={doc.type} className="flex items-center justify-between p-4 bg-slate-900/50 rounded-lg border border-slate-700/50">
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${uploaded ? 'bg-emerald-500/20' : 'bg-slate-700'}`}>
                        <doc.icon className={`w-5 h-5 ${uploaded ? 'text-emerald-400' : 'text-slate-400'}`} />
                      </div>
                      <div>
                        <p className="text-white">{doc.label}</p>
                        {uploaded && (
                          <p className={`text-xs ${uploaded.status === 'pending' ? 'text-amber-400' : 'text-emerald-400'}`}>
                            {uploaded.status === 'pending' ? 'Under Review' : 'Approved'}
                          </p>
                        )}
                      </div>
                    </div>

                    <button
                      onClick={() => handleKycUpload(doc.type)}
                      disabled={isUploading || !!uploaded}
                      className="px-4 py-2 bg-emerald-500/20 text-emerald-400 rounded-lg hover:bg-emerald-500/30 transition-colors flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isUploading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : uploaded ? (
                        <>
                          <CheckCircle className="w-4 h-4" />
                          Uploaded
                        </>
                      ) : (
                        <>
                          <Upload className="w-4 h-4" />
                          Upload
                        </>
                      )}
                    </button>
                  </div>
                );
              })}

              <p className="text-slate-500 text-sm text-center">
                Documents are usually reviewed within 24-48 hours
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Account Stats */}
      <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-6">
        <h2 className="text-lg font-semibold text-white mb-6">Account Information</h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="text-center p-4 bg-slate-900/50 rounded-lg">
            <p className="text-slate-400 text-sm mb-1">Member Since</p>
            <p className="text-white font-medium">
              {profile?.created_at ? new Date(profile.created_at).toLocaleDateString() : 'N/A'}
            </p>
          </div>

          <div className="text-center p-4 bg-slate-900/50 rounded-lg">
            <p className="text-slate-400 text-sm mb-1">Referral Code</p>
            <p className="text-emerald-400 font-mono font-medium">
              {profile?.referral_code || 'N/A'}
            </p>
          </div>

          <div className="text-center p-4 bg-slate-900/50 rounded-lg">
            <p className="text-slate-400 text-sm mb-1">Account Status</p>
            <p className="text-emerald-400 font-medium">
              {profile?.is_active ? 'Active' : 'Inactive'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
