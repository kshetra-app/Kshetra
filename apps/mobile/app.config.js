const { existsSync } = require('node:fs');
const { join } = require('node:path');

module.exports = ({ config }) => {
  const appEnvironment = process.env.EXPO_PUBLIC_APP_ENV || process.env.APP_ENV;
  const firebaseClient = appEnvironment === 'staging' || appEnvironment === 'preview'
    ? 'google-services.staging.json'
    : 'google-services.json';
  if (!existsSync(join(__dirname, firebaseClient))) return config;
  return {
    ...config,
    android: { ...config.android, googleServicesFile: './' + firebaseClient },
  };
};
