// Stops a public App Store build while the privacy page has no contact address.
const fs = require('fs'), path = require('path');
if (fs.readFileSync(path.join(__dirname, '../store/privacy.html'), 'utf8').includes('SUPPORT_EMAIL')) { console.error('Not ready for the public App Store: fill in SUPPORT_EMAIL in store/privacy.html'); process.exit(1); }
console.log('Ready for a public build');
