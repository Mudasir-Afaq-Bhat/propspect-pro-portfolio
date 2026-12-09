import { useTheme } from 'next-themes';
import { useEffect, useState } from 'react';
import logoWhite from '@/assets/propspect-pro-logo.png';
import logoDark from '@/assets/propspect-pro-logo-dark.png';

interface LogoProps {
  className?: string;
}

export const Logo = ({ className = "h-10" }: LogoProps) => {
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  // Avoid hydration mismatch
  useEffect(() => {
    setMounted(true);
  }, []);

  // Show dark logo (visible on light backgrounds) for light mode
  // Show white logo (visible on dark backgrounds) for dark mode
  const logoSrc = mounted && resolvedTheme === 'dark' ? logoWhite : logoDark;

  return (
    <img 
      src={logoSrc} 
      alt="Propspect Pro" 
      className={className}
    />
  );
};
