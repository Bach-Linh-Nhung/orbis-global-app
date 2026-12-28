import React from 'react';

interface IconGlyphProps {
  name: string;
  className?: string;
  active?: boolean;
}

// Quiet Luxury Fine-Line Jewelry SVG System (Obsidian/Champagne Gold strokes + subtle brushed gold fills)
export const IconGlyph: React.FC<IconGlyphProps> = ({ name, className = 'w-6 h-6', active = false }) => {
  const accentFill = active ? 'rgba(253, 230, 138, 0.25)' : 'rgba(212, 175, 55, 0.18)';
  const accentStroke = active ? '#FDE68A' : '#C59B38';

  const common = {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.5,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className,
  };

  switch (name) {
    // Dining & Fine Gastronomy (Michelin Cloche + Star)
    case 'Utensils':
      return (
        <svg {...common}>
          <path d="M4 17a8 8 0 0 1 16 0" fill={accentFill} />
          <path d="M2.5 17h19" />
          <path d="M5 19.5h14" stroke={accentStroke} />
          <circle cx="12" cy="7.5" r="1.5" fill={accentStroke} stroke={accentStroke} />
          <path d="M9.5 13c.8-1.3 2-2 3.5-2" stroke={accentStroke} strokeOpacity="0.8" />
        </svg>
      );

    // Hotels & Luxury Stays (Grand Architectural Pavilion)
    case 'Building2':
      return (
        <svg {...common}>
          <path d="M4 20V8l8-4 8 4v12" fill={accentFill} />
          <path d="M2.5 20h19" />
          <path d="M9.5 20v-5a2.5 2.5 0 0 1 5 0v5" fill="none" stroke={accentStroke} />
          <path d="M8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01" strokeWidth="2" />
        </svg>
      );

    // Travel & Experiences (Celestial Astrolabe Compass)
    case 'Compass':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <polygon points="15.8 8.2 13.7 13.7 8.2 15.8 10.3 10.3 15.8 8.2" fill={accentFill} stroke={accentStroke} />
          <circle cx="12" cy="12" r="1.1" fill={accentStroke} stroke="none" />
        </svg>
      );

    // Shopping & Luxury Flagships (Atelier Shopping Bag with Gold Clasp)
    case 'ShoppingBag':
      return (
        <svg {...common}>
          <path d="M5.5 8.5h13l1 11.5a1.5 1.5 0 0 1-1.5 1.5h-12A1.5 1.5 0 0 1 4.5 20l1-11.5Z" fill={accentFill} />
          <path d="M9 8.5V6.5a3 3 0 0 1 6 0v2" />
          <circle cx="12" cy="13.5" r="1.4" stroke={accentStroke} fill={accentStroke} />
        </svg>
      );

    // Spa & Thermal Wellness (Botanical Lotus Blossom)
    case 'Sparkles':
      return (
        <svg {...common}>
          <path d="M12 4.5c2.2 3 3.2 5.7 3.2 8.2 0 2.1-1.4 3.8-3.2 4.3-1.8-.5-3.2-2.2-3.2-4.3 0-2.5 1-5.2 3.2-8.2Z" fill={accentFill} />
          <path d="M12 17c-3.5 0-6.8-1.5-8.5-4.5 2.4-.5 4.8.2 6.5 1.7" />
          <path d="M12 17c3.5 0 6.8-1.5 8.5-4.5-2.4-.5-4.8.2-6.5 1.7" />
          <path d="M6 19.5h12" stroke={accentStroke} />
        </svg>
      );

    // Hair, Nail & Beauty Atelier (Faceted Gem & Sparkle)
    case 'Scissors':
      return (
        <svg {...common}>
          <path d="M6.5 5h11l3 4.5-8.5 10.5L3.5 9.5 6.5 5Z" fill={accentFill} />
          <path d="M3.5 9.5h17" stroke={accentStroke} />
          <path d="M9.5 5 8 9.5 12 20l4-10.5L14.5 5" strokeOpacity="0.7" />
        </svg>
      );

    // Gym, Yoga & Recovery Lab (Sculpted Athletic Emblem)
    case 'Dumbbell':
      return (
        <svg {...common}>
          <rect x="3" y="8.5" width="3" height="7" rx="1.2" fill={accentFill} stroke={accentStroke} />
          <rect x="18" y="8.5" width="3" height="7" rx="1.2" fill={accentFill} stroke={accentStroke} />
          <rect x="6" y="6.5" width="2.5" height="11" rx="1" />
          <rect x="15.5" y="6.5" width="2.5" height="11" rx="1" />
          <path d="M8.5 12h7" strokeWidth="1.8" />
        </svg>
      );

    // Entertainment, Cinema & Lounges (VIP Velvet Ticket)
    case 'Clapperboard':
      return (
        <svg {...common}>
          <path d="M3.5 8a1.5 1.5 0 0 1 1.5-1.5h14A1.5 1.5 0 0 1 20.5 8v2a2 2 0 0 0 0 4v2a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 16v-2a2 2 0 0 0 0-4V8Z" fill={accentFill} />
          <path d="M12 9.2l.8 1.6 1.8.3-1.3 1.2.3 1.8-1.6-.9-1.6.9.3-1.8-1.3-1.2 1.8-.3.8-1.6Z" fill={accentStroke} stroke={accentStroke} strokeWidth="1" />
        </svg>
      );

    // Parks & Kids (Botanical Pavilion & Ferris Wheel)
    case 'FerrisWheel':
      return (
        <svg {...common}>
          <circle cx="12" cy="11" r="6.5" fill={accentFill} />
          <circle cx="12" cy="11" r="1.5" fill={accentStroke} stroke={accentStroke} />
          <path d="M12 4.5v13M5.5 11h13" strokeOpacity="0.55" />
          <path d="M8 20.5l4-9.5 4 9.5M6.5 20.5h11" stroke={accentStroke} />
        </svg>
      );

    // Education & Executive Academies (Laurel Crest)
    case 'GraduationCap':
      return (
        <svg {...common}>
          <path d="M2.5 9.5 12 5l9.5 4.5L12 14 2.5 9.5Z" fill={accentFill} />
          <path d="M6.5 11.5v4.2c0 1.4 2.5 2.8 5.5 2.8s5.5-1.4 5.5-2.8v-4.2" />
          <path d="M20 10.5v5" stroke={accentStroke} />
        </svg>
      );

    // Healthcare & International Clinics (Shield + Precision Cross)
    case 'Stethoscope':
      return (
        <svg {...common}>
          <path d="M12 3.5 5 6.3v5.4c0 4.4 3 7.7 7 8.8 4-1.1 7-4.4 7-8.8V6.3L12 3.5Z" fill={accentFill} />
          <path d="M12 8.5v7M8.5 12h7" stroke={accentStroke} strokeWidth="1.9" />
        </svg>
      );

    // Pet Care & Boutique Vet (Refined Paw Emblem)
    case 'PawPrint':
      return (
        <svg {...common}>
          <path d="M8.5 15.5c0-2.2 1.6-3.8 3.5-3.8s3.5 1.6 3.5 3.8c0 1.7-1.3 2.8-3.5 2.8s-3.5-1.1-3.5-2.8Z" fill={accentFill} stroke={accentStroke} />
          <circle cx="6.2" cy="10.5" r="1.4" />
          <circle cx="9.8" cy="7.5" r="1.4" />
          <circle cx="14.2" cy="7.5" r="1.4" />
          <circle cx="17.8" cy="10.5" r="1.4" />
        </svg>
      );

    // Wedding, Bridal & Events (Champagne Diamond Ring)
    case 'Heart':
      return (
        <svg {...common}>
          <circle cx="12" cy="14.5" r="5.5" fill={accentFill} />
          <path d="M9.5 6.5 12 4l2.5 2.5L12 9 9.5 6.5Z" fill={accentStroke} stroke={accentStroke} />
        </svg>
      );

    // Home Services & Architecture Care (Sanctuary Roof + Spark)
    case 'Wrench':
      return (
        <svg {...common}>
          <path d="M3.5 11 12 4l8.5 7" />
          <path d="M6 9.5V19.5h12V9.5" fill={accentFill} />
          <path d="M12 11.5v5M9.5 14h5" stroke={accentStroke} />
        </svg>
      );

    // Auto & EV Detailing Lab (Sleek Grand Tourer Profile)
    case 'Car':
      return (
        <svg {...common}>
          <path d="M4.5 14.5 6.2 9.2A2 2 0 0 1 8.1 7.8h7.8a2 2 0 0 1 1.9 1.4l1.7 5.3" fill={accentFill} />
          <rect x="3" y="13.5" width="18" height="4.5" rx="1.8" />
          <circle cx="7.2" cy="18" r="1.6" fill={accentStroke} stroke={accentStroke} />
          <circle cx="16.8" cy="18" r="1.6" fill={accentStroke} stroke={accentStroke} />
        </svg>
      );

    // Coworking & Executive Life (Architectural Desk / Lounge)
    case 'Briefcase':
      return (
        <svg {...common}>
          <rect x="3.5" y="7.5" width="17" height="12" rx="2.5" fill={accentFill} />
          <path d="M9 7.5V5.8A1.8 1.8 0 0 1 10.8 4h2.4A1.8 1.8 0 0 1 15 5.8v1.7" />
          <path d="M3.5 12.5h17" stroke={accentStroke} />
          <circle cx="12" cy="12.5" r="1.2" fill={accentStroke} stroke="none" />
        </svg>
      );

    // All Verticals / Curated Diamond Grid
    default:
      return (
        <svg {...common}>
          <rect x="4" y="4" width="6.5" height="6.5" rx="2" fill={accentFill} stroke={accentStroke} />
          <rect x="13.5" y="4" width="6.5" height="6.5" rx="2" />
          <rect x="4" y="13.5" width="6.5" height="6.5" rx="2" />
          <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="2" fill={accentFill} stroke={accentStroke} />
        </svg>
      );
  }
};
