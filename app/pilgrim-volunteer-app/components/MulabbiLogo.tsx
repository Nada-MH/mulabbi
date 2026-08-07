import React from 'react';

export const MulabbiLogo = ({ className = "h-10" }: { className?: string }) => (
  <svg viewBox="0 0 200 80" className={className} fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Mulabbi Logo">
    {/* 
       Mulabbi Logo Vector
       Colors: Dark Grey (#3d3d3c), Gold (#be924f), Green (#245730)
    */}
    
    {/* Arabic Calligraphy Structure */}
    <g transform="translate(20, 0)">
      {/* Main Black Stroke: Vertical Lam + Horizontal Base + Left Angled Rise */}
      <path 
        d="M120 10 V 40 H 50 L 35 25" 
        stroke="#3d3d3c" 
        strokeWidth="8" 
        strokeLinecap="square" 
        strokeLinejoin="miter"
      />
      
      {/* Mim Head (Top Right Element) */}
      <rect x="116" y="2" width="8" height="8" fill="#3d3d3c" />

      {/* Green Accent (Stylized Leaf/Flag on the vertical stroke) */}
      <path 
        d="M 116 15 L 100 15 L 116 30 Z" 
        fill="#245730" 
      />

      {/* Gold Diamond 1 (Floating Left) */}
      <rect x="65" y="50" width="8" height="8" transform="rotate(45 69 54)" fill="#be924f"/>
      
      {/* Gold Diamond 2 (Floating Right) */}
      <rect x="95" y="50" width="8" height="8" transform="rotate(45 99 54)" fill="#be924f"/>
    </g>

    {/* English Text */}
    <text x="100" y="75" textAnchor="middle" fontFamily="sans-serif" fontWeight="900" fontSize="16" fill="#3d3d3c" letterSpacing="0.3em">MULABBI</text>
  </svg>
);