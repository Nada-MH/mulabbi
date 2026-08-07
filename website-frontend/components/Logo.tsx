import React from 'react';

interface LogoProps {
  className?: string;
  color?: 'light' | 'dark';
}

export const Logo: React.FC<LogoProps> = ({ className = "w-16 h-16", color = 'light' }) => {
  // Brand Colors
  const GOLD = '#BE924F';
  const CHARCOAL = '#3D3D3C';
  const CREAM = '#FFF7F7';
  
  // Logic:
  // color="light" (Sidebar/Dark Bg) -> Shapes: Cream, Accents: Gold
  // color="dark" (Auth/Light Bg) -> Shapes: Charcoal, Accents: Gold
  
  const shapeFill = color === 'light' ? CREAM : CHARCOAL;
  const starStroke = GOLD;
  const textFill = GOLD;

  return (
    <svg 
      viewBox="0 0 100 100" 
      fill="none" 
      xmlns="http://www.w3.org/2000/svg" 
      className={className}
    >
      {/* 8-Point Star Frame (Two Interlocked Squares) */}
      <g stroke={starStroke} strokeWidth="1.5">
        <rect x="20" y="20" width="60" height="60" rx="1" />
        <rect x="20" y="20" width="60" height="60" rx="1" transform="rotate(45 50 50)" />
      </g>

      {/* Top Geometric Element (Wide Diamond) */}
      <path d="M50 12 L85 22 L50 32 L15 22 Z" fill={shapeFill} />
      
      {/* Bottom Geometric Element (Wide Diamond) */}
      <path d="M50 68 L85 78 L50 88 L15 78 Z" fill={shapeFill} />
      
      {/* Center Geometric Element (Wide Diamond Background) */}
      <path d="M15 50 L50 35 L85 50 L50 65 Z" fill={shapeFill} />
      
      {/* Arabic Calligraphy 'Mulabbi' */}
      <g transform="translate(32, 36) scale(0.4)" fill={textFill}>
         {/* Meem (Start Loop) */}
         <path d="M85 25 C 95 25, 95 45, 85 45 L 65 45 L 65 30 L 85 30 Z" />
         {/* Lam-Ba Connection */}
         <path d="M65 45 L 25 45 C 10 45, 10 25, 25 25 L 35 25 L 35 15 L 25 15 C 0 15, 0 55, 25 55 L 65 55 Z" />
         {/* Vertical Lam */}
         <rect x="58" y="0" width="10" height="45" />
         {/* Dots */}
         <rect x="20" y="5" width="10" height="10" transform="rotate(45 25 10)" />
         <rect x="35" y="60" width="10" height="10" transform="rotate(45 40 65)" />
      </g>
    </svg>
  );
};