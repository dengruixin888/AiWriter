import fs from 'fs';

const code = fs.readFileSync('E:/AiWriter/client/web-dist/assets/index-CQbDFu4o.js', 'utf8');
const imports = code.match(/from\s*['"][^'"]+['"]/g) || [];
console.log('Static imports count:', imports.length);
console.log(imports.slice(0, 10));

const dynamicImports = code.match(/import\(['"][^'"]+['"]\)/g) || [];
console.log('Dynamic imports count:', dynamicImports.length);
console.log(dynamicImports.slice(0, 10));
