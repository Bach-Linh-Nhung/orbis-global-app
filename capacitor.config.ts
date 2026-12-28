// Capacitor Native iOS & Android App Packaging Configuration
// Run: npx cap add ios && npx cap add android && npx cap sync
const config = {
  appId: 'com.orbis.superapp',
  appName: 'ORBIS',
  webDir: 'apps/web/dist',
  server: {
    androidScheme: 'https',
    iosScheme: 'orbis',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      backgroundColor: '#09090B',
      showSpinner: false,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#E11D48',
    },
  },
};

export default config;
