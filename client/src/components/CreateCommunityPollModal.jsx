import React, { useState } from 'react';
import { api } from '../api/client';

const TARGET_SCOPES = [
  { value: 'mh2024', label: 'Maharashtra 2024 Assembly Elections' },
  { value: 'delhi2025', label: 'Delhi 2025 Assembly Elections' },
  { value: 'bihar2025', label: 'Bihar 2025 Assembly Elections' },
  { value: 'wb2026', label: 'West Bengal 2026 Assembly Elections' },
  { value: 'up2027', label: 'Uttar Pradesh 2027 Assembly Elections' },
  { value: 'central', label: 'Central Government Administration' }
];

export default function CreateCommunityPollModal({ isOpen, onClose, onCreated }) {
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [targetScope, setTargetScope] = useState('mh2024');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleAddOption = () => {
    if (options.length < 6) setOptions([...options, '']);
  };

  const handleOptionChange = (idx, value) => {
    const updated = [...options];
    updated[idx] = value;
    setOptions(updated);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const validOptions = options.filter(o => o.trim());
    if (!question.trim() || validOptions.length < 2) return;

    setIsSubmitting(true);
    try {
      const created = await api.createCommunityPoll({
        question: question.trim(),
        options: validOptions,
        targetElection: targetScope
      });
      onCreated(created);
      onClose();
    } catch {} finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(10,10,10,0.72)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '16px' }}>
      <div style={{ backgroundColor: 'var(--paper-sheet)', border: '2px solid var(--ink-black)', boxShadow: 'var(--shadow-modal)', width: '100%', maxWidth: '500px', padding: '26px', position: 'relative' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '4px double var(--ink-black)', paddingBottom: '10px', marginBottom: '16px' }}>
          <div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', fontWeight: 700, color: 'var(--ink-pewter)', letterSpacing: '0.1em' }}>
              § CITIZEN REFERENDUM DESK
            </div>
            <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '22px', fontWeight: 800, margin: 0 }}>
              File Issue-Based Public Survey
            </h2>
          </div>
          <button type="button" onClick={onClose} className="btn-ghost" style={{ padding: '2px 6px' }}>✕</button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <label style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', fontWeight: 700 }}>JURISDICTION</label>
            <select value={targetScope} onChange={(e) => setTargetScope(e.target.value)}>
              {TARGET_SCOPES.map(scope => (
                <option key={scope.value} value={scope.value}>{scope.label}</option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <label style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', fontWeight: 700 }}>REFERENDUM PROPOSITION</label>
            <input
              type="text"
              placeholder="e.g. Which infrastructure priority matters most in this election?"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              required
            />
          </div>

          {options.map((opt, i) => (
            <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--ink-pewter)' }}>BALLOT OPTION {i + 1}</label>
              <input
                type="text"
                placeholder={`Option ${i + 1}`}
                value={opt}
                onChange={(e) => handleOptionChange(i, e.target.value)}
                required={i < 2}
              />
            </div>
          ))}

          {options.length < 6 && (
            <button type="button" onClick={handleAddOption} className="btn-ghost" style={{ alignSelf: 'flex-start', fontSize: '10.5px' }}>
              + Add Ballot Option
            </button>
          )}

          <button type="submit" disabled={isSubmitting || !question.trim()} className="btn-primary" style={{ width: '100%', height: '40px', marginTop: '6px' }}>
            {isSubmitting ? 'PUBLISHING...' : 'PUBLISH PUBLIC SURVEY'}
          </button>
        </form>
      </div>
    </div>
  );
}
