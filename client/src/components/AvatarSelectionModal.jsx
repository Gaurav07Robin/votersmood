import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from './Toast';

const STYLES = [
  { id: 'avataaars', label: 'Classic' },
  { id: 'adventurer', label: 'Sketch' },
  { id: 'micah', label: 'Editorial' },
  { id: 'bottts', label: 'Emblem' },
  { id: 'lorelei', label: 'Portrait' },
  { id: 'pixel-art', label: 'Blockprint' }
];

const SEED_PRESETS = [
  'Executive', 'Citizen', 'Sentinel', 'Scholar',
  'Advocate', 'Leader', 'Gazette', 'Observer'
];

export default function AvatarSelectionModal({ isOpen, onClose }) {
  const { user, updateUserAvatar } = useAuth();
  const { showSuccess, showError } = useToast();

  const [selectedStyle, setSelectedStyle] = useState('avataaars');
  const [currentSeed, setCurrentSeed] = useState('Executive');
  const [selectedAvatarUrl, setSelectedAvatarUrl] = useState('');
  const [randomSeedOffset, setRandomSeedOffset] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user?.avatarUrl) {
      setSelectedAvatarUrl(user.avatarUrl);
      if (user.avatarStyle) setSelectedStyle(user.avatarStyle);
    } else {
      setSelectedAvatarUrl(`https://api.dicebear.com/10.x/${selectedStyle}/svg?seed=${currentSeed}`);
    }
  }, [user, isOpen]);

  if (!isOpen) return null;

  const buildAvatarUrl = (style, seed) => `https://api.dicebear.com/10.x/${style}/svg?seed=${encodeURIComponent(seed)}`;

  const handleStyleChange = (styleId) => {
    setSelectedStyle(styleId);
    setSelectedAvatarUrl(buildAvatarUrl(styleId, currentSeed));
  };

  const handleSelectPreset = (seed) => {
    const seedWithOffset = randomSeedOffset > 0 ? `${seed}_${randomSeedOffset}` : seed;
    setCurrentSeed(seedWithOffset);
    setSelectedAvatarUrl(buildAvatarUrl(selectedStyle, seedWithOffset));
  };

  const handleRandomize = () => {
    const newOffset = Math.floor(Math.random() * 10000);
    setRandomSeedOffset(newOffset);
    const randomSeed = `Citizen_${newOffset}`;
    setCurrentSeed(randomSeed);
    setSelectedAvatarUrl(buildAvatarUrl(selectedStyle, randomSeed));
  };

  const handleSave = async () => {
    if (!user) {
      showError('Sign in required to save engraving portrait.');
      return;
    }

    setSaving(true);
    try {
      await updateUserAvatar(selectedAvatarUrl, selectedStyle);
      showSuccess('Engraving Portrait Saved.');
      onClose();
    } catch {
      showError('Failed to save portrait.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 999, backgroundColor: 'rgba(10,10,10,0.72)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
      <div style={{ backgroundColor: 'var(--paper-sheet)', border: '2px solid var(--ink-black)', boxShadow: 'var(--shadow-modal)', width: '100%', maxWidth: '460px', padding: '24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', borderBottom: '4px double var(--ink-black)', paddingBottom: '12px' }}>
          <div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', fontWeight: 700, color: 'var(--ink-pewter)', letterSpacing: '0.1em' }}>
              CITIZEN DOSSIER ENGRAVING
            </div>
            <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '22px', fontWeight: 800, margin: 0 }}>
              Select Engraving Portrait
            </h2>
          </div>
          <button type="button" onClick={onClose} className="btn-ghost" style={{ padding: '2px 6px' }}>✕</button>
        </div>

        <div style={{ marginBottom: '16px' }}>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', fontWeight: 700, color: 'var(--ink-slate)', marginBottom: '8px' }}>
            ENGRAVING SERIES
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px' }}>
            {STYLES.map(st => (
              <button
                key={st.id}
                type="button"
                onClick={() => handleStyleChange(st.id)}
                className={`broadsheet-tab ${selectedStyle === st.id ? 'active' : ''}`}
                style={{ justifyContent: 'center' }}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>

        <div style={{ marginBottom: '16px' }}>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', fontWeight: 700, color: 'var(--ink-slate)', marginBottom: '8px' }}>
            PORTRAIT PLATES
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px' }}>
            {SEED_PRESETS.map((seedName) => {
              const seedVal = randomSeedOffset > 0 ? `${seedName}_${randomSeedOffset}` : seedName;
              const imgUrl = buildAvatarUrl(selectedStyle, seedVal);
              const isSelected = selectedAvatarUrl === imgUrl;

              return (
                <div
                  key={seedName}
                  onClick={() => handleSelectPreset(seedName)}
                  style={{
                    backgroundColor: isSelected ? 'var(--paper-tint)' : 'var(--paper-canvas)',
                    border: isSelected ? '2px solid var(--ink-black)' : '1px solid var(--rule-hairline)',
                    padding: '8px',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center'
                  }}
                >
                  <img src={imgUrl} alt={seedName} style={{ width: '44px', height: '44px' }} />
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '9px', color: 'var(--ink-slate)', marginTop: '4px' }}>
                    {seedName}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div style={{ marginBottom: '16px' }}>
          <button type="button" onClick={handleRandomize} className="btn-secondary" style={{ width: '100%' }}>
            GENERATE NEW PLATES
          </button>
        </div>

        <div style={{ backgroundColor: 'var(--paper-tint)', border: '1px solid var(--rule-hairline)', padding: '14px', marginBottom: '18px', textAlign: 'center' }}>
          <img
            src={selectedAvatarUrl}
            alt="Portrait Preview"
            style={{ width: '48px', height: '48px', backgroundColor: '#FFFFFF', border: '1px solid var(--ink-black)', padding: '2px' }}
          />
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-black)', marginTop: '6px', fontWeight: 700 }}>
            {user?.displayName || 'VERIFIED CITIZEN'}
          </div>
        </div>

        <button type="button" onClick={handleSave} disabled={saving} className="btn-primary" style={{ width: '100%', height: '40px' }}>
          {saving ? 'SAVING PLATE...' : 'SAVE ENGRAVING PORTRAIT'}
        </button>
      </div>
    </div>
  );
}
