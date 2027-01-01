// Prints the symbol of one contourist-wasm entry point in a module that exports everything.
//   node scripts/wasm-symbol.mjs <module.wasm> <function>
import { readFileSync } from 'node:fs';

const [file, name] = process.argv.slice(2);
const wanted = new RegExp(`^_R\\w*?_15contourist_wasm${name.length}${name}$`);
const exported = WebAssembly.Module.exports(new WebAssembly.Module(readFileSync(file)));
const found = exported.map((e) => e.name).filter((symbol) => wanted.test(symbol));
if (found.length !== 1) throw new Error(`${found.length} symbols for ${name} in ${file}`);
console.log(found[0]);
