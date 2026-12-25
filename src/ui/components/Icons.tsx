import React from 'react';
import type { TileKind, VictoryRoute } from '../../engine/types';

export const TileIcon: React.FC<{ kind: TileKind; size?: number; color?: string }> = ({
  kind,
  size = 20,
  color = 'currentColor',
}) => {
  switch (kind) {
    case 'DEMON_CASTLE':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 21V9l4-4 4 4 4-4 4 4v12H4z" fill="currentColor" fillOpacity="0.18" />
          <path d="M9 21v-5a3 3 0 0 1 6 0v5" />
          <path d="M12 2v3" />
        </svg>
      );
    case 'GRAND_CATHEDRAL':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 2l2.5 5.5L20 10l-5.5 2.5L12 18l-2.5-5.5L4 10l5.5-2.5L12 2z" fill="currentColor" fillOpacity="0.22" />
          <path d="M6 21h12" />
        </svg>
      );
    case 'OUTPOST':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 4v16M5 4h11l-2.5 4.5L16 13H5" fill="currentColor" fillOpacity="0.18" />
        </svg>
      );
    case 'CITY':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 20h18M5 20V10l4-3 4 3v10M13 20v-7h6v7" fill="currentColor" fillOpacity="0.18" />
          <path d="M8 14h2" />
        </svg>
      );
    case 'LIBRARY':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H12v17H6.5A2.5 2.5 0 0 0 4 22V5.5z" fill="currentColor" fillOpacity="0.2" />
          <path d="M20 5.5A2.5 2.5 0 0 0 17.5 3H12v17h5.5a2.5 2.5 0 0 1 2.5 2V5.5z" />
        </svg>
      );
    case 'ALTAR':
    case 'PHANTOM_ALTAR':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="9" r="5" fill="currentColor" fillOpacity="0.22" />
          <path d="M5 19h14M8 19l1.5-5h5l1.5 5" />
        </svg>
      );
    case 'HUNTING_LOW':
    case 'HUNTING_MID':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14.5 4.5L20 3l-1.5 5.5-9 9L5 13l9.5-8.5z" fill="currentColor" fillOpacity="0.2" />
          <path d="M4 20l4.5-4.5" />
        </svg>
      );
    case 'RUINS':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 20h14M7 20V8l3-2v14M14 20v-9l3-1v10" />
        </svg>
      );
    case 'MARKET':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="8" fill="currentColor" fillOpacity="0.2" />
          <path d="M12 7v10M9.5 10c0-1 1-1.5 2.5-1.5s2.5.6 2.5 1.7c0 2.2-5 1.5-5 3.8 0 1.1 1.1 1.7 2.5 1.7s2.5-.6 2.5-1.6" />
        </svg>
      );
    case 'FOREST':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3l6 8h-4l4 6H6l4-6H6l6-8z" fill="currentColor" fillOpacity="0.22" />
          <path d="M12 17v4" />
        </svg>
      );
    case 'SPAWN':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3l8 6v11H4V9l8-6z" fill="currentColor" fillOpacity="0.16" />
          <circle cx="12" cy="14" r="2" />
        </svg>
      );
  }
};

export const RouteGlyph: React.FC<{ route: VictoryRoute; size?: number; color?: string }> = ({
  route,
  size = 14,
  color = 'currentColor',
}) => {
  if (route === 'CONQUEST') return <TileIcon kind="HUNTING_MID" size={size} color={color} />;
  if (route === 'RESEARCH') return <TileIcon kind="LIBRARY" size={size} color={color} />;
  if (route === 'DIPLOMACY') return <TileIcon kind="CITY" size={size} color={color} />;
  return <TileIcon kind="GRAND_CATHEDRAL" size={size} color={color} />;
};
