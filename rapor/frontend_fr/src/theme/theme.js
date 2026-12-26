import { createTheme } from '@mui/material/styles';

// Theme colors and geometry are shared with app/globals.css.
export const theme = createTheme({
  palette: {
    primary: {
      main: '#5B4BA8',
      dark: '#4A3C8F',
      light: '#7B6FD0',
      contrastText: '#FFFFFF',
    },
    secondary: {
      main: '#5B93C7',
      light: '#B5D0E8',
      dark: '#315E88',
      contrastText: '#FFFFFF',
    },
    background: {
      default: '#F3F2FC',
      paper: '#FFFFFF',
    },
    text: {
      primary: '#1E1B3A',
      secondary: '#5F5B78',
      disabled: '#5F5B78',
    },
    success: {
      main: '#12714A',
      light: '#A8D9BE',
      dark: '#1C6043',
      contrastText: '#FFFFFF',
    },
    error: {
      main: '#C4161C',
      light: '#F1B3C2',
      dark: '#872E3A',
      contrastText: '#FFFFFF',
    },
    warning: {
      main: '#8F5300',
      light: '#F3D47A',
      dark: '#8F6716',
      contrastText: '#1E1B3A',
    },
    info: {
      main: '#5B93C7',
      light: '#E4EFFA',
      dark: '#315E88',
      contrastText: '#FFFFFF',
    },
    divider: '#E3E1F0',
  },
  typography: {
    fontFamily: ['"Poppins"', 'system-ui', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Poppins', 'sans-serif'].join(','),
    button: {
      textTransform: 'none',
      fontWeight: 600,
    },
    h1: { fontSize: '28px', fontWeight: 700, color: '#5B4BA8' },
    h2: { fontSize: '24px', fontWeight: 700, color: '#1E1B3A' },
    h3: { fontSize: '20px', fontWeight: 700, color: '#1E1B3A' },
    body1: { fontSize: '16px', fontWeight: 400, color: '#1E1B3A' },
    body2: { fontSize: '14px', fontWeight: 400, color: '#5F5B78' },
    caption: { fontSize: '12px', fontWeight: 400, color: '#5F5B78' },
  },
  shape: {
    borderRadius: 20,
  },
  components: {
    MuiButton: {
      defaultProps: {
        disableElevation: true,
      },
      styleOverrides: {
        root: {
          borderRadius: 10,
          minHeight: 42,
          padding: '10px 18px',
          fontWeight: 600,
          boxShadow: '0 2px 8px rgba(79,67,153,.15)',
          '&:hover': {
            boxShadow: '0 4px 12px rgba(79,67,153,.2)',
            transform: 'translateY(-1px)',
          },
          '&:active': { transform: 'scale(.98)' },
          '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
        },
      },
    },
    MuiCard: {
      styleOverrides: {
        root: {
          borderRadius: 24,
          border: '1px solid #E3E1F0',
          boxShadow: '0 8px 24px rgba(79,67,153,.10)',
          backgroundImage: 'none',
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          backgroundImage: 'none',
          boxShadow: 'none',
        },
        rounded: {
          borderRadius: 24,
        },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: {
          borderRadius: 24,
          border: '1px solid #E3E1F0',
          boxShadow: '0 16px 36px rgba(79,67,153,.14)',
        },
      },
    },
  },
});

export default theme;
