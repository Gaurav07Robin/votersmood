import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';
import {
  STATES as DEFAULT_STATES,
  getDistrictsForState,
  getBlocksForDistrict,
  getConstituenciesForDistrict
} from '../utils/locationData';

export default function ProfileModal({ isOpen, onClose }) {
  const { userProfile, updateUserProfile } = useAuth();

  const [dbLocations, setDbLocations] = useState(null);
  const [isDbLoading, setIsDbLoading] = useState(true);

  const [name, setName] = useState(userProfile?.displayName || '');
  const [isRegistered, setIsRegistered] = useState(userProfile?.isRegisteredVoter ?? true);

  const [state, setState] = useState(userProfile?.state || 'MH');
  const [districtsList, setDistrictsList] = useState(getDistrictsForState('MH'));
  const [district, setDistrict] = useState(userProfile?.district || 'Nagpur');

  const [, setBlocksList] = useState(getBlocksForDistrict('Nagpur', 'MH'));
  const [block, setBlock] = useState(userProfile?.block || 'Nagpur Urban');

  const [constituenciesList, setConstituenciesList] = useState(getConstituenciesForDistrict('Nagpur', 'MH'));
  const [constituency, setConstituency] = useState(userProfile?.constituency || 'Nagpur South West');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (userProfile) {
      setName(userProfile.displayName || '');
      setIsRegistered(userProfile.isRegisteredVoter ?? true);
      setState(userProfile.state || 'MH');
      setDistrict(userProfile.district || 'Nagpur');
      setBlock(userProfile.block || 'Nagpur Urban');
      setConstituency(userProfile.constituency || 'Nagpur South West');
    }
  }, [userProfile]);

  useEffect(() => {
    let isMounted = true;
    const fetchDbLocations = async () => {
      try {
        setIsDbLoading(true);
        const data = await api.getLocations();
        if (data && isMounted) {
          setDbLocations(data);
          const currentState = userProfile?.state || 'MH';
          const currentDistrict = userProfile?.district || 'Nagpur';
          setDistrictsList(data.districtsByState?.[currentState] || getDistrictsForState(currentState));
          setConstituenciesList(data.constituenciesByDistrict?.[currentDistrict] || data.constituenciesByState?.[currentState] || getConstituenciesForDistrict(currentDistrict, currentState));
          setBlocksList(data.blocksByDistrict?.[currentDistrict] || getBlocksForDistrict(currentDistrict, currentState));
        }
      } catch {} finally {
        if (isMounted) setIsDbLoading(false);
      }
    };
    if (isOpen) fetchDbLocations();
    return () => { isMounted = false; };
  }, [isOpen, userProfile]);

  const handleStateChange = (newCode) => {
    setState(newCode);
    const availableDists = dbLocations?.districtsByState?.[newCode] || getDistrictsForState(newCode);
    setDistrictsList(availableDists);
    const defaultDist = availableDists[0] || '';
    setDistrict(defaultDist);
    const availableBlocks = dbLocations?.blocksByDistrict?.[defaultDist] || getBlocksForDistrict(defaultDist, newCode);
    setBlocksList(availableBlocks);
    setBlock(availableBlocks[0] || '');
    const availableConsts = dbLocations?.constituenciesByDistrict?.[defaultDist] || dbLocations?.constituenciesByState?.[newCode] || getConstituenciesForDistrict(defaultDist, newCode);
    setConstituenciesList(availableConsts);
    setConstituency(availableConsts[0] || '');
  };

  const handleDistrictChange = (newDist) => {
    setDistrict(newDist);
    const availableBlocks = dbLocations?.blocksByDistrict?.[newDist] || getBlocksForDistrict(newDist, state);
    setBlocksList(availableBlocks);
    setBlock(availableBlocks[0] || '');
    const availableConsts = dbLocations?.constituenciesByDistrict?.[newDist] || dbLocations?.constituenciesByState?.[state] || getConstituenciesForDistrict(newDist, state);
    setConstituenciesList(availableConsts);
    setConstituency(availableConsts[0] || '');
  };

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMsg('');
    try {
      await updateUserProfile({ name, state, district, block, constituency, isRegisteredVoter: isRegistered });
      onClose();
    } catch (err) {
      setErrorMsg(err?.response?.data?.error || 'Failed to update dossier.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const getNormalizedStates = () => {
    if (!dbLocations?.states) return DEFAULT_STATES;
    if (Array.isArray(dbLocations.states)) return dbLocations.states;
    return Object.entries(dbLocations.states).map(([code, nameVal]) => ({ code, name: nameVal }));
  };
  const normalizedStatesList = getNormalizedStates();

  return (
    <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(10, 10, 10, 0.72)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '16px' }}>
      <div style={{ backgroundColor: 'var(--paper-sheet)', border: '2px solid var(--ink-black)', boxShadow: 'var(--shadow-modal)', width: '100%', maxWidth: '430px', position: 'relative', maxHeight: '90vh', overflowY: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 20px', borderBottom: '4px double var(--ink-black)' }}>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', fontWeight: 700, letterSpacing: '0.1em' }}>CITIZEN DOSSIER RECORD</span>
          <button onClick={onClose} type="button" className="btn-ghost" style={{ padding: '2px 6px' }}>✕</button>
        </div>

        <div style={{ padding: '24px' }}>
          <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '24px', fontWeight: 900, margin: '0 0 18px 0' }}>
            Amend Citizen Dossier
          </h2>

          {errorMsg && (
            <div style={{ backgroundColor: 'var(--paper-tint)', borderLeft: '3px solid var(--ink-black)', padding: '10px 12px', fontFamily: 'var(--font-mono)', fontSize: '11.5px', marginBottom: '16px' }}>
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', fontWeight: 700 }}>DISPLAY BYLINE</label>
              <input type="text" value={name} onChange={(e) => setName(e.target.value)} required placeholder="Your Name" />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', fontWeight: 700 }}>HOME STATE</label>
              <select value={state} onChange={(e) => handleStateChange(e.target.value)} disabled={isDbLoading}>
                {isDbLoading ? <option>Loading states...</option> : normalizedStatesList.map((st) => (
                  <option key={st.code} value={st.code}>{st.name}</option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', fontWeight: 700 }}>DISTRICT</label>
              <select value={district} onChange={(e) => handleDistrictChange(e.target.value)}>
                {districtsList.map(d => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', fontWeight: 700 }}>ASSEMBLY CONSTITUENCY</label>
              <select value={constituency} onChange={(e) => setConstituency(e.target.value)}>
                {constituenciesList.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
              <input type="checkbox" id="profileRegCheck" checked={isRegistered} onChange={(e) => setIsRegistered(e.target.checked)} style={{ width: '15px', height: '15px', accentColor: '#0A0A0A' }} />
              <label htmlFor="profileRegCheck" style={{ fontFamily: 'var(--font-editorial)', fontSize: '14px', color: 'var(--ink-charcoal)', cursor: 'pointer' }}>
                Registered elector in this constituency
              </label>
            </div>

            <button type="submit" disabled={isSubmitting} className="btn-primary" style={{ width: '100%', height: '40px', marginTop: '6px' }}>
              {isSubmitting ? 'RECORDING...' : 'SAVE DOSSIER'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
