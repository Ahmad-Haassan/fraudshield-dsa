import React from 'react';
import { useAuth } from './AuthContext';

export const DemoBadge: React.FC = () => {
  const { mode } = useAuth();
  if (mode === 'DEMO') {
    return (
      <span className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-medium tracking-wide text-[#8C5B15] bg-[#FBF3E4] border border-[#EAD4AE] rounded whitespace-nowrap shrink-0">
        Demo Mode
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-medium tracking-wide text-[#4F592C] bg-[#EEF2E4] border border-[#D7DFC3] rounded whitespace-nowrap shrink-0">
      Real Mode
    </span>
  );
};
