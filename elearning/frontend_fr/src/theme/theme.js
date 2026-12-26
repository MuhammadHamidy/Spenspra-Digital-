import { createTheme } from '@mui/material/styles';

// Theme diselaraskan dengan sistem warna ungu-pastel.
export const theme = createTheme({
  palette: {
    primary: {
      main: '#5B4BA8',
      dark: '#4A3C8F',
      light: '#EDEAF9',
      contrastText: '#FFFFFF',
    },
    secondary: {
      main: '#5B93C7',
      light: '#E4EFFA',
      dark: '#356B9A',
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
      main: '#4E9A78',
      light: '#E3F5EC',
      dark: '#30664D',
      contrastText: '#FFFFFF',
    },
    error: {
      main: '#C4161C',
      light: '#FCE7EC',
      dark: '#96313F',
      contrastText: '#FFFFFF',
    },
    warning: {
      main: '#8F5300',
      light: '#FCF3D6',
      dark: '#A9751D',
      contrastText: '#1E1B3A',
    },
    info: {
      main: '#5B93C7',
      light: '#E4EFFA',
      dark: '#356B9A',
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
    h1: { fontSize: '30px', fontWeight: 700, color: '#5B4BA8' },
    h2: { fontSize: '24px', fontWeight: 600, color: '#1E1B3A' },
    h3: { fontSize: '20px', fontWeight: 600, color: '#1E1B3A' },
    body1: { fontSize: '14px', fontWeight: 400, color: '#5F5B78' },
    body2: { fontSize: '14px', fontWeight: 400, color: '#5F5B78' },
    caption: { fontSize: '12px', fontWeight: 500, color: '#5F5B78' },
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
          padding: '10px 20px',
          fontWeight: 600,
          boxShadow: '0 2px 8px rgba(79, 67, 153, 0.15)',
          '&:hover': {
            boxShadow: '0 4px 12px rgba(79, 67, 153, 0.18)',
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
        },
      },
    },
  },
});

export default theme;
