"use client";

import { CssBaseline, ThemeProvider, createTheme } from "@mui/material";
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
