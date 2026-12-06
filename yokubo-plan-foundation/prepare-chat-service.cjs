const fs = require('fs');
const ts = require('typescript');
let source = fs.readFileSync('app/api/website-chat/route.ts', 'utf8');
const guard = 'process.env.VERCEL_ENV !== "preview"';
if (!source.includes(guard)) throw Error('Sandbox guard missing');
source = source.replace(guard, 'process.env.YOKUBO_SANDBOX_GATEWAY !== "true"');
const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 } }).outputText.replace('"@/lib/knowledge"', '"./knowledge.js"');
fs.writeFileSync('website-chat-gateway/chat-service.js', output);
const knowledge = fs.readFileSync('lib/knowledge.ts', 'utf8');
fs.writeFileSync('website-chat-gateway/knowledge.js', ts.transpileModule(knowledge, { compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 } }).outputText);

