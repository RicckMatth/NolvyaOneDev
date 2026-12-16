require('esbuild').buildSync({entryPoints:['src/repo-code-entry.js'],bundle:true,minify:true,format:'iife',target:['es2022'],outfile:'public/repo-code.js',legalComments:'none'});
