// src/components/Text.tsx
import { CSSProperties, JSX, ReactNode } from 'react';
import { Fonts } from './style-guide/font';

type HeadingLevel = keyof typeof Fonts.heading;
type BodyWeight = keyof typeof Fonts.body;
type BodyLevel = keyof (typeof Fonts.body)['regular'];
type ButtonLevel = keyof typeof Fonts.button;

interface TextProps {
  children: ReactNode;
  variant?: 'heading' | 'body' | 'button';
  level?: HeadingLevel | BodyLevel | ButtonLevel;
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
}: TextProps) => {
  let mappedClass = '';

  if (variant === 'heading') {
    mappedClass = level === 'h1' ? 'page-title' : 'card-title';
  } else if (variant === 'button') {
    mappedClass = 'label';
  } else if (weight === 'bold' || weight === 'semibold') {
    mappedClass = 'list-title';
  } else if (level === 'text12' || level === 'text10') {
    mappedClass = 'list-meta';
  }

  return (
    <Component className={[mappedClass, className].filter(Boolean).join(' ') || undefined}>
      {children}
    </Component>
  );
};
