// Shared design tokens for standalone UI and style-guide components.
export const themeColors = {
  primary: {
    DEFAULT: '#5B4BA8',
    hover: '#4A3C8F',
    light: '#EDEAF9',
    dark: '#4A3C8F',
    text: '#ffffff',
  },
  secondary: {
    DEFAULT: '#5B82B7',
    hover: '#405F8C',
    light: '#E4EFFA',
  },
  success: {
    DEFAULT: '#12714A',
    bg: '#E3F5EC',
    text: '#237950',
    border: '#A9D7BF',
  },
  warning: {
    DEFAULT: '#BD8413',
    bg: '#FCF3D6',
    text: '#80580C',
    border: '#F0DB9C',
  },
  danger: {
    DEFAULT: '#C4161C',
    bg: '#FCE7EC',
    text: '#A93543',
    border: '#E8A6AF',
  },
  neutral: {
    bgLight: '#F3F2FC',
    cardLight: '#FFFFFF',
    textMainLight: '#1E1B3A',
    textSubLight: '#5F5B78',
    borderLight: '#E3E1F0',
    bgDark: '#4A3C8F',
    cardDark: '#5B4BA8',
    textMainDark: '#FFFFFF',
    textSubDark: '#EDEAF9',
    borderDark: '#7B6FD0',
  },
};

export function PaletteColorSample() {
  return (
    <div className="flex gap-2 items-center text-xs font-semibold">
      <span className="w-3 h-3 rounded-full bg-[#5B4BA8] inline-block"></span>
      <span className="w-3 h-3 rounded-full bg-[#12714A] inline-block"></span>
      <span className="w-3 h-3 rounded-full bg-[#BD8413] inline-block"></span>
      <span className="w-3 h-3 rounded-full bg-[#C4161C] inline-block"></span>
    </div>
  );
}
