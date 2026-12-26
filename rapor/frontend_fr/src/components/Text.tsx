// src/components/Text.tsx
import { CSSProperties, JSX, ReactNode } from 'react';
import type { Fonts, FontWeightMap } from './style-guide/font';

type HeadingLevel = keyof typeof Fonts.heading;
type BodyLevel = keyof typeof Fonts.body;
type BodyWeight = keyof typeof FontWeightMap;

interface TextProps {
  children: ReactNode;
  variant?: 'heading' | 'body' | 'button';
  level?: HeadingLevel | BodyLevel | string;
  weight?: BodyWeight;
  as?: keyof JSX.IntrinsicElements;
  className?: string;
  style?: CSSProperties;
}

export const Text = ({
  children,
  variant = 'body',
  level,
  weight = 'regular',
  as: Component = 'span',
  className = '',
  style,
}: TextProps) => {
  let dsClass = '';

  if (variant === 'heading') {
    dsClass = level === 'pageTitle' ? 'page-title' : 'card-title';
  } else if (variant === 'button') {
    dsClass = 'label uppercase';
  } else if (variant === 'body') {
    if (weight === 'bold' || weight === 'semibold') {
      dsClass = 'list-title';
    } else if (level === 'caption') {
      dsClass = 'list-meta';
    } else if (level === 'label') {
      dsClass = 'label';
    }
  }

  const combined = [dsClass, className].filter(Boolean).join(' ');
  return (
    <Component className={combined || undefined} style={style}>
      {children}
    </Component>
  );
};
