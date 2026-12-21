import React, { useState } from 'react';

const LION_BACKDROP_SRC = '/src/assets/images/lion_emblem_bg_1795948656727.jpg';

export const CampaignBackdrop: React.FC<{ variant?: 'auth' | 'workspace' }> = ({
  variant = 'workspace',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none select-none overflow-hidden z-0 bg-[#052E16]"
    >
      {/* Green radial atmospheric gradient base */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 35%, rgba(16, 185, 129, 0.22) 0%, rgba(6, 78, 59, 0.72) 45%, rgba(5, 46, 22, 0.98) 100%)',
        }}
      />

      {/* Regal Lion Emblem Backdrop */}
      {!imgFailed && (
        <img
          src={LION_BACKDROP_SRC}
          alt="AK 28 Movement Lion Emblem"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-500 ${
            variant === 'auth' ? 'opacity-45' : 'opacity-22'
          }`}
        />
      )}

      {/* Measured contrast scrim */}
      <div
        className={`absolute inset-0 ${
          variant === 'auth'
            ? 'bg-gradient-to-b from-[#042411]/75 via-[#052E16]/65 to-[#03190c]/90'
            : 'bg-gradient-to-br from-[#042210]/88 via-[#052E16]/84 to-[#064E3B]/80'
        }`}
      />

      {/* Explicit Background Brand Typography requested by Campaign Spec */}
      <div className="absolute inset-x-0 bottom-6 md:bottom-10 flex flex-col items-center justify-center px-6 text-center">
        <p
          className={`font-display font-extrabold tracking-[0.22em] uppercase text-balance ${
            variant === 'auth'
              ? 'text-lg md:text-2xl text-amber-300/65'
              : 'text-sm md:text-lg text-emerald-200/35'
          }`}
        >
          AK 28 MOVEMENT VICTORY MAPPING SYSTEM
        </p>
      </div>
    </div>
  );
};
