// node dev/apercu.js tableau.txt sortie.html : page unique d'aperçu, sans envoi. Ne jamais la mettre dans le dépôt (vrais noms).
const fs = require('fs'), R = require('../logic.js'), [, , src, out] = process.argv, rd = f => fs.readFileSync(__dirname + '/../' + f, 'utf8');
const state = R.parsePaste(fs.readFileSync(src, 'utf8'), '2027-05-01', '2028-04-30');
let h = rd('index.html').replace(/<link rel="(manifest|apple-touch-icon)".*\n/g, '').replace('<link rel="stylesheet" href="style.css">', () => '<style>' + rd('style.css') + '</style>').replace('<script src="team.js"></script>\n', '');
h = h.replace('<script src="logic.js"></script>', () => '<script>window.DEMO=' + JSON.stringify({ state, me: null }).replace(/</g, '\\u003c') + '</script><script>' + rd('logic.js') + '</script>').replace('<script src="app.js"></script>', () => '<script>' + rd('app.js') + '</script>');
fs.writeFileSync(out, h);
