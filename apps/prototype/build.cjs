#!/usr/bin/env node
/* Inlines src/styles.css and src/*.js into one self-contained prototype/index.html.
   Usage: node apps/prototype/build.cjs   (no dependencies) */
const fs = require('fs'), path = require('path');
const src = f => fs.readFileSync(path.join(__dirname, 'src', f), 'utf8');
const js = ['core', 'data', 'logic', 'pages1', 'pages2', 'pages3', 'pages4', 'pages5', 'pages6', 'pages7', 'pages8', 'pages9', 'pages10', 'pages11', 'pages12', 'pages13', 'pages14', 'pages15', 'app'].map(f => `/* ===== ${f}.js ===== */\n` + src(f + '.js').replace(/^'use strict';\s*/, '')).join('\n');
const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>OmniOps AI (sample data)</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;500;600;700&display=swap">
<style>
${src('styles.css')}
</style>
</head>
<body>
<div id="app"></div>
<noscript>OmniOps AI needs JavaScript. This prototype uses sample data only.</noscript>
<script>
'use strict';
${js}
</script>
</body>
</html>
`;
fs.writeFileSync(path.join(__dirname, 'index.html'), html);
console.log('Built prototype/index.html (' + Math.round(html.length / 1024) + ' KB)');
