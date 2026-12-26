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
      main: '#5B93C7',
      light: '#E4EFFA',
      dark: '#397394',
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
      dark: '#267B55',
      contrastText: '#FFFFFF',
    },
    error: {
      main: '#C4161C',
      light: '#FCE7EC',
      dark: '#A93949',
      contrastText: '#FFFFFF',
    },
    warning: {
      main: '#8F5300',
      light: '#FCF3D6',
      dark: '#A97E0D',
      contrastText: '#1E1B3A',
    },
    info: {
      main: '#3B82C4',
      light: '#E4EFFA',
      dark: '#285F91',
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
    h1: { fontSize: '30px', fontWeight: 700, color: '#1E1B3A' },
    h2: { fontSize: '20px', fontWeight: 600, color: '#1E1B3A' },
    h3: { fontSize: '18px', fontWeight: 600, color: '#1E1B3A' },
    body1: { fontSize: '14px', fontWeight: 400, color: '#5F5B78' },
    body2: { fontSize: '14px', fontWeight: 400, color: '#5F5B78' },
    caption: { fontSize: '12px', fontWeight: 600, color: '#5F5B78' },
  },
  shape: {
    borderRadius: 10,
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
          padding: '10px 20px',
          fontWeight: 600,
          boxShadow: 'none',
          '&:hover': {
            boxShadow: 'none',
            transform: 'translateY(-1px)',
          },
          '&:active': {
            transform: 'scale(0.97)',
          },
          '&:focus-visible': {
            outline: '2px solid #7B6FD0',
            outlineOffset: '2px',
          },
          transition: 'transform 120ms cubic-bezier(0.22, 1, 0.36, 1)',
          '@media (prefers-reduced-motion: reduce)': {
            transition: 'none',
            '&:hover, &:active': {
              transform: 'none',
            },
          },
        },
      },
    },
    MuiCard: {
      styleOverrides: {
        root: {
          borderRadius: 24,
          border: '1px solid #E3E1F0',
          boxShadow: '0 8px 24px rgba(79, 67, 153, 0.10)',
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
          boxShadow: '0 24px 60px rgba(79, 67, 153, 0.18)',
          '@media (prefers-reduced-motion: reduce)': {
            animation: 'none',
            transition: 'none',
          },
        },
      },
    },
  },
});

export default theme;
