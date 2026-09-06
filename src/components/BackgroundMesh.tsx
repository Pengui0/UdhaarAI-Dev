import React from 'react';

interface BackgroundMeshProps {
  darkMode: boolean;
}

export const BackgroundMesh: React.FC<BackgroundMeshProps> = ({ darkMode }) => {
  return (
    <div
      id="gradient-mesh-background"
      className="fixed inset-0 pointer-events-none overflow-hidden z-0"
      aria-hidden="true"
    >
      {/* Base Canvas */}
      <div
        className={`absolute inset-0 transition-colors duration-700 ${
          darkMode ? 'bg-[#0B0D1B]' : 'bg-[#F2F5FB]'
        }`}
      />

      {/* 1. Deep Indigo Blob (Top Left) */}
      <div
        className={`absolute -top-24 -left-20 w-[34rem] h-[34rem] rounded-full blur-[75px] opacity-75 animate-blob-1 transition-colors duration-700 ${
          darkMode ? 'bg-[#1E1B4B]/90' : 'bg-[#3730A3]/30'
        }`}
      />

      {/* 2. Teal / Deep Sea Cyan Blob (Top Right) */}
      <div
        className={`absolute -top-16 -right-24 w-[36rem] h-[36rem] rounded-full blur-[80px] opacity-70 animate-blob-2 transition-colors duration-700 ${
          darkMode ? 'bg-[#0F766E]/80' : 'bg-[#0D9488]/30'
        }`}
      />

      {/* 3. Burnt Amber Blob (Center-Right to Bottom-Right) */}
      <div
        className={`absolute top-1/3 -right-16 w-[32rem] h-[32rem] rounded-full blur-[80px] opacity-65 animate-blob-3 transition-colors duration-700 ${
          darkMode ? 'bg-[#7C2D12]/75' : 'bg-[#D97706]/25'
        }`}
      />

      {/* 4. Deep Indigo / Violet Base Blob (Bottom Left) */}
      <div
        className={`absolute -bottom-24 -left-20 w-[38rem] h-[38rem] rounded-full blur-[85px] opacity-75 animate-blob-4 transition-colors duration-700 ${
          darkMode ? 'bg-[#312E81]/85' : 'bg-[#4338CA]/30'
        }`}
      />

      {/* 5. Center Ambient Teal / Cyan Fusion */}
      <div
        className={`absolute top-1/2 left-1/4 -translate-y-1/2 w-[28rem] h-[28rem] rounded-full blur-[90px] opacity-50 animate-blob-2 transition-colors duration-700 ${
          darkMode ? 'bg-[#042F2E]/80' : 'bg-[#14B8A6]/20'
        }`}
      />

      {/* Subtle glass shimmer layer */}
      <div
        className={`absolute inset-0 pointer-events-none transition-opacity duration-700 ${
          darkMode
            ? 'bg-gradient-to-b from-transparent via-black/15 to-black/35'
            : 'bg-gradient-to-b from-transparent via-white/20 to-white/50'
        }`}
      />
    </div>
  );
};
