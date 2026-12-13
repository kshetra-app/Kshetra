const { existsSync } = require('node:fs');
const { join } = require('node:path');

module.exports = ({ config }) => {
  const firebaseClient = 'google-services.json';
  if (!existsSync(join(__dirname, firebaseClient))) return config;
  return {
    ...config,
    android: { ...config.android, googleServicesFile: './' + firebaseClient },
  };
};
