
"use client";

import {
  CssBaseline,
  ThemeProvider,
  createTheme,
} from "@mui/material";

import { AppRouterCacheProvider } from "@mui/material-nextjs/v14-appRouter";

const theme = createTheme({
  palette: {
    mode: "dark",
    primary: { main: "#36d6c5", contrastText: "#04141d" },
    secondary: { main: "#e8bd72" },
    background: { default: "#07111f", paper: "#0d1b2d" },
    text: { primary: "#edf6ff", secondary: "#9aacc2" },
    divider: "rgba(151, 183, 210, 0.16)",
  },
  shape: { borderRadius: 10 },
  typography: {
    fontFamily: '"DM Sans", Arial, sans-serif',
    button: { textTransform: "none", fontWeight: 700 },

    primary: {
      main: "#36d6c5",
      contrastText: "#04141d",
    },

    secondary: {
      main: "#e8bd72",
    },

    background: {
      default: "#07111f",
      paper: "#0d1b2d",
    },

    text: {
      primary: "#edf6ff",
      secondary: "#9aacc2",
    },

    divider: "rgba(151, 183, 210, 0.16)",
  },

  shape: {
    borderRadius: 10,
  },

  typography: {
    fontFamily: '"DM Sans", Arial, sans-serif',

    button: {
      textTransform: "none",
      fontWeight: 700,
    },
  },

  components: {
    MuiButton: {
      styleOverrides: {
        root: {
          borderRadius: 10,
          fontWeight: 700,
          textTransform: "none",
        },

        containedPrimary: {
          color: "#04141d",
          boxShadow: "0 4px 20px rgba(54, 214, 197, 0.15)",

          "&:hover": {
            backgroundColor: "#62e5d7",
          },
        },
      },
    },

    MuiPaper: {
      styleOverrides: {
        root: {
          backgroundImage: "none",
        },
      },
    },

    MuiTextField: {
      defaultProps: {
        variant: "outlined",
      },
    },

    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: 10,

          "& .MuiOutlinedInput-notchedOutline": {
            borderColor: "rgba(151, 183, 210, 0.2)",
          },

          "&:hover .MuiOutlinedInput-notchedOutline": {
            borderColor: "rgba(54, 214, 197, 0.6)",
          },

          "&.Mui-focused .MuiOutlinedInput-notchedOutline": {
            borderColor: "#36d6c5",
          },
        },
      },
    },
  },
});

export default function Providers({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AppRouterCacheProvider>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        {children}
      </ThemeProvider>
    </AppRouterCacheProvider>
  );
}
