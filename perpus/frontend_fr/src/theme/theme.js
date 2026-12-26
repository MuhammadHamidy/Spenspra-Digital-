import { createTheme } from '@mui/material/styles';

export const theme = createTheme({
  palette: {
    primary: {
      main: '#5B4BA8',
      dark: '#4A3C8F',
      light: '#7B6FD0',
      contrastText: '#FFFFFF',
    },
    secondary: {
      main: '#B968D6',
      light: '#F9E8F7',
      dark: '#8E4FA3',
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
      light: '#E3F5EC',
      dark: '#237950',
      contrastText: '#FFFFFF',
    },
    error: {
      main: '#C4161C',
      light: '#FCE7EC',
      dark: '#A93543',
      contrastText: '#FFFFFF',
    },
    warning: {
      main: '#BD8413',
      light: '#FCF3D6',
      dark: '#80580C',
      contrastText: '#1E1B3A',
    },
    info: {
      main: '#5B82B7',
      light: '#E4EFFA',
      dark: '#405F8C',
      contrastText: '#FFFFFF',
    },
    divider: '#E3E1F0',
  },
  typography: {
    fontFamily: [
      '"Poppins"',
      'system-ui',
      '-apple-system',
      'BlinkMacSystemFont',
      '"Segoe UI"',
      'Poppins',
      'sans-serif',
    ].join(','),
    button: {
      textTransform: 'none',
      fontWeight: 600,
    },
    h1: { fontSize: '28px', fontWeight: 700, color: '#1E1B3A' },
    h2: { fontSize: '24px', fontWeight: 700, color: '#1E1B3A' },
    h3: { fontSize: '20px', fontWeight: 600, color: '#1E1B3A' },
    h4: { fontSize: '18px', fontWeight: 600, color: '#1E1B3A' },
    body1: { fontSize: '14px', color: '#5F5B78' },
    body2: { fontSize: '12px', color: '#77748F' },
  },
  shape: {
    borderRadius: 20,
  },
  components: {
    MuiButton: {
      styleOverrides: {
        root: {
          minHeight: 42,
          borderRadius: '10px',
          boxShadow: 'none',
          transition: 'transform 120ms ease, box-shadow 120ms ease, background-color 120ms ease',
          '&:hover': {
            boxShadow: '0 2px 8px rgba(79, 67, 153, 0.15)',
            transform: 'translateY(-1px)',
          },
          '&:active': {
            transform: 'scale(0.97)',
          },
        },
      },
    },
    MuiCard: {
      styleOverrides: {
        root: {
          borderRadius: '24px',
          boxShadow: '0 8px 24px rgba(79, 67, 153, 0.10)',
          border: '1px solid #E3E1F0',
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        rounded: {
          borderRadius: '24px',
        },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: '10px',
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
            borderWidth: 1,
          },
        },
        notchedOutline: {
          borderColor: '#E3E1F0',
        },
      },
    },
    MuiTab: {
      styleOverrides: {
        root: {
          minHeight: 42,
          textTransform: 'none',
          fontWeight: 600,
        },
      },
    },
  },
});

export default theme;
